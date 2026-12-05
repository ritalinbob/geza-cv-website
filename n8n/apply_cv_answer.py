#!/usr/bin/env python3
"""
Process Geza's WhatsApp reply to an unanswered CV chatbot question:
  1. Looks up the pending question by ID (e.g. Q-001) or defaults to the latest pending one.
  2. Uses local Ollama qwen3.5:9b on Mac mini M4 (no Fedora PC wake) to produce
     grammatically polished, recruiter-ready third-person Q&A entries in EN, DE, and HU.
  3. Atomically updates the live CV AI context file (~/.n8n-files/geza-cv-context.md)
     plus mirror copies (~/resume-ai/geza-cv-context*.md) with timestamped backups.
  4. Marks the question as answered in ~/resume-ai/unanswered_questions.json.

Invoked by Hermes Agent when Geza replies on WhatsApp, or manually via CLI.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import shutil
import sys
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

RESUME_AI_DIR = Path(os.environ.get("RESUME_AI_DIR", Path.home() / "resume-ai")).expanduser()
N8N_FILES_DIR = Path(os.environ.get("N8N_FILES_DIR", Path.home() / ".n8n-files")).expanduser()
QUEUE_FILE = Path(os.environ.get("UNANSWERED_QUEUE_FILE", RESUME_AI_DIR / "unanswered_questions.json"))
BACKUP_DIR = Path(os.environ.get("CV_CONTEXT_BACKUP_DIR", RESUME_AI_DIR / "context_backups"))
OLLAMA_URL = os.environ.get("OLLAMA_CHAT_URL", "http://127.0.0.1:11434/api/chat")
OLLAMA_MODEL = os.environ.get("CV_QA_OLLAMA_MODEL", "qwen3.5:9b")


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")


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


def normalize_qid(qid: Optional[str]) -> Optional[str]:
    if not qid:
        return None
    m = re.search(r"Q-?(\d+)", qid.strip(), re.IGNORECASE)
    if m:
        return f"Q-{int(m.group(1)):03d}"
    return qid.strip().upper()


def find_target_question(queue: Dict[str, Any], qid: Optional[str]) -> Optional[Dict[str, Any]]:
    items = queue.get("items", [])
    norm = normalize_qid(qid)
    if norm:
        for item in items:
            if normalize_qid(item.get("id")) == norm:
                return item
        return None
    # Default to the most recent pending question
    for item in reversed(items):
        if item.get("status") == "pending":
            return item
    return None


def generate_trilingual_faq(
    original_question: str,
    raw_answer: str,
    source_language: str = "en",
    model: str = OLLAMA_MODEL,
) -> Dict[str, Dict[str, str]]:
    """
    Call local Mac mini Ollama (qwen3.5:9b, think=false) to grammar-correct and
    translate Geza's answer into EN, DE, and HU third-person FAQ entries.
    """
    system_prompt = (
        "You are a native-level trilingual (English, German, Hungarian) technical resume editor for Géza Horváth "
        "(Lead ServiceNow Architect & Technical Lead based near Vienna, Austria).\n"
        "You will receive a visitor's question and Géza's raw reply (which may be brief, informal, "
        "in first person, or contain typos/shorthand).\n\n"
        "Strict rules:\n"
        "1. FACTUAL FIDELITY: Preserve 100% of Géza's facts, dates, years (e.g. 2027), durations, and numbers in ALL THREE languages. NEVER drop a year/date or invent extra facts.\n"
        "2. GRAMMAR & STYLE: Correct all typos, grammar, and spelling. Make BOTH the question and the answer sound completely natural, idiomatic, and recruiter-ready.\n"
        "3. THIRD PERSON FOR BOTH QUESTION AND ANSWER: Rewrite the question as a clean FAQ heading about Géza "
        "(e.g. EN: 'What are Géza's ...?', DE: 'Wie sind Gézas ...?', HU: 'Mennyi Géza ...?'), NOT 'your'/'Ihre'. "
        "Write every answer in the third person ('Géza...', 'He...', 'Er...', 'Ő...').\n"
        "4. LANGUAGE QUALITY:\n"
        "   - en: Crisp, natural professional English.\n"
        "   - de: Crisp, formal standard German (proper umlauts, natural HR/IT terms like 'Kündigungsfrist', 'Gehaltsvorstellungen').\n"
        "   - hu: Idiomatic, grammatically flawless Hungarian with accurate vowel harmony and standard HR/IT terms "
        "(e.g. 'felmondási idő', 'bérigény', 'elérhetőség', 'tapasztalat'). Double-check Hungarian spelling carefully.\n"
        "5. Keep each question to 1 concise sentence ending with '?' and each answer to 1-3 crisp sentences.\n\n"
        "Return ONLY valid JSON with this exact schema:\n"
        "{\n"
        '  "en": {"question": "...", "answer": "..."},\n'
        '  "de": {"question": "...", "answer": "..."},\n'
        '  "hu": {"question": "...", "answer": "..."}\n'
        "}"
    )
    user_prompt = (
        f"Original visitor question (lang={source_language}): {original_question}\n"
        f"Géza's raw answer: {raw_answer}\n"
    )

    last_err: Optional[Exception] = None
    for attempt in range(2):
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "stream": False,
            "think": False,
            "format": "json",
            "options": {
                "temperature": 0.1 if attempt == 0 else 0.0,
                "num_predict": 700,
            },
        }
        try:
            req = urllib.request.Request(
                OLLAMA_URL,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=60) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
            content = (raw.get("message", {}).get("content") or "").strip()
            content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content, flags=re.DOTALL).strip()
            parsed = json.loads(content)
            validated: Dict[str, Dict[str, str]] = {}
            for lang in ("en", "de", "hu"):
                entry = parsed.get(lang)
                if not isinstance(entry, dict):
                    raise ValueError(f"Missing language object: {lang}")
                q_str = re.sub(r"\s+", " ", str(entry.get("question") or "")).strip()
                a_str = re.sub(r"\s+", " ", str(entry.get("answer") or "")).strip()
                if not q_str or not a_str:
                    raise ValueError(f"Empty question or answer for {lang}")
                if not q_str.endswith("?"):
                    q_str += "?"
                validated[lang] = {"question": q_str, "answer": a_str}
            return validated
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Failed to generate valid trilingual FAQ via {model}: {last_err}")


def format_faq_bullet(question: str, answer: str) -> str:
    q_clean = question.strip().replace("\n", " ")
    a_clean = answer.strip().replace("\n", " ")
    return f"* **{q_clean}** {a_clean}"


def insert_into_combined_context(text: str, trilingual: Dict[str, Dict[str, str]]) -> str:
    """
    Insert the EN, DE, and HU FAQ bullets into the respective
    `=== SECTION: EN ===`, `=== SECTION: DE ===`, and `=== SECTION: HU ===`
    blocks of `geza-cv-context.md`.
    """
    section_re = re.compile(r"(=== SECTION:\s*(EN|DE|HU)\s*===)", re.IGNORECASE)
    matches = list(section_re.finditer(text))
    if not matches:
        raise ValueError("Combined context file does not contain === SECTION: EN/DE/HU === markers")

    pieces: List[str] = []
    cursor = 0
    for idx, match in enumerate(matches):
        lang = match.group(2).lower()
        start = match.start()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        if start > cursor:
            pieces.append(text[cursor:start])
        section_body = text[start:end]
        bullet = format_faq_bullet(trilingual[lang]["question"], trilingual[lang]["answer"])
        # Avoid duplicate exact bullet
        if bullet not in section_body:
            stripped = section_body.rstrip("\n")
            trailing_newlines = "\n\n\n" if idx + 1 < len(matches) else "\n"
            section_body = stripped + "\n" + bullet + trailing_newlines
        pieces.append(section_body)
        cursor = end

    if cursor < len(text):
        pieces.append(text[cursor:])
    return "".join(pieces)


def insert_into_standalone_context(text: str, lang: str, entry: Dict[str, str]) -> str:
    """Append the localized FAQ bullet to a standalone .de.md or .hu.md context file."""
    bullet = format_faq_bullet(entry["question"], entry["answer"])
    if bullet in text:
        return text
    header = (
        "### Häufig gestellte Fragen (Ergänzungen)"
        if lang == "de"
        else "### Gyakran Ismételt Kérdések (Kiegészítések)"
    )
    stripped = text.rstrip("\n")
    if header in stripped:
        return stripped + "\n" + bullet + "\n"
    return stripped + f"\n\n{header}\n{bullet}\n"


def backup_file(path: Path, backup_dir: Path = BACKUP_DIR) -> Optional[Path]:
    if not path.exists():
        return None
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    dest = backup_dir / f"{path.name}.{stamp}.bak"
    shutil.copy2(path, dest)
    return dest


def atomic_write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(content, encoding="utf-8")
    tmp.replace(path)


def update_context_files(
    trilingual: Dict[str, Dict[str, str]],
    combined_paths: List[Path],
    standalone_de_paths: List[Path],
    standalone_hu_paths: List[Path],
    backup_dir: Path = BACKUP_DIR,
) -> List[str]:
    updated: List[str] = []

    # 1. Combined 3-language file (primary source read by n8n on every request)
    primary_combined = next((p for p in combined_paths if p.exists()), None)
    if primary_combined is None:
        raise FileNotFoundError(f"No combined geza-cv-context.md found in: {combined_paths}")

    original_text = primary_combined.read_text(encoding="utf-8")
    new_combined_text = insert_into_combined_context(original_text, trilingual)
    backup_file(primary_combined, backup_dir)
    for path in combined_paths:
        if path.parent.exists():
            atomic_write(path, new_combined_text)
            updated.append(str(path))

    # 2. Standalone DE file(s)
    for lang, paths in (("de", standalone_de_paths), ("hu", standalone_hu_paths)):
        primary = next((p for p in paths if p.exists()), None)
        if primary is None:
            continue
        orig = primary.read_text(encoding="utf-8")
        new_text = insert_into_standalone_context(orig, lang, trilingual[lang])
        backup_file(primary, backup_dir)
        for path in paths:
            if path.parent.exists():
                atomic_write(path, new_text)
                updated.append(str(path))

    return updated


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Apply Geza's answer to an unanswered CV chatbot question in EN, DE, and HU."
    )
    parser.add_argument("--list", action="store_true", help="List pending unanswered questions")
    parser.add_argument("--id", dest="qid", help="Question ID (e.g. Q-001). Defaults to latest pending question.")
    parser.add_argument("--answer", help="Geza's raw answer text")
    parser.add_argument("--question", help="Ad-hoc question text (if adding a Q&A not in the queue)")
    parser.add_argument("--skip", action="store_true", help="Mark the question as skipped/dismissed")
    parser.add_argument("--queue-file", default=str(QUEUE_FILE), help="Path to unanswered_questions.json")
    parser.add_argument("--model", default=OLLAMA_MODEL, help="Local Ollama model (default: qwen3.5:9b)")
    parser.add_argument("--dry-run", action="store_true", help="Generate EN/DE/HU entries without modifying files")
    args = parser.parse_args()

    qpath = Path(args.queue_file)
    queue = load_queue(qpath)

    if args.list:
        pending = [
            {
                "id": it["id"],
                "language": it.get("language", "en"),
                "topic": it.get("topic", ""),
                "question": it["question"],
                "timestamp": it.get("timestamp", ""),
            }
            for it in queue.get("items", [])
            if it.get("status") == "pending"
        ]
        print(json.dumps({"pendingCount": len(pending), "pending": pending}, indent=2, ensure_ascii=False))
        return 0

    target = find_target_question(queue, args.qid) if not args.question else None

    if args.skip:
        if not target:
            print(json.dumps({"status": "error", "error": "No matching pending question found."}))
            return 1
        target["status"] = "skipped"
        target["answeredAt"] = utc_now_iso()
        if not args.dry_run:
            save_queue(queue, qpath)
        print(json.dumps({"status": "skipped", "id": target["id"], "question": target["question"]}, indent=2, ensure_ascii=False))
        return 0

    if not args.answer or not args.answer.strip():
        print(json.dumps({"status": "error", "error": "--answer is required unless --list or --skip is used."}))
        return 1

    if args.question:
        orig_question = args.question.strip()
        src_lang = "en"
        qid_label = "AD-HOC"
    else:
        if not target:
            print(json.dumps({"status": "error", "error": f"No pending question found (id={args.qid or 'latest'})."}))
            return 1
        orig_question = target["question"]
        src_lang = target.get("language", "en")
        qid_label = target["id"]

    trilingual = generate_trilingual_faq(
        original_question=orig_question,
        raw_answer=args.answer.strip(),
        source_language=src_lang,
        model=args.model,
    )

    if args.dry_run:
        print(
            json.dumps(
                {
                    "status": "dry_run",
                    "id": qid_label,
                    "originalQuestion": orig_question,
                    "model": args.model,
                    "trilingual": trilingual,
                },
                indent=2,
                ensure_ascii=False,
            )
        )
        return 0

    updated_files = update_context_files(
        trilingual=trilingual,
        combined_paths=[
            N8N_FILES_DIR / "geza-cv-context.md",
            RESUME_AI_DIR / "geza-cv-context.md",
        ],
        standalone_de_paths=[
            N8N_FILES_DIR / "geza-cv-context.de.md",
            RESUME_AI_DIR / "geza-cv-context.de.md",
        ],
        standalone_hu_paths=[
            N8N_FILES_DIR / "geza-cv-context.hu.md",
            RESUME_AI_DIR / "geza-cv-context.hu.md",
        ],
    )

    if target is not None:
        target["status"] = "answered"
        target["answeredAt"] = utc_now_iso()
        target["rawAnswer"] = args.answer.strip()
        target["formatted"] = trilingual
        target["formatterModel"] = args.model
        save_queue(queue, qpath)

    print(
        json.dumps(
            {
                "status": "updated",
                "id": qid_label,
                "originalQuestion": orig_question,
                "model": args.model,
                "trilingual": trilingual,
                "updatedFiles": updated_files,
            },
            indent=2,
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
