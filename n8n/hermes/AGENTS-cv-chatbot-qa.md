## Handling Unanswered CV Chatbot Questions on WhatsApp
When Geza replies on WhatsApp to an unanswered CV chatbot alert (`🤖 CV Chatbot — Unanswered Question [Q-xxx]`), references a question ID like `Q-001: <answer>` / `Q-001: skip`, or asks to list pending chatbot questions:
1. To list pending questions, run:
   `/usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --list`
2. If Geza wants to skip/dismiss a question (`skip`, `ignore`, `dismiss`), run:
   `/usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --id <Q-xxx> --skip` (omit `--id` to skip the latest pending question) and confirm briefly on WhatsApp.
3. If Geza provides an answer (with or without an explicit `Q-xxx` ID), run:
   `/usr/bin/python3 /Users/gezahorvath/resume-ai/apply_cv_answer.py --id <Q-xxx> --answer "<Geza's exact answer>"` (omit `--id` if he did not include one; it defaults to the most recent pending question).
4. This script uses local Ollama `qwen3.5:9b` on the Mac mini to grammar-correct and translate the Q&A into EN, DE, and HU and atomically updates `/Users/gezahorvath/.n8n-files/geza-cv-context.md` (live immediately for the website chatbot) plus mirror copies.
5. Reply concisely on WhatsApp confirming the update is live and showing the added EN, DE, and HU entries from the script's JSON output.
