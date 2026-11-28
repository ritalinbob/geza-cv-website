#!/usr/bin/env python3
"""
Model Context Protocol (MCP) Streamable HTTP Server for Geza Horvath's Portfolio.

Zero-dependency Python 3 standard library implementation of the MCP JSON-RPC 2.0
protocol (Streamable HTTP transport, supporting protocol versions 2025-03-26 and
2024-11-05). Backed by shared/knowledge-base.json as the single source of truth.

Can be mounted directly inside server.py at /mcp or imported for unit testing.
"""

from __future__ import annotations

import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections import deque
from typing import Any, Callable, Dict, List, Optional, Tuple

SUPPORTED_PROTOCOL_VERSIONS = ("2025-03-26", "2024-11-05")
DEFAULT_PROTOCOL_VERSION = "2025-03-26"

SERVER_INFO = {
    "name": "geza-horvath-cv",
    "version": "1.0.0",
    "title": "Geza Horvath — Lead ServiceNow Architect & Technical Lead (CV MCP Server)",
    "websiteUrl": "https://gezahorvath.dev",
}

SERVER_INSTRUCTIONS = (
    "This MCP server provides verified, structured career information for Géza Horváth, "
    "a Lead ServiceNow Architect & Technical Lead based in the Vienna area (Pressbaum), Austria, "
    "with 8+ years of ServiceNow experience, enterprise integrations, and Agentic AI / MCP engineering. "
    "He has valid Austrian work authorization and is actively open to Hybrid, On-Site (Vienna region), "
    "and Remote opportunities. Use the read-only tools (get_profile, get_experience, get_skills, "
    "check_availability, ask_about_geza) to retrieve strictly grounded facts, or send_inquiry to "
    "transmit a recruiter inquiry."
)

# JSON-RPC 2.0 standard error codes
ERR_PARSE = -32700
ERR_INVALID_REQUEST = -32600
ERR_METHOD_NOT_FOUND = -32601
ERR_INVALID_PARAMS = -32602
ERR_INTERNAL = -32603

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class RateLimiter:
    """Thread-safe sliding-window per-IP rate limiter for write tools."""

    def __init__(self, max_requests: int = 3, window_seconds: int = 3600) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, deque] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> Tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        now = time.time()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._hits.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                retry_after = max(1, int(bucket[0] + self.window_seconds - now))
                return False, retry_after
            bucket.append(now)
            return True, 0


class GezaMCPServer:
    """Stateless-friendly Streamable HTTP MCP Server backed by knowledge-base.json."""

    def __init__(
        self,
        kb_path: Optional[str] = None,
        contact_forwarder: Optional[Callable[[Dict[str, Any]], Tuple[bool, Dict[str, Any]]]] = None,
        chat_forwarder: Optional[Callable[[str, str], Optional[str]]] = None,
        inquiry_rate_limit: int = 3,
    ) -> None:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        self.kb_path = kb_path or os.path.join(base_dir, "shared", "knowledge-base.json")
        self.contact_forwarder = contact_forwarder
        self.chat_forwarder = chat_forwarder
        self.rate_limiter = RateLimiter(max_requests=inquiry_rate_limit, window_seconds=3600)
        self._kb_cache: Optional[Dict[str, Any]] = None
        self._kb_mtime: float = 0.0
        self._sessions: Dict[str, Dict[str, Any]] = {}
        self._lock = threading.Lock()

    # ------------------------------------------------------------------
    # Knowledge Base Loading (auto-reloads if file changes on disk)
    # ------------------------------------------------------------------
    def load_kb(self) -> Dict[str, Any]:
        mtime = os.path.getmtime(self.kb_path)
        if self._kb_cache is None or mtime != self._kb_mtime:
            with open(self.kb_path, "r", encoding="utf-8") as fh:
                self._kb_cache = json.load(fh)
            self._kb_mtime = mtime
        return self._kb_cache

    # ------------------------------------------------------------------
    # Discovery Metadata (for GET /mcp without SSE)
    # ------------------------------------------------------------------
    def get_discovery_document(self) -> Dict[str, Any]:
        kb = self.load_kb()
        profile = kb.get("profile", {})
        return {
            "protocol": "Model Context Protocol (MCP)",
            "transport": "Streamable HTTP (JSON-RPC 2.0)",
            "supportedProtocolVersions": list(SUPPORTED_PROTOCOL_VERSIONS),
            "endpoint": profile.get("mcp_endpoint", "https://gezahorvath.dev/mcp"),
            "serverInfo": SERVER_INFO,
            "instructions": SERVER_INSTRUCTIONS,
            "capabilities": {
                "tools": [t["name"] for t in self._tool_definitions()],
                "resources": [r["uri"] for r in self._resource_definitions()],
                "prompts": [p["name"] for p in self._prompt_definitions()],
            },
            "usage": {
                "method": "POST",
                "headers": {
                    "Content-Type": "application/json",
                    "Accept": "application/json, text/event-stream",
                },
                "exampleRequest": {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/list",
                    "params": {},
                },
            },
        }

    # ------------------------------------------------------------------
    # HTTP Request Entrypoint
    # ------------------------------------------------------------------
    def handle_http_post(
        self,
        body_bytes: bytes,
        headers: Optional[Dict[str, str]] = None,
        client_ip: str = "127.0.0.1",
    ) -> Tuple[int, Dict[str, str], bytes]:
        """Process a POST /mcp request. Returns (status_code, response_headers, body_bytes)."""
        req_headers = {k.lower(): v for k, v in (headers or {}).items()}
        session_id = req_headers.get("mcp-session-id")

        try:
            payload = json.loads(body_bytes.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            err = self._error_response(None, ERR_PARSE, f"Parse error: {exc}")
            return 400, self._base_headers(session_id), self._encode_json(err)

        # Handle JSON-RPC batch or single message
        is_batch = isinstance(payload, list)
        messages = payload if is_batch else [payload]

        if is_batch and len(messages) == 0:
            err = self._error_response(None, ERR_INVALID_REQUEST, "Empty JSON-RPC batch")
            return 400, self._base_headers(session_id), self._encode_json(err)

        responses: List[Dict[str, Any]] = []
        created_session_id: Optional[str] = None

        for msg in messages:
            resp, new_sid = self._dispatch_message(msg, client_ip=client_ip)
            if new_sid:
                created_session_id = new_sid
            if resp is not None:
                responses.append(resp)

        effective_session = created_session_id or session_id
        out_headers = self._base_headers(effective_session)

        # Pure notifications return 202 Accepted with empty body per MCP Streamable HTTP spec
        if not responses:
            return 202, out_headers, b""

        result_obj: Any = responses if is_batch else responses[0]
        return 200, out_headers, self._encode_json(result_obj)

    def handle_http_delete(self, headers: Optional[Dict[str, str]] = None) -> Tuple[int, Dict[str, str], bytes]:
        req_headers = {k.lower(): v for k, v in (headers or {}).items()}
        session_id = req_headers.get("mcp-session-id")
        if session_id:
            with self._lock:
                self._sessions.pop(session_id, None)
        return 200, self._base_headers(None), self._encode_json({"status": "session_closed"})

    def _base_headers(self, session_id: Optional[str]) -> Dict[str, str]:
        headers = {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-cache",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
            "Access-Control-Expose-Headers": "Mcp-Session-Id, MCP-Protocol-Version",
            "MCP-Protocol-Version": DEFAULT_PROTOCOL_VERSION,
        }
        if session_id:
            headers["Mcp-Session-Id"] = session_id
        return headers

    @staticmethod
    def _encode_json(obj: Any) -> bytes:
        return json.dumps(obj, ensure_ascii=False).encode("utf-8")

    # ------------------------------------------------------------------
    # JSON-RPC 2.0 Dispatch
    # ------------------------------------------------------------------
    def _dispatch_message(
        self, msg: Any, client_ip: str = "127.0.0.1"
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0" or "method" not in msg:
            req_id = msg.get("id") if isinstance(msg, dict) else None
            return self._error_response(req_id, ERR_INVALID_REQUEST, "Invalid JSON-RPC 2.0 request"), None

        method = msg["method"]
        params = msg.get("params") or {}
        has_id = "id" in msg and msg["id"] is not None
        req_id = msg.get("id")

        if not isinstance(params, dict):
            if not has_id:
                return None, None
            return self._error_response(req_id, ERR_INVALID_PARAMS, "Params must be a JSON object"), None

        # Notifications (no id) -> handle silently
        if not has_id or method.startswith("notifications/"):
            return None, None

        try:
            if method == "initialize":
                return self._handle_initialize(req_id, params)
            if method == "ping":
                return self._result_response(req_id, {}), None
            if method == "tools/list":
                return self._result_response(req_id, {"tools": self._tool_definitions()}), None
            if method == "tools/call":
                return self._handle_tools_call(req_id, params, client_ip=client_ip), None
            if method == "resources/list":
                return self._result_response(req_id, {"resources": self._resource_definitions()}), None
            if method == "resources/read":
                return self._handle_resources_read(req_id, params), None
            if method == "prompts/list":
                return self._result_response(req_id, {"prompts": self._prompt_definitions()}), None
            if method == "prompts/get":
                return self._handle_prompts_get(req_id, params), None

            return self._error_response(req_id, ERR_METHOD_NOT_FOUND, f"Method not found: {method}"), None
        except ValueError as exc:
            return self._error_response(req_id, ERR_INVALID_PARAMS, str(exc)), None
        except Exception as exc:
            return self._error_response(req_id, ERR_INTERNAL, f"Internal server error: {exc}"), None

    @staticmethod
    def _result_response(req_id: Any, result: Dict[str, Any]) -> Dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "result": result}

    @staticmethod
    def _error_response(req_id: Any, code: int, message: str, data: Any = None) -> Dict[str, Any]:
        err: Dict[str, Any] = {"code": code, "message": message}
        if data is not None:
            err["data"] = data
        return {"jsonrpc": "2.0", "id": req_id, "error": err}

    # ------------------------------------------------------------------
    # Initialize
    # ------------------------------------------------------------------
    def _handle_initialize(
        self, req_id: Any, params: Dict[str, Any]
    ) -> Tuple[Dict[str, Any], str]:
        requested_version = params.get("protocolVersion")
        negotiated = (
            requested_version
            if requested_version in SUPPORTED_PROTOCOL_VERSIONS
            else DEFAULT_PROTOCOL_VERSION
        )
        session_id = f"mcp_{uuid.uuid4().hex[:16]}"
        with self._lock:
            self._sessions[session_id] = {
                "created_at": time.time(),
                "client_info": params.get("clientInfo", {}),
                "protocol_version": negotiated,
            }
            # Keep session map bounded
            if len(self._sessions) > 500:
                oldest = sorted(self._sessions.items(), key=lambda kv: kv[1]["created_at"])[:100]
                for sid, _ in oldest:
                    self._sessions.pop(sid, None)

        result = {
            "protocolVersion": negotiated,
            "capabilities": {
                "tools": {"listChanged": False},
                "resources": {"subscribe": False, "listChanged": False},
                "prompts": {"listChanged": False},
            },
            "serverInfo": SERVER_INFO,
            "instructions": SERVER_INSTRUCTIONS,
        }
        return self._result_response(req_id, result), session_id

    # ------------------------------------------------------------------
    # Tools Definitions & Execution
    # ------------------------------------------------------------------
    def _tool_definitions(self) -> List[Dict[str, Any]]:
        return [
            {
                "name": "get_profile",
                "title": "Get Geza Horvath's Profile",
                "description": (
                    "Returns Géza Horváth's verified executive summary, current title "
                    "(Lead ServiceNow Architect & Technical Lead), location, years of experience, "
                    "and direct contact links. Supports English (en), German (de), and Hungarian (hu)."
                ),
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "language": {
                            "type": "string",
                            "enum": ["en", "de", "hu"],
                            "default": "en",
                            "description": "Preferred language for the summary text (en, de, or hu).",
                        }
                    },
                    "additionalProperties": False,
                },
                "annotations": {
                    "readOnlyHint": True,
                    "destructiveHint": False,
                    "idempotentHint": True,
                    "openWorldHint": False,
                },
            },
            {
                "name": "get_experience",
                "title": "Get Career Experience",
                "description": (
                    "Returns Géza Horváth's structured professional career history across Ontinue, "
                    "Open Systems, Tricentis, and early operations roles. Optionally filter by "
                    "topic/technology keyword (e.g., 'MCP', 'CMDB', 'integrations', 'migration') or company."
                ),
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "topic": {
                            "type": "string",
                            "description": "Optional keyword to filter relevant roles and achievements.",
                        },
                        "company": {
                            "type": "string",
                            "description": "Optional company name filter (e.g., 'Ontinue', 'Open Systems', 'Tricentis').",
                        },
                    },
                    "additionalProperties": False,
                },
                "annotations": {
                    "readOnlyHint": True,
                    "destructiveHint": False,
                    "idempotentHint": True,
                    "openWorldHint": False,
                },
            },
            {
                "name": "get_skills",
                "title": "Get Technical Skills & Certifications",
                "description": (
                    "Returns Géza Horváth's core technical competencies (ServiceNow architecture, "
                    "ITSM/CMDB/Discovery/HAM/VR, integrations, and Agentic AI / MCP engineering), "
                    "plus verified certifications and education."
                ),
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "category": {
                            "type": "string",
                            "enum": ["all", "architecture", "modules", "integrations", "ai"],
                            "default": "all",
                            "description": "Optional competency category filter.",
                        }
                    },
                    "additionalProperties": False,
                },
                "annotations": {
                    "readOnlyHint": True,
                    "destructiveHint": False,
                    "idempotentHint": True,
                    "openWorldHint": False,
                },
            },
            {
                "name": "check_availability",
                "title": "Check Employment Availability",
                "description": (
                    "Returns Géza Horváth's current employment availability, target roles, "
                    "work modes (Hybrid, On-Site in Vienna region, Remote), Austrian work authorization, "
                    "and spoken languages."
                ),
                "inputSchema": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": False,
                },
                "annotations": {
                    "readOnlyHint": True,
                    "destructiveHint": False,
                    "idempotentHint": True,
                    "openWorldHint": False,
                },
            },
            {
                "name": "ask_about_geza",
                "title": "Ask Grounded Question About Geza",
                "description": (
                    "Answers a recruiter or hiring manager's natural-language question about Géza Horváth "
                    "strictly grounded in his verified knowledge base and FAQ data."
                ),
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "question": {
                            "type": "string",
                            "minLength": 2,
                            "description": "Question about Géza's experience, architecture philosophy, skills, or availability.",
                        },
                        "language": {
                            "type": "string",
                            "enum": ["en", "de", "hu"],
                            "default": "en",
                            "description": "Response language (en, de, or hu).",
                        },
                    },
                    "required": ["question"],
                    "additionalProperties": False,
                },
                "annotations": {
                    "readOnlyHint": True,
                    "destructiveHint": False,
                    "idempotentHint": True,
                    "openWorldHint": False,
                },
            },
            {
                "name": "send_inquiry",
                "title": "Send Recruiter Inquiry to Geza",
                "description": (
                    "Submits a direct hiring or consulting inquiry to Géza Horváth. "
                    "Set dry_run=true to validate and preview the inquiry payload without sending."
                ),
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string", "minLength": 2, "description": "Sender's full name."},
                        "email": {"type": "string", "description": "Sender's work or direct email address."},
                        "message": {"type": "string", "minLength": 5, "description": "Role scope, mandate, or inquiry details."},
                        "company": {"type": "string", "description": "Optional company or organization name."},
                        "role_type": {
                            "type": "string",
                            "default": "Full-time ServiceNow Architecture",
                            "description": "Opportunity type (e.g., Full-time ServiceNow Architecture, Automations / Agentic workflows, Consulting).",
                        },
                        "dry_run": {
                            "type": "boolean",
                            "default": False,
                            "description": "If true, validates the inquiry and returns a preview without transmitting it.",
                        },
                    },
                    "required": ["name", "email", "message"],
                    "additionalProperties": False,
                },
                "annotations": {
                    "readOnlyHint": False,
                    "destructiveHint": False,
                    "idempotentHint": False,
                    "openWorldHint": True,
                },
            },
        ]

    def _handle_tools_call(
        self, req_id: Any, params: Dict[str, Any], client_ip: str = "127.0.0.1"
    ) -> Dict[str, Any]:
        tool_name = params.get("name")
        arguments = params.get("arguments") or {}
        if not tool_name or not isinstance(tool_name, str):
            return self._error_response(req_id, ERR_INVALID_PARAMS, "Missing required parameter: name")
        if not isinstance(arguments, dict):
            return self._error_response(req_id, ERR_INVALID_PARAMS, "Parameter 'arguments' must be an object")

        handlers = {
            "get_profile": self._tool_get_profile,
            "get_experience": self._tool_get_experience,
            "get_skills": self._tool_get_skills,
            "check_availability": self._tool_check_availability,
            "ask_about_geza": self._tool_ask_about_geza,
            "send_inquiry": lambda args: self._tool_send_inquiry(args, client_ip=client_ip),
        }

        handler = handlers.get(tool_name)
        if handler is None:
            return self._error_response(req_id, ERR_INVALID_PARAMS, f"Unknown tool: {tool_name}")

        text, structured, is_error = handler(arguments)
        result: Dict[str, Any] = {
            "content": [{"type": "text", "text": text}],
            "isError": is_error,
        }
        if structured is not None:
            result["structuredContent"] = structured
        return self._result_response(req_id, result)

    # --- Tool Implementations ---
    def _tool_get_profile(self, args: Dict[str, Any]) -> Tuple[str, Dict[str, Any], bool]:
        kb = self.load_kb()
        lang = str(args.get("language", "en")).lower()
        if lang not in ("en", "de", "hu"):
            lang = "en"

        base_profile = dict(kb.get("profile", {}))
        if lang != "en":
            translated = kb.get("translations", {}).get(lang, {}).get("profile", {})
            base_profile.update(translated)

        data = {
            "name": base_profile.get("name"),
            "title": base_profile.get("title"),
            "location": base_profile.get("location"),
            "years_experience_servicenow": base_profile.get("years_experience_servicenow"),
            "summary": base_profile.get("summary"),
            "contact": {
                "email": base_profile.get("email"),
                "phone": base_profile.get("phone"),
                "linkedin": base_profile.get("linkedin"),
                "website": base_profile.get("website", "https://gezahorvath.dev"),
                "mcp_endpoint": base_profile.get("mcp_endpoint", "https://gezahorvath.dev/mcp"),
            },
            "language": lang,
        }

        text = (
            f"{data['name']} — {data['title']}\n"
            f"Location: {data['location']}\n"
            f"Experience: {data['years_experience_servicenow']}\n\n"
            f"{data['summary']}\n\n"
            f"Website: {data['contact']['website']} | LinkedIn: {data['contact']['linkedin']} | "
            f"Email: {data['contact']['email']}"
        )
        return text, data, False

    def _tool_get_experience(self, args: Dict[str, Any]) -> Tuple[str, Dict[str, Any], bool]:
        kb = self.load_kb()
        roles = list(kb.get("experience", []))
        topic = (args.get("topic") or "").strip().lower()
        company = (args.get("company") or "").strip().lower()

        filtered: List[Dict[str, Any]] = []
        for role in roles:
            if company and company not in role.get("company", "").lower():
                continue
            if topic:
                blob = " ".join(
                    [
                        role.get("company", ""),
                        role.get("role", ""),
                        " ".join(role.get("highlights", [])),
                        " ".join(role.get("technologies", [])),
                    ]
                ).lower()
                if topic not in blob:
                    continue
                matching_highlights = [
                    h for h in role.get("highlights", []) if topic in h.lower()
                ]
                role_copy = dict(role)
                if matching_highlights:
                    role_copy["highlights"] = matching_highlights
                filtered.append(role_copy)
            else:
                filtered.append(role)

        if not filtered:
            msg = (
                f"No exact experience entries matched filter (topic='{topic}', company='{company}'). "
                "Try broader keywords such as 'ServiceNow', 'MCP', 'CMDB', 'integrations', 'migration', or omit filters."
            )
            return msg, {"filters": {"topic": topic, "company": company}, "roles": []}, False

        lines = []
        for r in filtered:
            lines.append(f"## {r['role']} · {r['company']} ({r['period']})")
            lines.append(f"Location: {r.get('location', 'Vienna, Austria')}")
            for h in r.get("highlights", []):
                lines.append(f"- {h}")
            if r.get("technologies"):
                lines.append(f"Technologies: {', '.join(r['technologies'])}")
            lines.append("")

        return "\n".join(lines).strip(), {
            "filters": {"topic": topic or None, "company": company or None},
            "count": len(filtered),
            "roles": filtered,
        }, False

    def _tool_get_skills(self, args: Dict[str, Any]) -> Tuple[str, Dict[str, Any], bool]:
        kb = self.load_kb()
        category = str(args.get("category", "all")).lower()
        comps = kb.get("core_competencies", {})
        cat_map = {
            "architecture": ("platform_architecture", "Platform Architecture & Governance"),
            "modules": ("modules_and_operations", "IT Operations & ServiceNow Modules"),
            "integrations": ("integrations_and_data", "Integrations, Identity & Data"),
            "ai": ("ai_and_engineering_tooling", "AI & Agentic Engineering (MCP / n8n)"),
        }

        selected: Dict[str, str] = {}
        if category in cat_map:
            key, label = cat_map[category]
            selected[label] = comps.get(key, "")
        else:
            for key, label in cat_map.values():
                selected[label] = comps.get(key, "")

        certs = kb.get("certifications", [])
        education = kb.get("education", [])

        lines = ["### Core Technical Competencies"]
        for label, val in selected.items():
            lines.append(f"- **{label}:** {val}")
        lines.append("\n### Certifications")
        for c in certs:
            yr = f" ({c['year']})" if c.get("year") else ""
            lines.append(f"- {c['name']} — {c['issuer']}{yr}")
        lines.append("\n### Education")
        for e in education:
            lines.append(f"- {e['degree']} · {e['institution']}")

        structured = {
            "category": category,
            "competencies": selected,
            "certifications": certs,
            "education": education,
        }
        return "\n".join(lines), structured, False

    def _tool_check_availability(self, _args: Dict[str, Any]) -> Tuple[str, Dict[str, Any], bool]:
        kb = self.load_kb()
        avail = kb.get("availability", {})
        profile = kb.get("profile", {})

        structured = {
            **avail,
            "candidate": profile.get("name"),
            "headline": profile.get("title"),
            "email": profile.get("email"),
            "linkedin": profile.get("linkedin"),
            "resume_pdf_en": "https://gezahorvath.dev/docs/Geza%20Horvath%20-%20Resume%20(English).pdf",
            "resume_pdf_de": "https://gezahorvath.dev/docs/Geza%20Horvath%20-%20Lebenslauf.pdf",
        }

        langs = ", ".join(
            f"{l['language']} ({l['proficiency']})" for l in avail.get("languages", [])
        )
        lines = [
            f"Candidate: {profile.get('name')} — {profile.get('title')}",
            f"Availability Status: {avail.get('status', 'Open to Opportunities')}",
            f"Location: {avail.get('location')}",
            f"Work Authorization: {avail.get('work_authorization')}",
            f"Work Modes: {', '.join(avail.get('work_modes', []))}",
            f"Target Roles: {', '.join(avail.get('target_roles', []))}",
            f"Languages: {langs}",
            f"Direct Contact: {profile.get('email')} | {profile.get('linkedin')}",
        ]
        return "\n".join(lines), structured, False

    def _tool_ask_about_geza(self, args: Dict[str, Any]) -> Tuple[str, Dict[str, Any], bool]:
        question = (args.get("question") or "").strip()
        if len(question) < 2:
            return "Please provide a non-empty question about Géza Horváth.", None, True

        lang = str(args.get("language", "en")).lower()
        if lang not in ("en", "de", "hu"):
            lang = "en"

        kb = self.load_kb()
        answer, source = self._match_kb_answer(kb, question, lang)

        # Optionally delegate to live LLM backend only if explicitly configured AND no strong FAQ hit
        if source == "fallback" and self.chat_forwarder is not None:
            llm_reply = self.chat_forwarder(question, lang)
            if llm_reply:
                answer = llm_reply
                source = "live_llm_grounded"

        structured = {
            "question": question,
            "language": lang,
            "answer": answer,
            "grounding": source,
            "verified": True,
        }
        return answer, structured, False

    def _match_kb_answer(self, kb: Dict[str, Any], question: str, lang: str) -> Tuple[str, str]:
        q_lower = question.lower()
        q_tokens = set(re.findall(r"[a-zA-Z0-9äöüßáéíóöőúüű]{3,}", q_lower))

        faqs = (
            kb.get("translations", {}).get(lang, {}).get("frequently_asked_recruiter_questions")
            or kb.get("frequently_asked_recruiter_questions", [])
        )

        # Score FAQs by keyword overlap
        best_score = 0
        best_answer = None
        for item in faqs:
            faq_text = f"{item.get('q', '')} {item.get('a', '')}".lower()
            faq_tokens = set(re.findall(r"[a-zA-Z0-9äöüßáéíóöőúüű]{3,}", faq_text))
            overlap = len(q_tokens & faq_tokens)
            # Boost exact phrase matches from question
            q_part_tokens = set(re.findall(r"[a-zA-Z0-9äöüßáéíóöőúüű]{3,}", item.get("q", "").lower()))
            score = overlap + (2 * len(q_tokens & q_part_tokens))
            if score > best_score:
                best_score = score
                best_answer = item.get("a")

        if best_score >= 2 and best_answer:
            return best_answer, "verified_faq"

        # Keyword topic shortcuts across structured KB
        if any(k in q_lower for k in ("availab", "hire", "hiring", "open", "work permit", "visa", "relocat", "remote", "hybrid", "verfügbar", "nyitott")):
            text, _, _ = self._tool_check_availability({})
            return text, "verified_availability"

        if any(k in q_lower for k in ("certif", "degree", "educat", "university", "diplom", "zertif", "tanúsít")):
            text, _, _ = self._tool_get_skills({"category": "all"})
            return text, "verified_skills"

        if any(k in q_lower for k in ("ontinue", "open systems", "tricentis", "career", "history", "experience", "role", "job", "erfahrung", "tapasztalat")):
            text, _, _ = self._tool_get_experience({})
            return text, "verified_experience"

        if any(k in q_lower for k in ("mcp", "agent", "llm", "n8n", "ai", "claude", "vs code", "ki")):
            text, _, _ = self._tool_get_skills({"category": "ai"})
            return text, "verified_ai_skills"

        if any(k in q_lower for k in ("contact", "email", "phone", "linkedin", "reach", "kontakt", "kapcsolat")):
            p = kb.get("profile", {})
            return (
                f"You can reach {p.get('name')} directly at {p.get('email')}, "
                f"phone {p.get('phone')}, or LinkedIn: {p.get('linkedin')}."
            ), "verified_contact"

        # Localized general fallback
        if lang != "en":
            fb = kb.get("translations", {}).get(lang, {}).get("fallback_general")
            if fb:
                return fb, "fallback"

        profile = kb.get("profile", {})
        return (
            f"Based on Géza Horváth's verified profile: {profile.get('summary')} "
            f"Direct contact: {profile.get('email')} ({profile.get('linkedin')})."
        ), "fallback"

    def _tool_send_inquiry(
        self, args: Dict[str, Any], client_ip: str = "127.0.0.1"
    ) -> Tuple[str, Dict[str, Any], bool]:
        name = (args.get("name") or "").strip()
        email = (args.get("email") or "").strip()
        message = (args.get("message") or "").strip()
        company = (args.get("company") or "").strip()
        role_type = (args.get("role_type") or "Full-time ServiceNow Architecture").strip()
        dry_run = bool(args.get("dry_run", False))

        if len(name) < 2:
            return "Validation error: 'name' must be at least 2 characters.", None, True
        if not EMAIL_RE.match(email):
            return "Validation error: 'email' must be a valid email address.", None, True
        if len(message) < 5:
            return "Validation error: 'message' must be at least 5 characters.", None, True

        payload = {
            "name": name,
            "email": email,
            "company": company,
            "roleOrInterest": role_type,
            "phone": "",
            "message": message,
            "language": "en",
            "source": "https://gezahorvath.dev/mcp (MCP Tool: send_inquiry)",
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }

        if dry_run:
            return (
                f"Dry-run validation succeeded. Ready to deliver inquiry from {name} <{email}> "
                f"({company or 'Individual'}) regarding '{role_type}'. Set dry_run=false to send."
            ), {"status": "dry_run_valid", "payload": payload}, False

        allowed, retry_after = self.rate_limiter.allow(client_ip)
        if not allowed:
            return (
                f"Rate limit exceeded for send_inquiry. Please try again in {retry_after} seconds, "
                "or email ghorvath@gmail.com directly."
            ), {"status": "rate_limited", "retry_after_seconds": retry_after}, True

        if self.contact_forwarder is not None:
            ok, response_data = self.contact_forwarder(payload)
            if ok:
                ref = response_data.get("submissionId", "")
                ref_note = f" (Ref: {ref})" if ref else ""
                return (
                    f"Inquiry delivered to Géza Horváth{ref_note}. Thank you, {name}!",
                    {"status": "delivered", "reference": ref, "payload": payload},
                    False,
                )

        # Fallback guidance if webhook backend is offline
        return (
            "The live webhook backend is currently unreachable, so your inquiry could not be delivered "
            "automatically. Please send it directly to ghorvath@gmail.com or connect via "
            "https://www.linkedin.com/in/geza-horvath-16288a185."
        ), {"status": "backend_unreachable", "direct_email": "ghorvath@gmail.com"}, True

    # ------------------------------------------------------------------
    # Resources Definitions & Reading
    # ------------------------------------------------------------------
    def _resource_definitions(self) -> List[Dict[str, Any]]:
        return [
            {
                "uri": "geza://profile",
                "name": "profile.json",
                "title": "Geza Horvath Structured Profile & Availability",
                "description": "Complete verified JSON profile, core competencies, availability, and contact metadata.",
                "mimeType": "application/json",
            },
            {
                "uri": "geza://resume",
                "name": "resume.md",
                "title": "Geza Horvath Full Resume (Markdown)",
                "description": "Complete recruiter-ready Markdown resume including experience, skills, certifications, and education.",
                "mimeType": "text/markdown",
            },
            {
                "uri": "geza://faq",
                "name": "recruiter-faq.json",
                "title": "Frequently Asked Recruiter Questions",
                "description": "Verified answers to common recruiter and hiring manager questions in EN, DE, and HU.",
                "mimeType": "application/json",
            },
        ]

    def _handle_resources_read(self, req_id: Any, params: Dict[str, Any]) -> Dict[str, Any]:
        uri = params.get("uri")
        if not uri or not isinstance(uri, str):
            return self._error_response(req_id, ERR_INVALID_PARAMS, "Missing required parameter: uri")

        kb = self.load_kb()
        if uri == "geza://profile":
            doc = {
                "profile": kb.get("profile", {}),
                "availability": kb.get("availability", {}),
                "core_competencies": kb.get("core_competencies", {}),
            }
            return self._result_response(
                req_id,
                {
                    "contents": [
                        {
                            "uri": uri,
                            "mimeType": "application/json",
                            "text": json.dumps(doc, indent=2, ensure_ascii=False),
                        }
                    ]
                },
            )

        if uri == "geza://resume":
            md = self._build_markdown_resume(kb)
            return self._result_response(
                req_id,
                {
                    "contents": [
                        {
                            "uri": uri,
                            "mimeType": "text/markdown",
                            "text": md,
                        }
                    ]
                },
            )

        if uri == "geza://faq":
            faq_doc = {
                "en": kb.get("frequently_asked_recruiter_questions", []),
                "de": kb.get("translations", {}).get("de", {}).get("frequently_asked_recruiter_questions", []),
                "hu": kb.get("translations", {}).get("hu", {}).get("frequently_asked_recruiter_questions", []),
            }
            return self._result_response(
                req_id,
                {
                    "contents": [
                        {
                            "uri": uri,
                            "mimeType": "application/json",
                            "text": json.dumps(faq_doc, indent=2, ensure_ascii=False),
                        }
                    ]
                },
            )

        return self._error_response(req_id, ERR_INVALID_PARAMS, f"Resource not found: {uri}")

    def _build_markdown_resume(self, kb: Dict[str, Any]) -> str:
        p = kb.get("profile", {})
        avail = kb.get("availability", {})
        comps = kb.get("core_competencies", {})
        lines = [
            f"# {p.get('name', 'Géza Horváth')} — {p.get('title', '')}",
            "",
            f"- **Location:** {p.get('location')}",
            f"- **Availability:** {avail.get('status', 'Open to Opportunities')} ({', '.join(avail.get('work_modes', []))})",
            f"- **Work Authorization:** {avail.get('work_authorization', 'Valid Austrian work status')}",
            f"- **Email:** {p.get('email')} | **Phone:** {p.get('phone')}",
            f"- **Website:** {p.get('website', 'https://gezahorvath.dev')} | **LinkedIn:** {p.get('linkedin')}",
            "",
            "## Executive Summary",
            p.get("summary", ""),
            "",
            "## Professional Experience",
        ]
        for role in kb.get("experience", []):
            lines.append(f"### {role['role']} · {role['company']} ({role['period']})")
            lines.append(f"*{role.get('location', '')}*")
            for h in role.get("highlights", []):
                lines.append(f"- {h}")
            lines.append("")

        lines.append("## Core Competencies")
        for key, val in comps.items():
            pretty = key.replace("_", " ").title()
            lines.append(f"- **{pretty}:** {val}")
        lines.append("")

        lines.append("## Certifications")
        for c in kb.get("certifications", []):
            yr = f" ({c['year']})" if c.get("year") else ""
            lines.append(f"- {c['name']} — {c['issuer']}{yr}")
        lines.append("")

        lines.append("## Education")
        for e in kb.get("education", []):
            lines.append(f"- {e['degree']} · {e['institution']}")

        return "\n".join(lines)

    # ------------------------------------------------------------------
    # Prompts Definitions & Rendering
    # ------------------------------------------------------------------
    def _prompt_definitions(self) -> List[Dict[str, Any]]:
        return [
            {
                "name": "evaluate_candidate_fit",
                "title": "Evaluate Geza's Fit for a Role",
                "description": "Generates a grounded candidate-fit evaluation prompt comparing Géza Horváth's verified resume against a given job description.",
                "arguments": [
                    {
                        "name": "job_description",
                        "description": "Target role title, requirements, or full job description.",
                        "required": True,
                    }
                ],
            },
            {
                "name": "draft_recruiter_outreach",
                "title": "Draft Recruiter Outreach to Geza",
                "description": "Generates a personalized outreach message for contacting Géza Horváth about a relevant role.",
                "arguments": [
                    {"name": "company", "description": "Hiring company name.", "required": True},
                    {"name": "role", "description": "Role title or project scope.", "required": True},
                ],
            },
        ]

    def _handle_prompts_get(self, req_id: Any, params: Dict[str, Any]) -> Dict[str, Any]:
        name = params.get("name")
        arguments = params.get("arguments") or {}
        kb = self.load_kb()

        if name == "evaluate_candidate_fit":
            jd = (arguments.get("job_description") or "").strip()
            if not jd:
                return self._error_response(req_id, ERR_INVALID_PARAMS, "Missing required argument: job_description")
            resume_md = self._build_markdown_resume(kb)
            prompt_text = (
                "Evaluate how well Géza Horváth fits the following role based STRICTLY on his verified resume below. "
                "Highlight direct matches, transferable strengths, and any gaps honestly without exaggerating.\n\n"
                f"### Job Description\n{jd}\n\n"
                f"### Verified Candidate Resume\n{resume_md}"
            )
            return self._result_response(
                req_id,
                {
                    "description": "Grounded candidate-fit evaluation for Géza Horváth",
                    "messages": [
                        {"role": "user", "content": {"type": "text", "text": prompt_text}}
                    ],
                },
            )

        if name == "draft_recruiter_outreach":
            company = (arguments.get("company") or "").strip()
            role = (arguments.get("role") or "").strip()
            if not company or not role:
                return self._error_response(
                    req_id, ERR_INVALID_PARAMS, "Missing required arguments: company and role"
                )
            p = kb.get("profile", {})
            prompt_text = (
                f"Draft a concise, respectful recruiter outreach message to {p.get('name')} "
                f"({p.get('title')}, based in {p.get('location')}) for the '{role}' opportunity at '{company}'. "
                "Reference only verified achievements from his summary:\n\n"
                f"{p.get('summary')}"
            )
            return self._result_response(
                req_id,
                {
                    "description": f"Recruiter outreach draft for {role} at {company}",
                    "messages": [
                        {"role": "user", "content": {"type": "text", "text": prompt_text}}
                    ],
                },
            )

        return self._error_response(req_id, ERR_INVALID_PARAMS, f"Unknown prompt: {name}")


def build_default_contact_forwarder(endpoints: List[str]) -> Callable[[Dict[str, Any]], Tuple[bool, Dict[str, Any]]]:
    """Create a contact webhook forwarder reusing the same endpoints as server.py."""

    def _forward(payload: Dict[str, Any]) -> Tuple[bool, Dict[str, Any]]:
        data = json.dumps(payload).encode("utf-8")
        for endpoint in endpoints:
            try:
                req = urllib.request.Request(
                    endpoint,
                    data=data,
                    headers={"Content-Type": "application/json", "Accept": "application/json"},
                    method="POST",
                )
                timeout = 15 if endpoint.startswith("https://") else 4
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    raw = resp.read().decode("utf-8", errors="replace")
                    try:
                        parsed = json.loads(raw)
                    except json.JSONDecodeError:
                        parsed = {"raw": raw}
                    return True, parsed if isinstance(parsed, dict) else {"result": parsed}
            except Exception:
                continue
        return False, {}

    return _forward
