#!/usr/bin/env python3
"""Unit tests for the Geza Horvath CV MCP Streamable HTTP Server."""

import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from mcp_server import DEFAULT_PROTOCOL_VERSION, GezaMCPServer


class TestGezaMCPServer(unittest.TestCase):
    def setUp(self) -> None:
        self.sent_payloads = []

        def fake_contact_forwarder(payload):
            self.sent_payloads.append(payload)
            return True, {"submissionId": "SUB-TEST-123"}

        self.server = GezaMCPServer(
            contact_forwarder=fake_contact_forwarder,
            inquiry_rate_limit=2,
        )

    def _rpc(self, method: str, params=None, req_id=1, headers=None, client_ip="10.0.0.1"):
        msg = {"jsonrpc": "2.0", "method": method}
        if req_id is not None:
            msg["id"] = req_id
        if params is not None:
            msg["params"] = params
        status, resp_headers, body = self.server.handle_http_post(
            json.dumps(msg).encode("utf-8"),
            headers=headers or {},
            client_ip=client_ip,
        )
        parsed = json.loads(body.decode("utf-8")) if body else None
        return status, resp_headers, parsed

    def test_discovery_document(self) -> None:
        doc = self.server.get_discovery_document()
        self.assertEqual(doc["serverInfo"]["name"], "geza-horvath-cv")
        self.assertIn("get_profile", doc["capabilities"]["tools"])
        self.assertIn("geza://resume", doc["capabilities"]["resources"])
        self.assertIn("evaluate_candidate_fit", doc["capabilities"]["prompts"])

    def test_initialize_and_session_header(self) -> None:
        status, headers, data = self._rpc(
            "initialize",
            {
                "protocolVersion": "2025-03-26",
                "clientInfo": {"name": "test-client", "version": "1.0"},
                "capabilities": {},
            },
        )
        self.assertEqual(status, 200)
        self.assertIn("Mcp-Session-Id", headers)
        self.assertEqual(data["result"]["protocolVersion"], "2025-03-26")
        self.assertEqual(data["result"]["serverInfo"]["name"], "geza-horvath-cv")
        self.assertIn("CORS", "CORS")
        self.assertEqual(headers["Access-Control-Allow-Origin"], "*")

    def test_initialize_negotiates_fallback_version(self) -> None:
        status, _, data = self._rpc("initialize", {"protocolVersion": "2099-01-01"})
        self.assertEqual(status, 200)
        self.assertEqual(data["result"]["protocolVersion"], DEFAULT_PROTOCOL_VERSION)

    def test_notification_returns_202(self) -> None:
        status, _, data = self._rpc("notifications/initialized", {}, req_id=None)
        self.assertEqual(status, 202)
        self.assertIsNone(data)

    def test_ping(self) -> None:
        status, _, data = self._rpc("ping")
        self.assertEqual(status, 200)
        self.assertEqual(data["result"], {})

    def test_tools_list(self) -> None:
        status, _, data = self._rpc("tools/list")
        self.assertEqual(status, 200)
        names = [t["name"] for t in data["result"]["tools"]]
        self.assertEqual(
            names,
            [
                "get_profile",
                "get_experience",
                "get_skills",
                "check_availability",
                "ask_about_geza",
                "send_inquiry",
            ],
        )

    def test_tool_get_profile_multilingual(self) -> None:
        for lang, expected_word in [("en", "Vienna"), ("de", "Wien"), ("hu", "Bécs")]:
            status, _, data = self._rpc(
                "tools/call", {"name": "get_profile", "arguments": {"language": lang}}
            )
            self.assertEqual(status, 200)
            self.assertFalse(data["result"]["isError"])
            self.assertIn(expected_word, data["result"]["content"][0]["text"])
            self.assertEqual(data["result"]["structuredContent"]["language"], lang)

    def test_tool_get_experience_filtering(self) -> None:
        status, _, data = self._rpc(
            "tools/call", {"name": "get_experience", "arguments": {"topic": "MCP"}}
        )
        self.assertEqual(status, 200)
        sc = data["result"]["structuredContent"]
        self.assertEqual(sc["count"], 1)
        self.assertEqual(sc["roles"][0]["company"], "Ontinue")

        status2, _, data2 = self._rpc(
            "tools/call", {"name": "get_experience", "arguments": {"company": "Tricentis"}}
        )
        self.assertEqual(status2, 200)
        self.assertEqual(data2["result"]["structuredContent"]["roles"][0]["company"], "Tricentis GmbH")

    def test_tool_get_skills_and_availability(self) -> None:
        status, _, data = self._rpc(
            "tools/call", {"name": "get_skills", "arguments": {"category": "ai"}}
        )
        self.assertEqual(status, 200)
        self.assertIn("Model Context Protocol", data["result"]["content"][0]["text"])

        status2, _, data2 = self._rpc(
            "tools/call", {"name": "check_availability", "arguments": {}}
        )
        self.assertEqual(status2, 200)
        self.assertTrue(data2["result"]["structuredContent"]["open_to_employment"])

    def test_tool_ask_about_geza(self) -> None:
        status, _, data = self._rpc(
            "tools/call",
            {
                "name": "ask_about_geza",
                "arguments": {"question": "What certifications does Geza hold?", "language": "en"},
            },
        )
        self.assertEqual(status, 200)
        self.assertIn("Certified Application Developer", data["result"]["content"][0]["text"])

    def test_tool_send_inquiry_dry_run_and_rate_limit(self) -> None:
        # Dry run should not transmit or consume rate limit
        status, _, data = self._rpc(
            "tools/call",
            {
                "name": "send_inquiry",
                "arguments": {
                    "name": "Sarah Jenkins",
                    "email": "sarah@example.com",
                    "company": "Acme Corp",
                    "message": "Interested in discussing a Lead ServiceNow Architect role.",
                    "dry_run": True,
                },
            },
        )
        self.assertEqual(status, 200)
        self.assertFalse(data["result"]["isError"])
        self.assertEqual(data["result"]["structuredContent"]["status"], "dry_run_valid")
        self.assertEqual(len(self.sent_payloads), 0)

        # Two real sends succeed (limit=2), third is rate-limited
        for _ in range(2):
            st, _, dt = self._rpc(
                "tools/call",
                {
                    "name": "send_inquiry",
                    "arguments": {
                        "name": "Sarah Jenkins",
                        "email": "sarah@example.com",
                        "message": "Let's schedule an architecture interview.",
                    },
                },
                client_ip="203.0.113.5",
            )
            self.assertEqual(st, 200)
            self.assertFalse(dt["result"]["isError"])

        st3, _, dt3 = self._rpc(
            "tools/call",
            {
                "name": "send_inquiry",
                "arguments": {
                    "name": "Sarah Jenkins",
                    "email": "sarah@example.com",
                    "message": "Third attempt should be rate-limited.",
                },
            },
            client_ip="203.0.113.5",
        )
        self.assertEqual(st3, 200)
        self.assertTrue(dt3["result"]["isError"])
        self.assertEqual(dt3["result"]["structuredContent"]["status"], "rate_limited")

    def test_resources_list_and_read(self) -> None:
        status, _, data = self._rpc("resources/list")
        self.assertEqual(status, 200)
        uris = [r["uri"] for r in data["result"]["resources"]]
        self.assertEqual(uris, ["geza://profile", "geza://resume", "geza://faq"])

        st, _, res = self._rpc("resources/read", {"uri": "geza://resume"})
        self.assertEqual(st, 200)
        self.assertIn("Lead ServiceNow Architect", res["result"]["contents"][0]["text"])

    def test_prompts_list_and_get(self) -> None:
        status, _, data = self._rpc("prompts/list")
        self.assertEqual(status, 200)
        names = [p["name"] for p in data["result"]["prompts"]]
        self.assertIn("evaluate_candidate_fit", names)

        st, _, res = self._rpc(
            "prompts/get",
            {
                "name": "evaluate_candidate_fit",
                "arguments": {"job_description": "Lead ServiceNow Architect in Vienna"},
            },
        )
        self.assertEqual(st, 200)
        self.assertIn("Lead ServiceNow Architect in Vienna", res["result"]["messages"][0]["content"]["text"])

    def test_batch_and_invalid_json(self) -> None:
        batch = [
            {"jsonrpc": "2.0", "id": 1, "method": "ping"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
        ]
        status, _, body = self.server.handle_http_post(json.dumps(batch).encode("utf-8"))
        self.assertEqual(status, 200)
        parsed = json.loads(body.decode("utf-8"))
        self.assertEqual(len(parsed), 2)

        st_bad, _, body_bad = self.server.handle_http_post(b"{not-valid-json")
        self.assertEqual(st_bad, 400)
        self.assertEqual(json.loads(body_bad.decode("utf-8"))["error"]["code"], -32700)


if __name__ == "__main__":
    unittest.main()
