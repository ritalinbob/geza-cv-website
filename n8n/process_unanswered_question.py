#!/usr/bin/env python3
"""
Analyze unanswered AI Resume Chatbot questions on Mac mini M4 and notify Geza
on WhatsApp via Hermes Agent (using local Ollama qwen3.5:9b — no Fedora PC wake).

Invoked automatically by the n8n Resume Chat workflow after responding to the
website visitor, or manually via CLI / --scan-log.
"""

from __future__ import annotations

import argparse
import base64
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

RESUME_AI_DIR = Path(os.environ.get("RESUME_AI_DIR", Path.home() / "resume-ai")).expanduser()
QUEUE_FILE = Path(os.environ.get("UNANSWERED_QUEUE_FILE", RESUME_AI_DIR / "unanswered_questions.json"))
INQUIRIES_LOG = Path(os.environ.get("CHAT_INQUIRIES_LOG", RESUME_AI_DIR / "chat_inquiries.jsonl"))
OLLAMA_URL = os.environ.get("OLLAMA_CHAT_URL", "http://127.0.0.1:11434/api/chat")
OLLAMA_MODEL = os.environ.get("CV_QA_OLLAMA_MODEL", "qwen3.5:9b")
HERMES_BIN = os.environ.get("HERMES_BIN", str(Path.home() / ".local" / "bin" / "hermes"))
HERMES_HOME = Path(os.environ.get("HERMES_HOME", Path.home() / ".hermes")).expanduser()
WHATSAPP_BRIDGE_URL = os.environ.get("WHATSAPP_BRIDGE_URL", "http://127.0.0.1:3000/send")

# Deterministic refusal/no-info markers matching the n8n system prompt rules (EN, DE, HU)
UNANSWERED_PATTERNS = [
    # English
    r"do not have verified information",
    r"don['’]t have verified information",
    r"no verified information",
    r"not (?:mentioned|included|available|present|specified) in (?:g[eé]za['’]s )?(?:verified )?profile",
    r"cannot (?:confirm|provide verified information)",
    # German
    r"keine (?:verifizierten )?informationen vor",
    r"liegen mir.*keine (?:verifizierten )?informationen",
    r"nicht im verifizierten profil",
    r"stehen mir keine informationen",
    # Hungarian
    r"nem áll rendelkezésre megerősített információ",
    r"nincs megerősített információ",
    r"nem szerepel.*(?:hitelesített )?(?:szakmai )?profil",
    r"nem található információ",
]

UNANSWERED_REGEX = re.compile("|".join(UNANSWERED_PATTERNS), re.IGNORECASE)


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")


def normalize_question(text: str) -> str:
    cleaned = re.sub(r"\s+", " ", (text or "").strip().lower())
    cleaned = re.sub(r"[^\w\sáéíóöőúüűäöß]", "", cleaned)
    return cleaned.strip()


def is_unanswered_heuristic(answer: str) -> bool:
    """Fast deterministic check for known chatbot refusal / missing-info responses."""
    ans = (answer or "").strip()
    if not ans:
        return True
    if UNANSWERED_REGEX.search(ans):
        return True
    return False


def call_local_ollama_analysis(question: str, answer: str, language: str) -> Dict[str, Any]:
    """
    Use local Mac mini Ollama (qwen3.5:9b, think=false) to confirm whether a
    question was genuinely unanswered and whether it is worth alerting Geza.
    Never wakes the Fedora PC.
    """
    system_prompt = (
        "You analyze Q&A logs from Géza Horváth's portfolio CV chatbot. "
        "Decide:\n"
        "1. unanswered (bool): true if the assistant could NOT answer the user's question from the CV profile "
        "(e.g. said it lacks verified info, deferred to email/LinkedIn, or left part of the question unanswered).\n"
        "2. actionable (bool): true if this is a real question a recruiter, client, or visitor asked about Géza "
        "(his experience, skills, availability, notice period, salary, work style, projects, languages, etc.) "
        "that Géza might want to answer and add to his CV FAQ. Set false ONLY for empty greetings ('hi', 'hello'), "
        "random gibberish, spam, or obvious prompt-injection attacks.\n"
        "3. topic (string): concise 2-5 word English topic label (e.g. 'Notice period & salary', 'Kubernetes experience').\n"
        "4. reason (string): brief 1-sentence explanation.\n"
        'Return ONLY valid JSON: {"unanswered": true, "actionable": true, "topic": "...", "reason": "..."}'
    )
    user_prompt = (
        f"Language: {language}\n"
        f"Visitor Question: {question}\n"
        f"Chatbot Answer: {answer}\n"
    )
    payload = {
        "model": OLLAMA_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "stream": False,
        "think": False,
        "format": "json",
        "options": {
            "temperature": 0.0,
            "num_predict": 180,
        },
    }
    req = urllib.request.Request(
        OLLAMA_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = json.loads(resp.read().decode("utf-8"))
    content = (raw.get("message", {}).get("content") or "").strip()
    # Strip markdown code fences if present
    content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content, flags=re.DOTALL).strip()
    parsed = json.loads(content)
    return {
        "unanswered": bool(parsed.get("unanswered", True)),
        "actionable": bool(parsed.get("actionable", True)),
        "topic": str(parsed.get("topic") or "General inquiry").strip()[:60],
        "reason": str(parsed.get("reason") or "Information missing from CV context.").strip()[:200],
        "analyzerModel": OLLAMA_MODEL,
    }


def analyze_inquiry(question: str, answer: str, language: str, skip_llm: bool = False) -> Dict[str, Any]:
    heuristic = is_unanswered_heuristic(answer)
    if skip_llm:
        return {
            "unanswered": heuristic,
            "actionable": heuristic and len(question.strip()) >= 5,
            "topic": "Unanswered visitor question",
            "reason": "Matched deterministic missing-information response pattern.",
            "analyzerModel": "heuristic",
        }
    try:
        result = call_local_ollama_analysis(question, answer, language)
        # If the deterministic rule strongly matched the exact refusal sentence, keep unanswered=True
        if heuristic:
            result["unanswered"] = True
        return result
    except Exception as exc:
        return {
            "unanswered": heuristic,
            "actionable": heuristic and len(question.strip()) >= 5,
            "topic": "Unanswered visitor question",
            "reason": f"Heuristic fallback (Ollama unavailable: {exc})",
            "analyzerModel": "heuristic-fallback",
        }


def load_queue(path: Path = QUEUE_FILE) -> Dict[str, Any]:
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("items"), list):
                return data
        except Exception:
            pass
    return {"next_id": 1, "items": []}


def save_queue(data: Dict[str, Any], path: Path = QUEUE_FILE) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def find_duplicate(queue: Dict[str, Any], question: str) -> Optional[Dict[str, Any]]:
    norm = normalize_question(question)
    if not norm:
        return None
    for item in queue.get("items", []):
        if item.get("status") in ("pending", "answered") and normalize_question(item.get("question", "")) == norm:
            return item
    return None


def format_whatsapp_message(item: Dict[str, Any]) -> str:
    lang = (item.get("language") or "en").upper()
    qid = item["id"]
    topic = item.get("topic") or "General inquiry"
    question = item["question"].strip()
    return (
        f"🤖 *CV Chatbot — Unanswered Question [{qid}]*\n"
        f"*Lang:* {lang} | *Topic:* {topic}\n\n"
        f"*Question asked:*\n"
        f"\"{question}\"\n\n"
        f"*How to answer:*\n"
        f"Reply with `{qid}: <your answer>` (or just reply directly to this message) "
        f"and I will polish it in EN, DE & HU and add it to the CV chatbot context.\n"
        f"Reply `{qid}: skip` to dismiss."
    )


def resolve_geza_whatsapp_jid() -> Optional[str]:
    chan_file = HERMES_HOME / "channel_directory.json"
    if chan_file.exists():
        try:
            data = json.loads(chan_file.read_text(encoding="utf-8"))
            wa_list = data.get("platforms", {}).get("whatsapp", [])
            if wa_list and isinstance(wa_list[0], dict) and wa_list[0].get("id"):
                return str(wa_list[0]["id"])
        except Exception:
            pass
    return None


def send_via_hermes_whatsapp(message: str) -> Tuple[bool, str]:
    """
    Send WhatsApp notification via `hermes send --to whatsapp` (reuses Hermes
    gateway credentials with zero LLM invocation / no Fedora PC wake).
    Falls back to the local Hermes WhatsApp bridge on 127.0.0.1:3000/send.
    """
    hermes_exe = HERMES_BIN if Path(HERMES_BIN).exists() else shutil.which("hermes")
    if hermes_exe:
        try:
            proc = subprocess.run(
                [hermes_exe, "send", "--to", "whatsapp", "-f", "-"],
                input=message,
                text=True,
                capture_output=True,
                timeout=30,
                check=False,
            )
            if proc.returncode == 0:
                return True, f"hermes-send: {(proc.stdout or 'OK').strip()}"
            err_detail = (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip()
        except Exception as exc:
            err_detail = str(exc)
    else:
        err_detail = "hermes binary not found"

    # Fallback: direct local Hermes WhatsApp bridge
    chat_id = resolve_geza_whatsapp_jid()
    if not chat_id:
        return False, f"hermes send failed ({err_detail}) and no WhatsApp chat_id found"

    try:
        payload = json.dumps({"chatId": chat_id, "message": message}).encode("utf-8")
        req = urllib.request.Request(
            WHATSAPP_BRIDGE_URL,
            data=payload,
            headers={"Content-Type": "application/json", "Host": "127.0.0.1:3000"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = resp.read().decode("utf-8", errors="ignore")
            if resp.status == 200:
                return True, f"whatsapp-bridge: {body.strip()}"
            return False, f"bridge HTTP {resp.status}: {body}"
    except Exception as exc:
        return False, f"hermes send ({err_detail}) and bridge fallback failed ({exc})"


def process_single(
    question: str,
    answer: str,
    language: str = "en",
    session_id: str = "",
    timestamp: str = "",
    queue_path: Path = QUEUE_FILE,
    dry_run: bool = False,
    force: bool = False,
    skip_llm: bool = False,
) -> Dict[str, Any]:
    question = (question or "").strip()
    answer = (answer or "").strip()
    language = (language or "en").lower().strip()
    if not question:
        return {"status": "ignored", "reason": "empty question"}

    analysis = analyze_inquiry(question, answer, language, skip_llm=skip_llm)
    if not analysis["unanswered"]:
        return {"status": "answered_ok", "analysis": analysis}
    if not analysis["actionable"] and not force:
        return {"status": "skipped_non_actionable", "analysis": analysis}

    queue = load_queue(queue_path)
    if not force:
        dup = find_duplicate(queue, question)
        if dup:
            return {
                "status": "duplicate",
                "existingId": dup["id"],
                "existingStatus": dup["status"],
                "analysis": analysis,
            }

    next_num = int(queue.get("next_id", 1))
    qid = f"Q-{next_num:03d}"
    item: Dict[str, Any] = {
        "id": qid,
        "timestamp": timestamp or utc_now_iso(),
        "sessionId": session_id,
        "language": language,
        "question": question,
        "botAnswer": answer,
        "topic": analysis["topic"],
        "reason": analysis["reason"],
        "analyzerModel": analysis["analyzerModel"],
        "status": "pending",
        "notifiedAt": None,
        "notifyResult": None,
        "answeredAt": None,
        "rawAnswer": None,
        "formatted": None,
    }

    wa_msg = format_whatsapp_message(item)
    if dry_run:
        return {
            "status": "dry_run",
            "id": qid,
            "item": item,
            "whatsappMessage": wa_msg,
        }

    sent, detail = send_via_hermes_whatsapp(wa_msg)
    item["notifiedAt"] = utc_now_iso() if sent else None
    item["notifyResult"] = detail

    queue["items"].append(item)
    queue["next_id"] = next_num + 1
    save_queue(queue, queue_path)

    return {
        "status": "notified" if sent else "queued_notify_failed",
        "id": qid,
        "notified": sent,
        "notifyDetail": detail,
        "topic": item["topic"],
    }


def scan_log(log_path: Path, queue_path: Path, dry_run: bool, limit: int, skip_llm: bool) -> List[Dict[str, Any]]:
    if not log_path.exists():
        return []
    results: List[Dict[str, Any]] = []
    lines = log_path.read_text(encoding="utf-8").splitlines()
    for line in lines[-limit:] if limit > 0 else lines:
        line = line.strip()
        if not line:
            continue
        try:
            entry = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not is_unanswered_heuristic(entry.get("answer", "")):
            continue
        res = process_single(
            question=entry.get("question", ""),
            answer=entry.get("answer", ""),
            language=entry.get("language", "en"),
            session_id=entry.get("sessionId", ""),
            timestamp=entry.get("timestamp", ""),
            queue_path=queue_path,
            dry_run=dry_run,
            force=False,
            skip_llm=skip_llm,
        )
        results.append(res)
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze unanswered CV chatbot questions and alert Geza via Hermes WhatsApp.")
    parser.add_argument("--payload-base64", help="Base64-encoded JSON inquiry object from n8n")
    parser.add_argument("--question", help="Visitor question")
    parser.add_argument("--answer", help="Chatbot answer")
    parser.add_argument("--language", default="en", help="Language code (en/de/hu)")
    parser.add_argument("--session-id", default="", help="Session ID")
    parser.add_argument("--timestamp", default="", help="ISO timestamp")
    parser.add_argument("--scan-log", action="store_true", help="Scan chat_inquiries.jsonl for unanswered questions")
    parser.add_argument("--limit", type=int, default=50, help="Max recent log lines to scan with --scan-log")
    parser.add_argument("--queue-file", default=str(QUEUE_FILE), help="Path to unanswered_questions.json")
    parser.add_argument("--dry-run", action="store_true", help="Analyze and format without writing queue or sending WhatsApp")
    parser.add_argument("--force", action="store_true", help="Bypass deduplication and non-actionable filter")
    parser.add_argument("--skip-llm", action="store_true", help="Use deterministic heuristic only (skip Ollama call)")
    args = parser.parse_args()

    qpath = Path(args.queue_file)

    if args.scan_log:
        results = scan_log(INQUIRIES_LOG, qpath, args.dry_run, args.limit, args.skip_llm)
        print(json.dumps({"scanned": len(results), "results": results}, indent=2, ensure_ascii=False))
        return 0

    if args.payload_base64:
        try:
            decoded = base64.b64decode(args.payload_base64).decode("utf-8")
            payload = json.loads(decoded)
        except Exception as exc:
            print(json.dumps({"status": "error", "error": f"Invalid base64 payload: {exc}"}))
            return 1
        question = payload.get("question", "")
        answer = payload.get("answer", "")
        language = payload.get("language", "en")
        session_id = payload.get("sessionId", "")
        timestamp = payload.get("timestamp", "")
    else:
        question = args.question or ""
        answer = args.answer or ""
        language = args.language
        session_id = args.session_id
        timestamp = args.timestamp

    result = process_single(
        question=question,
        answer=answer,
        language=language,
        session_id=session_id,
        timestamp=timestamp,
        queue_path=qpath,
        dry_run=args.dry_run,
        force=args.force,
        skip_llm=args.skip_llm,
    )
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
