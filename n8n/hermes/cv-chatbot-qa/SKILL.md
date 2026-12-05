---
name: cv-chatbot-qa
description: Process Geza's WhatsApp replies to unanswered portfolio CV chatbot questions, grammar-correct and translate them into EN/DE/HU (with Hungarian proofread pass) using local Ollama (qwen3.5:9b) on Mac mini M6, and update the live n8n CV context files.
---

# CV Chatbot Unanswered Question Workflow

When visitors ask Geza's portfolio website chatbot (`gezahorvath.dev`) a question that cannot be answered from the verified CV context, the n8n workflow invokes `/Users/gezahorvath/resume-ai/process_unanswered_question.py`, which queues the question in `/Users/gezahorvath/resume-ai/unanswered_questions.json` (with an ID like `Q-001`) and sends Geza a WhatsApp alert.

## Fast Execution Rule (1 Tool Call Only)

**DO NOT** run `session_search`, `read_file`, or exploratory shell commands first. Run `apply_cv_answer.py` directly in **one** `terminal` tool call:

1. **Process one or multiple WhatsApp replies/skips in a single call (preferred):**
   ```bash
   /usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --message "<Geza's exact WhatsApp message>"
   ```
   - Supports multiple replies in one message (e.g. `Q-002: Born in 1986.\nQ-003: skip`).
   - Supports a single unprefixed reply (defaults to the most recent pending question).
   - Uses local Ollama `qwen3.5:9b` on Mac mini M6 (`127.0.0.1:11434`) with a dedicated Hungarian grammar proofread pass, creates timestamped backups in `~/resume-ai/context_backups/`, and atomically updates:
     - `/Users/gezahorvath/.n8n-files/geza-cv-context.md` (live immediately for n8n)
     - `/Users/gezahorvath/resume-ai/geza-cv-context.md`
     - `geza-cv-context.de.md` and `geza-cv-context.hu.md` in both directories.

2. **List pending unanswered questions:**
   ```bash
   /usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --list
   ```

3. **Explicit single-question flags (alternative):**
   ```bash
   /usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --id Q-002 --answer "<answer>"
   /usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --id Q-003 --skip
   ```

## WhatsApp Confirmation Format

Reply concisely on WhatsApp with the IDs updated or skipped and the polished EN, DE, and HU entries from stdout.
