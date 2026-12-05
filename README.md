# Geza CV Website

Personal portfolio and interactive resume website for **Géza Horváth**, Lead ServiceNow Architect & Technical Lead.

Features three curated responsive design variants and a live, grounded **AI Career Assistant** backed by an n8n workflow and local LLM inference.

---

## 🎨 Portfolio Versions

1. **Original (Cream):** `/index.html` — Clean, warm off-white (`#FCFBF4`) canvas inspired by Brittany Chiang with slate & amber typography.
2. **Editorial:** `/v3-mavrk/` — Bold editorial poster layout inspired by Kyle Shanks (mavrK) with newsprint beige, serif headlines, and high-contrast accents.
3. **21st.dev:** `/v5-sidebar/` — Modern sticky profile sidebar layout inspired by shadcn / 21st.dev with dynamic dark/light mode toggle.

---

## 🤖 AI Career Assistant & Live Remote MCP Server

### 1. Live Remote MCP Server (`/mcp`)
The portfolio itself acts as a zero-dependency **Model Context Protocol (MCP)** Streamable HTTP server (`mcp_server.py`, mounted in `server.py` at `/mcp`) backed by [`shared/knowledge-base.json`](shared/knowledge-base.json):
- **Tools:** `get_profile`, `get_experience`, `get_skills`, `check_availability`, `ask_about_geza`, `send_inquiry` (rate-limited, with `dry_run` preview)
- **Resources:** `geza://profile`, `geza://resume`, `geza://faq`
- **Prompts:** `evaluate_candidate_fit`, `draft_recruiter_outreach`
- **Interactive Demo:** Embedded live MCP Playground & external client connector (Claude, ChatGPT, Gemini CLI, Cursor, cURL) via [`shared/mcp-demo.js`](shared/mcp-demo.js).

### 2. AI Search & Agent Discovery (GEO/AEO)
- [`llms.txt`](llms.txt) & [`llms-full.txt`](llms-full.txt) — Clean LLM-optimized resume summaries
- [`.well-known/agent.json`](.well-known/agent.json) & [`.well-known/mcp.json`](.well-known/mcp.json) — A2A Agent Card & MCP manifest
- [`robots.txt`](robots.txt), [`sitemap.xml`](sitemap.xml), and Schema.org JSON-LD (`ProfilePage`, `Person`, `WebAPI`) in [`index.html`](index.html)

### 3. Embedded AI Career Assistant & Unanswered-Question Feedback Loop
Directly embedded in the left sidebar below the navigation:
- **Prominent Search-Like Input:** Enlarged gradient-bordered input with soft drop shadow.
- **Animated 3D Thinking Orb:** Multi-layered luminous fluid orb simulating real-time processing.
- **Grounded Responses:** Answers strictly from Géza's verified multilingual CV context dossier (`~/.n8n-files/geza-cv-context.md`, with offline fallback in [`shared/knowledge-base.json`](shared/knowledge-base.json)).
- **Orchestration & Backend:** Connected via n8n webhook ([`n8n/resume-chat-workflow.json`](n8n/resume-chat-workflow.json)) to local Ollama inference (`qwen3.5:9b`, `think: false`) on **Mac mini M6**.
- **Unanswered-Question Hermes WhatsApp Loop:** Unanswered visitor questions are analyzed locally on Mac mini M6 (`n8n/process_unanswered_question.py`) and sent to WhatsApp via Hermes (`Q-001`, …); replying on WhatsApp triggers `n8n/apply_cv_answer.py` to grammar-correct and insert the answer in EN, DE, and HU into the live CV context file.

> See [`docs/WEBSITE-FEATURES-INTERNAL.md`](docs/WEBSITE-FEATURES-INTERNAL.md) for the complete internal feature and infrastructure reference (owner & AI model reference only).

---

## 🚀 Running Locally

```bash
# Start the local development server with /api/chat reverse proxy
python3 server.py
```
Open [http://localhost:3000/](http://localhost:3000/) in your browser.

---

## 📁 Repository Structure

```
├── index.html              # Original Cream portfolio
├── styles.css              # Styles for Original Cream
├── script.js               # Interactive interactions & clipboard helpers
├── server.py               # Dev server with /api/chat reverse proxy
├── v3-mavrk/               # Editorial poster style portfolio
├── v5-sidebar/             # 21st.dev shadcn sidebar portfolio
├── shared/
│   ├── chat-widget.js      # Inline AI Assistant & thinking orb logic
│   ├── chat-widget.css     # Theme-adaptive styles for AI Assistant
│   └── knowledge-base.json # Single source of truth for resume & FAQ data
├── n8n/
│   ├── resume-chat-workflow.json # Exported n8n workflow definition
│   ├── setup-mac-mini.sh   # Mac mini M6 setup script
│   ├── transfer-to-mac.sh  # SCP deployment script
│   └── README.md           # Mac mini M6 deployment documentation
└── docs/
    └── AI-CHAT-ARCHITECTURE.md # Full architecture specification
```
