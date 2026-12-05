#!/usr/bin/env bash
# ==============================================================================
# Deploy AI Resume Chat, Unanswered-Question Hermes/WhatsApp Loop & Contact
# Automation to Mac mini M6
# Target: macmini (or gezahorvath@Gezas-Mac-mini.local) -> ~/resume-ai/
# ==============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Use SSH alias 'macmini' (Tailscale-routed) by default, or override with MAC_TARGET
MAC_TARGET="${MAC_TARGET:-macmini}"
DEST_DIR="~/resume-ai"

echo "--------------------------------------------------------"
echo "📡 Deploying AI Chat, Hermes Q&A Loop & Contact Automation to ${MAC_TARGET}..."
echo "--------------------------------------------------------"

# 1. Create remote directories
ssh "${MAC_TARGET}" "mkdir -p ${DEST_DIR} ${DEST_DIR}/context_backups ~/.n8n-files ~/.hermes/skills/cv-chatbot-qa"

# 2. Back up live CV context file on Mac mini before syncing (preserves WhatsApp-added entries)
ssh "${MAC_TARGET}" 'bash -s' << 'EOF'
  set -e
  if [ -f ~/.n8n-files/geza-cv-context.md ]; then
    STAMP=$(date +%Y%m%d-%H%M%S)
    cp ~/.n8n-files/geza-cv-context.md ~/resume-ai/context_backups/geza-cv-context.md.pre-deploy.${STAMP}.bak
  fi
EOF

# 3. Transfer workflows, scripts, context files, Hermes skill, and knowledge base
scp "${SCRIPT_DIR}/resume-chat-workflow.json" \
    "${SCRIPT_DIR}/contact-form-workflow.json" \
    "${SCRIPT_DIR}/save_contact.js" \
    "${SCRIPT_DIR}/process_unanswered_question.py" \
    "${SCRIPT_DIR}/apply_cv_answer.py" \
    "${SCRIPT_DIR}/geza-cv-context.md" \
    "${SCRIPT_DIR}/geza-cv-context.de.md" \
    "${SCRIPT_DIR}/geza-cv-context.hu.md" \
    "${SCRIPT_DIR}/setup-mac-mini.sh" \
    "${SCRIPT_DIR}/README.md" \
    "${REPO_ROOT}/shared/knowledge-base.json" \
    "${MAC_TARGET}:${DEST_DIR}/"

scp "${SCRIPT_DIR}/hermes/cv-chatbot-qa/SKILL.md" \
    "${MAC_TARGET}:~/.hermes/skills/cv-chatbot-qa/SKILL.md"

scp "${SCRIPT_DIR}/hermes/AGENTS-cv-chatbot-qa.md" \
    "${MAC_TARGET}:${DEST_DIR}/AGENTS-cv-chatbot-qa.md"

# 4. Configure permissions, sandbox files, Hermes AGENTS.md rule, and n8n workflows
ssh "${MAC_TARGET}" 'bash -s' << 'EOF'
  set -e
  cp ~/resume-ai/geza-cv-context*.md ~/.n8n-files/
  chmod +x ~/resume-ai/setup-mac-mini.sh \
           ~/resume-ai/save_contact.js \
           ~/resume-ai/process_unanswered_question.py \
           ~/resume-ai/apply_cv_answer.py

  # Idempotently append CV Chatbot WhatsApp reply handler to ~/.hermes/AGENTS.md
  if [ -f ~/.hermes/AGENTS.md ]; then
    if ! grep -q "Handling Unanswered CV Chatbot Questions on WhatsApp" ~/.hermes/AGENTS.md; then
      printf "\n" >> ~/.hermes/AGENTS.md
      cat ~/resume-ai/AGENTS-cv-chatbot-qa.md >> ~/.hermes/AGENTS.md
      echo "✅ Added CV Chatbot WhatsApp handler to ~/.hermes/AGENTS.md"
    else
      echo "ℹ️ ~/.hermes/AGENTS.md already contains CV Chatbot WhatsApp handler"
    fi
  fi

  # Ensure contacts SQLite schema exists
  sqlite3 ~/resume-ai/contacts.sqlite 'CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_id TEXT UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    company TEXT,
    role_or_interest TEXT,
    phone TEXT,
    message TEXT NOT NULL,
    source TEXT,
    ip_address TEXT,
    user_agent TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );'

  # Import/update n8n workflows (supports both Apple Silicon /opt/homebrew/bin and /usr/local/bin)
  export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH
  N8N_BIN="$(command -v n8n)"
  if [ -z "$N8N_BIN" ]; then
    echo "❌ n8n binary not found in PATH ($PATH)" >&2
    exit 1
  fi

  "$N8N_BIN" import:workflow --input=/Users/gezahorvath/resume-ai/contact-form-workflow.json
  "$N8N_BIN" import:workflow --input=/Users/gezahorvath/resume-ai/resume-chat-workflow.json

  # Ensure Contact Form workflow is active (deactivate older duplicates)
  CONTACT_WF_ID=$(sqlite3 ~/.n8n/database.sqlite "SELECT id FROM workflow_entity WHERE name LIKE '%Contact%Form%' ORDER BY updatedAt DESC LIMIT 1;")
  if [ -n "$CONTACT_WF_ID" ]; then
    echo "Publishing Contact Form Workflow ID: $CONTACT_WF_ID"
    sqlite3 ~/.n8n/database.sqlite "UPDATE workflow_entity SET active = 0 WHERE name LIKE '%Contact%Form%' AND id != '$CONTACT_WF_ID';"
    sqlite3 ~/.n8n/database.sqlite "UPDATE workflow_entity SET active = 1 WHERE id = '$CONTACT_WF_ID';"
    "$N8N_BIN" publish:workflow --id="$CONTACT_WF_ID"
    sqlite3 ~/.n8n/database.sqlite "DELETE FROM webhook_entity WHERE webhookPath = 'contact-submit';"
    sqlite3 ~/.n8n/database.sqlite "INSERT OR REPLACE INTO webhook_entity (workflowId, webhookPath, method, node, webhookId, pathLength) VALUES ('$CONTACT_WF_ID', 'contact-submit', 'POST', 'Webhook Trigger', '', 1);"
  fi

  # Ensure AI Resume Chat workflow is active (deactivate older duplicates)
  CHAT_WF_ID=$(sqlite3 ~/.n8n/database.sqlite "SELECT id FROM workflow_entity WHERE name LIKE '%Resume%Chat%' ORDER BY updatedAt DESC LIMIT 1;")
  if [ -n "$CHAT_WF_ID" ]; then
    echo "Publishing AI Resume Chat Workflow ID: $CHAT_WF_ID"
    sqlite3 ~/.n8n/database.sqlite "UPDATE workflow_entity SET active = 0 WHERE name LIKE '%Resume%Chat%' AND id != '$CHAT_WF_ID';"
    sqlite3 ~/.n8n/database.sqlite "UPDATE workflow_entity SET active = 1 WHERE id = '$CHAT_WF_ID';"
    "$N8N_BIN" publish:workflow --id="$CHAT_WF_ID"
    sqlite3 ~/.n8n/database.sqlite "DELETE FROM webhook_entity WHERE webhookPath = 'resume-chat';"
    sqlite3 ~/.n8n/database.sqlite "INSERT OR REPLACE INTO webhook_entity (workflowId, webhookPath, method, node, webhookId, pathLength) VALUES ('$CHAT_WF_ID', 'resume-chat', 'POST', 'Webhook Trigger', '', 1);"
  fi

  # Restart n8n via PM2
  export PATH=/usr/local/bin:/opt/homebrew/bin:$PATH
  pm2 restart n8n-server --update-env
  pm2 save

  # Wait for n8n webhook registration and pre-warm local qwen3.5:9b KV cache
  echo "🔥 Waiting for n8n webhook registration and pre-warming local qwen3.5:9b..."
  for i in {1..20}; do
    if curl -sf -X POST http://localhost:5678/webhook/resume-chat -H "Content-Type: application/json" -d '{"question":"How many years of ServiceNow experience does Geza have?","language":"en","sessionId":"warmup_en"}' > /dev/null 2>&1; then
      break
    fi
    sleep 2
  done
EOF

echo "--------------------------------------------------------"
echo "✅ All workflows, Hermes skill & scripts deployed & live on ${MAC_TARGET}!"
echo "Endpoints:"
echo " - AI Assistant:   http://Gezas-Mac-mini.local:5678/webhook/resume-chat"
echo " - Recruiter Form: http://Gezas-Mac-mini.local:5678/webhook/contact-submit"
echo "Unanswered Queue:  ~/resume-ai/unanswered_questions.json"
echo "Hermes Skill:      ~/.hermes/skills/cv-chatbot-qa/SKILL.md"
echo "--------------------------------------------------------"
