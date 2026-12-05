---
name: cv-chatbot-qa
description: Process Geza's WhatsApp replies to unanswered portfolio CV chatbot questions, grammar-correct and translate them into EN/DE/HU using local Ollama (qwen3.5:9b) on Mac mini, and update the live n8n CV context files.
---

# CV Chatbot Unanswered Question Workflow

When visitors ask Geza's portfolio website chatbot (`gezahorvath.dev`) a question that cannot be answered from the verified CV context, the n8n workflow invokes `/Users/gezahorvath/resume-ai/process_unanswered_question.py`, which queues the question in `/Users/gezahorvath/resume-ai/unanswered_questions.json` (with an ID like `Q-001`) and sends Geza a WhatsApp alert.

## When to Trigger This Skill

Trigger when Geza sends a WhatsApp message (or CLI command) that:
- References a CV chatbot question ID such as `Q-001: ...`, `Q-2: ...`, or `Q-001 skip`
- Replies directly to a `CV Chatbot — Unanswered Question [Q-xxx]` WhatsApp alert with an answer or `skip` / `ignore`
- Asks to list pending unanswered CV chatbot questions (e.g. *"list unanswered chatbot questions"*, *"any pending CV questions?"*)

## Commands to Run (Local Mac mini Ollama `qwen3.5:9b` — No Fedora Wake Needed)

1. **List pending unanswered questions:**
   ```bash
   /usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --list
   ```

2. **Apply Geza's answer to a specific question ID (or latest pending if ID omitted):**
   ```bash
   /usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --id Q-001 --answer "<Geza's exact reply>"
   ```
   - Omit `--id` if Geza replied without specifying an ID and there is a pending question; the script automatically selects the most recent pending question.
   - The script uses local Ollama `qwen3.5:9b` on `127.0.0.1:11434` to grammar-correct and translate the Q&A into **English, German, and Hungarian** (third-person professional CV style), creates timestamped backups in `~/resume-ai/context_backups/`, and atomically updates:
     - `/Users/gezahorvath/.n8n-files/geza-cv-context.md` (live file read by n8n on every chat request)
     - `/Users/gezahorvath/resume-ai/geza-cv-context.md`
     - `geza-cv-context.de.md` and `geza-cv-context.hu.md` in both directories.

3. **Dismiss / skip a question:**
   ```bash
   /usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --id Q-001 --skip
   ```

## WhatsApp Confirmation Format

After `apply_cv_answer.py` succeeds, reply concisely on WhatsApp showing:
- The question ID (`Q-xxx`) marked as updated and live immediately
- The polished EN, DE, and HU Q&A entries added to `geza-cv-context.md`
