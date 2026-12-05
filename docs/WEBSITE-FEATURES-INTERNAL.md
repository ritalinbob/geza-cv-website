# Geza CV Website — Internal Feature & Architecture Reference

> **INTERNAL DOCUMENTATION ONLY**  
> This document is maintained strictly for **owner (Géza Horváth)** and **AI assistant / coding model reference**. It is **not** linked or displayed on the public portfolio website (`gezahorvath.dev`).

---

## 1. Infrastructure & Hosting Topology

- **Public Website:** `https://gezahorvath.dev` — static frontend served via Nginx (`nginx-gezahorvath.conf`, deployed via `deploy.sh`).
- **Always-On AI & Automation Host:** **Mac mini M6** (16 GB Unified Memory, Apple Silicon)
  - Hostname: `Gezas-Mac-mini.local` | Tailscale IP: `100.102.168.90` | SSH alias: `macmini` | User: `gezahorvath`
  - **Note:** Migrated from the earlier Mac mini M4 to the newer **Mac mini M6**.
  - Runs:
    - **n8n** (`pm2` process `n8n-server`, port `5678`)
    - **Ollama** (`homebrew.mxcl.ollama`, port `11434`, local model `qwen3.5:9b` kept resident with `keep_alive: -1`)
    - **Tailscale Funnel** (`tailscale funnel --bg 5678`) for public HTTPS webhook ingress with zero open router ports
    - **Hermes Agent Gateway** (`ai.hermes.gateway` + local WhatsApp bridge on `127.0.0.1:3000`, linked to Geza's WhatsApp `179117467107467@lid`)
- **Secondary Compute (Optional):** Fedora Dual-GPU PC (`fedora-wol` via `~/.hermes/wol-proxy` on port `11435`). **Not required** for the website chatbot, unanswered-question analysis, or trilingual CV context updates — Mac mini M6 (`qwen3.5:9b`) handles all of these locally without waking the Fedora PC.

---

## 2. Website Features Inventory

### 2.1 Multilingual Editorial Portfolio & Resume
- **Primary Entrypoint:** `index.html` with structured trilingual data in `data/landing-content.js` and `translations.js`, interactive logic in `landing/app.js` and `script.js`, and styling in `landing/styles.css` + `styles.css`.
- **Languages:** Live client-side switching across **English (`en`)**, **German (`de`)**, and **Hungarian (`hu`)**.
- **Interactive Modules:**
  - **Telemetry & KPI Visualizations:** `landing/charts.js` — renders career metrics and platform impact charts.
  - **Agentic Build Showcase:** `landing/agentic-build.js` + `landing/agentic-build.css` — interactive visualization of Géza's AI/agentic engineering workflows.
  - **Instant Portfolio Search:** `landing/search.js` — quick client-side filtering/search across skills, projects, and experience.
  - **Downloadable Resumes & Standalone CV Page:** `cv.html`, `docs/Geza Horvath - Resume (English).pdf`, `docs/Geza Horvath - Lebenslauf.pdf`.
- **Additional Layout Variants (archived/experimental):** `v3-mavrk/`, `v4-editorial/`, `v5-sidebar/`.

### 2.2 Grounded AI Career Assistant (Chatbot)
- **Frontend Widget:** `shared/chat-widget.js`, `shared/chat-widget.css`, plus offline verified fallback in `shared/knowledge-base.json`.
  - Features quick-prompt suggestion chips, adaptive theming, 3D thinking orb, architecture step indicator (Mac mini M6 · Encrypted), and multilingual UI (`en` / `de` / `hu`).
- **Backend Workflow:** `n8n/resume-chat-workflow.json` (`POST /webhook/resume-chat`, workflow ID `7oBWG3iTNcbpHVsG`).
  - **Dynamic Context Grounding:** Reads `/Users/gezahorvath/.n8n-files/geza-cv-context.md` from disk on every request and slices the matching `=== SECTION: EN ===`, `=== SECTION: DE ===`, or `=== SECTION: HU ===` block. Updates to this file take effect immediately with zero n8n restart.
  - **Local Inference:** Calls Mac mini M6 Ollama (`http://localhost:11434/api/generate`) with `qwen3.5:9b` and `"think": false` for low-latency, strictly grounded third-person responses.
  - **Anti-Hallucination Rules:** Strictly refuses unverified facts and directs visitors to `ghorvath@gmail.com` or LinkedIn.
  - **Inquiry Logging:** Appends every Q&A (timestamp, sessionId, language, question, answer, durationMs, model, `unansweredSuspected`) to `~/resume-ai/chat_inquiries.jsonl`.

### 2.3 Unanswered-Question Analysis & Hermes WhatsApp Feedback Loop
- **Detection & Notification (`n8n/process_unanswered_question.py`):**
  - Triggered asynchronously by n8n (`Is Question Unanswered?` → `Analyze & Notify via Hermes WhatsApp`) **after** `Respond to Webhook` returns to the visitor (zero added user latency).
  - Uses deterministic EN/DE/HU refusal detection + local Mac mini M6 Ollama (`qwen3.5:9b`, `think: false`) to confirm genuinely unanswered, actionable questions and filter out greetings/spam.
  - Deduplicates and stores pending questions in `~/resume-ai/unanswered_questions.json` with short IDs (`Q-001`, `Q-002`, …).
  - Sends a formatted WhatsApp alert to Geza via `hermes send --to whatsapp` (zero LLM invocation; falls back to `http://127.0.0.1:3000/send`).
  - Supports `--scan-log` to retroactively scan `~/resume-ai/chat_inquiries.jsonl`.
- **WhatsApp Reply → Trilingual CV Context Update (`n8n/apply_cv_answer.py`):**
  - Triggered by Hermes Agent via `~/.hermes/skills/cv-chatbot-qa/SKILL.md` and `~/.hermes/AGENTS.md` (source templates in `n8n/hermes/`) when Geza replies on WhatsApp with `Q-001: <answer>`, replies directly to the latest alert, sends `Q-001: skip`, or asks to list pending questions.
  - Calls local Mac mini M6 Ollama (`qwen3.5:9b`, `think: false` — no Fedora PC wake) to grammar-correct and translate Geza's reply into polished, third-person recruiter-ready FAQ entries in **all 3 languages (EN, DE, HU)** while preserving all dates, numbers, and facts verbatim.
  - Saves timestamped backups in `~/resume-ai/context_backups/` and atomically updates:
    - `~/.n8n-files/geza-cv-context.md` (live n8n source)
    - `~/resume-ai/geza-cv-context.md`
    - `geza-cv-context.de.md` and `geza-cv-context.hu.md` in both directories
  - Marks the question `answered` in `~/resume-ai/unanswered_questions.json` and returns all 3 language entries for WhatsApp confirmation.

### 2.4 Live Streamable HTTP MCP Server & AI Discovery (GEO/AEO)
- **MCP Server:** `mcp_server.py` (mounted at `/mcp` via `server.py`), zero external dependencies, JSON-RPC 2.0 Streamable HTTP backed by `shared/knowledge-base.json`.
  - **Tools (6):** `get_profile`, `get_experience`, `get_skills`, `check_availability`, `ask_about_geza`, `send_inquiry` (rate-limited with `dry_run`).
  - **Resources (3):** `geza://profile`, `geza://resume`, `geza://faq`.
  - **Prompts (2):** `evaluate_candidate_fit`, `draft_recruiter_outreach`.
- **Interactive Playground:** `shared/mcp-demo.js` + `shared/mcp-demo.css` — in-page live MCP tester and client configuration snippets (Claude, ChatGPT, Gemini CLI, Cursor, cURL).
- **Agent & Search Discovery:**
  - `llms.txt` and `llms-full.txt`
  - `.well-known/agent.json` (A2A Agent Card) and `.well-known/mcp.json` (MCP Manifest)
  - `robots.txt`, `sitemap.xml`, and Schema.org JSON-LD (`ProfilePage`, `Person`, `WebAPI`) in `index.html`.

### 2.5 Recruiter Contact Form Automation
- **Workflow:** `n8n/contact-form-workflow.json` (`POST /webhook/contact-submit`) + `n8n/save_contact.js`.
- Validates incoming recruiter submissions, assigns a unique `sub_...` reference ID, persists to SQLite (`~/resume-ai/contacts.sqlite`) and `~/resume-ai/contacts.jsonl`, and emails a formatted HTML alert to `ghorvath@gmail.com`.

---

## 3. Operations, Deployment & Sync Commands

- **Local Development Server:** `python3 server.py` (serves site on `:3000`, mounts `/mcp`, proxies `/api/chat` and `/api/contact` to Mac mini M6 n8n).
- **Deploy Backend & Hermes Q&A Loop to Mac mini M6:**
  ```bash
  ./n8n/transfer-to-mac.sh
  ```
  *(Automatically backs up `~/.n8n-files/geza-cv-context.md` before syncing, deploys workflows/scripts/Hermes skill, updates `~/.hermes/AGENTS.md` idempotently, and restarts `n8n-server`.)*
- **Pull WhatsApp-Added CV Context Back into Git:**
  ```bash
  scp macmini:~/.n8n-files/geza-cv-context*.md n8n/
  ```
- **Deploy Public Static Website:** `./deploy.sh`
- **Run Automated Tests:** `python3 -m unittest discover -s tests -v` (`tests/test_mcp_server.py`, `tests/test_unanswered_qa.py`).
