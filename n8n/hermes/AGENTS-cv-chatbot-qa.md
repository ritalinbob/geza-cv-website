## Handling Unanswered CV Chatbot Questions on WhatsApp
When Geza replies on WhatsApp to an unanswered CV chatbot alert (`🤖 CV Chatbot — Unanswered Question [Q-xxx]`), references one or more question IDs (`Q-001: ...`, `Q-002: ...`, `Q-003: skip`), replies with an answer to a pending CV chatbot question, or asks to list pending chatbot questions:
- **FAST PATH — DO NOT call `session_search`, `skill_view`, or `read_file` first.** Execute a **single** `terminal` tool call immediately:
  - **List pending questions:**
    `/usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --list`
  - **Process one OR multiple replies/skips in one call (PREFERRED):**
    `/usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --message "<Geza's exact WhatsApp message>"`
    *(Automatically parses single or multi-line `Q-xxx: <answer|skip>` entries, or applies an unprefixed reply to the latest pending question, runs local Mac mini M6 Ollama `qwen3.5:9b` with EN/DE/HU grammar + Hungarian proofreading, and atomically updates `/Users/gezahorvath/.n8n-files/geza-cv-context.md` plus mirrors.)*
- Immediately reply concisely on WhatsApp with the updated/skipped IDs and the EN, DE, and HU entries returned in the JSON stdout.
