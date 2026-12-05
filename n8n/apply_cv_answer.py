#!/usr/bin/env python3
"""
Process Geza's WhatsApp reply to an unanswered CV chatbot question:
  1. Looks up the pending question by ID (e.g. Q-001) or defaults to the latest pending one.
  2. Uses local Ollama qwen3.5:9b on Mac mini M6 (no Fedora PC wake) to produce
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


def proofread_hungarian_entry(
    en_entry: Dict[str, str],
    hu_entry: Dict[str, str],
    model: str = OLLAMA_MODEL,
) -> Dict[str, str]:
    """
    Dedicated second pass on Mac mini M6 Ollama (qwen3.5:9b) to proofread and
    polish Hungarian grammar (case suffixes, vowel harmony, natural HR/IT idioms)
    against the English source while preserving all facts, dates, and emails.
    """
    system_prompt = (
        "Te egy anyanyelvi magyar szakmai lektor és HR/IT szövegszerkesztő vagy.\n"
        "Feladatod: ellenőrizd és javítsd ki az alábbi magyar CV GYIK kérdést és választ az angol eredeti alapján.\n\n"
        "Szigorú szabályok:\n"
        "1. Ellenőrizd a magyar esetragokat és vonzatokat (pl. 'nem ad meg bérigényt' vagy 'nem közöl bérigényt', "
        "SOHA ne írj hibás 'nem közöl bérigénnyel' alakot; 'bérrel kapcsolatos kérdésekkel' a mesterkélt 'bérszempontú' helyett).\n"
        "2. Ellenőrizd a magánhangzó-harmóniát, a természetes magyar szórendet és a harmadik személyű szakmai stílust ('Géza...', 'Ő...').\n"
        "3. TARTALMI HŰSÉG: Minden dátumot, évet (pl. 2027), számot és e-mail címet pontosan tarts meg, ne adj hozzá új tényt.\n"
        "4. A kérdés végén legyen '?' jel.\n\n"
        'KIZÁRÓLAG érvényes JSON-t adj vissza: {"question": "...", "answer": "..."}'
    )
    user_prompt = (
        f"English reference Q: {en_entry['question']}\n"
        f"English reference A: {en_entry['answer']}\n\n"
        f"Draft Hungarian Q: {hu_entry['question']}\n"
        f"Draft Hungarian A: {hu_entry['answer']}\n"
    )
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "stream": False,
        "think": False,
        "format": "json",
        "options": {"temperature": 0.0, "num_predict": 260},
    }
    try:
        req = urllib.request.Request(
            OLLAMA_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=40) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        content = (raw.get("message", {}).get("content") or "").strip()
        content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content, flags=re.DOTALL).strip()
        parsed = json.loads(content)
        q_str = re.sub(r"\s+", " ", str(parsed.get("question") or "")).strip()
        a_str = re.sub(r"\s+", " ", str(parsed.get("answer") or "")).strip()
        if q_str and a_str:
            if not q_str.endswith("?"):
                q_str += "?"
            return {"question": q_str, "answer": a_str}
    except Exception:
        pass
    return hu_entry


def parse_batch_replies(message: str) -> List[Tuple[str, str]]:
    """
    Parse one or more `Q-xxx: <reply>` items from a single WhatsApp message.
    Supports multi-line or single-line messages such as:
      Q-002: Born in 1986.
      Q-003: skip
    """
    pattern = re.compile(r"(?:^|[\n\r;])\s*(Q-?\d+)\s*[:\-–—]\s*", re.IGNORECASE)
    matches = list(pattern.finditer(message or ""))
    if not matches:
        return []
    results: List[Tuple[str, str]] = []
    for idx, match in enumerate(matches):
        qid = normalize_qid(match.group(1)) or match.group(1).upper()
        start = match.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(message)
        body = message[start:end].strip()
        if body:
            results.append((qid, body))
    return results


def is_skip_reply(text: str) -> bool:
    return bool(re.fullmatch(r"(?:skip|ignore|dismiss|kihagy|kihagyás|überspringen)\.?", (text or "").strip(), re.IGNORECASE))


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
            # Dedicated Hungarian grammar & case-suffix proofread pass
            validated["hu"] = proofread_hungarian_entry(validated["en"], validated["hu"], model=model)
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


def apply_single_item(
    queue: Dict[str, Any],
    qpath: Path,
    qid: Optional[str],
    raw_answer: Optional[str],
    skip: bool,
    model: str,
    dry_run: bool,
    adhoc_question: Optional[str] = None,
) -> Tuple[int, Dict[str, Any]]:
    target = find_target_question(queue, qid) if not adhoc_question else None

    if skip or (raw_answer and is_skip_reply(raw_answer)):
        if not target:
            return 1, {"status": "error", "id": qid, "error": "No matching pending question found."}
        target["status"] = "skipped"
        target["answeredAt"] = utc_now_iso()
        if not dry_run:
            save_queue(queue, qpath)
        return 0, {"status": "skipped", "id": target["id"], "question": target["question"]}

    if not raw_answer or not raw_answer.strip():
        return 1, {"status": "error", "id": qid, "error": "--answer is required unless --list or --skip is used."}

    if adhoc_question:
        orig_question = adhoc_question.strip()
        src_lang = "en"
        qid_label = "AD-HOC"
    else:
        if not target:
            return 1, {"status": "error", "id": qid, "error": f"No pending question found (id={qid or 'latest'})."}
        orig_question = target["question"]
        src_lang = target.get("language", "en")
        qid_label = target["id"]

    trilingual = generate_trilingual_faq(
        original_question=orig_question,
        raw_answer=raw_answer.strip(),
        source_language=src_lang,
        model=model,
    )

    if dry_run:
        return 0, {
            "status": "dry_run",
            "id": qid_label,
            "originalQuestion": orig_question,
            "model": model,
            "trilingual": trilingual,
        }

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
        target["rawAnswer"] = raw_answer.strip()
        target["formatted"] = trilingual
        target["formatterModel"] = model
        save_queue(queue, qpath)

    return 0, {
        "status": "updated",
        "id": qid_label,
        "originalQuestion": orig_question,
        "model": model,
        "trilingual": trilingual,
        "updatedFiles": updated_files,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Apply Geza's answer to an unanswered CV chatbot question in EN, DE, and HU."
    )
    parser.add_argument("--list", action="store_true", help="List pending unanswered questions")
    parser.add_argument("--id", dest="qid", help="Question ID (e.g. Q-001). Defaults to latest pending question.")
    parser.add_argument("--answer", help="Geza's raw answer text")
    parser.add_argument(
        "--message",
        help="Full WhatsApp reply text containing one or more 'Q-xxx: <answer|skip>' entries (processed in one call)",
    )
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

    if args.message:
        batch = parse_batch_replies(args.message)
        if not batch:
            # Treat entire message as a reply to the latest pending question
            code, res = apply_single_item(
                queue=queue,
                qpath=qpath,
                qid=args.qid,
                raw_answer=args.message,
                skip=is_skip_reply(args.message),
                model=args.model,
                dry_run=args.dry_run,
            )
            print(json.dumps(res, indent=2, ensure_ascii=False))
            return code
        results = []
        exit_code = 0
        for qid, body in batch:
            code, res = apply_single_item(
                queue=queue,
                qpath=qpath,
                qid=qid,
                raw_answer=body,
                skip=is_skip_reply(body),
                model=args.model,
                dry_run=args.dry_run,
            )
            if code != 0:
                exit_code = code
            results.append(res)
        print(json.dumps({"batchCount": len(results), "results": results}, indent=2, ensure_ascii=False))
        return exit_code

    code, res = apply_single_item(
        queue=queue,
        qpath=qpath,
        qid=args.qid,
        raw_answer=args.answer,
        skip=args.skip,
        model=args.model,
        dry_run=args.dry_run,
        adhoc_question=args.question,
    )
    print(json.dumps(res, indent=2, ensure_ascii=False))
    return code


if __name__ == "__main__":
    sys.exit(main())
