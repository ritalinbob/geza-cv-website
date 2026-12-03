/**
 * Interactive Live MCP Server Playground & External AI Connector Widget
 * Sends real Model Context Protocol (JSON-RPC 2.0 / Streamable HTTP) requests
 * to /mcp on this domain and displays both the verified answer and raw protocol trace.
 *
 * Full multilingual support: EN, DE, HU.
 */

(function () {
  'use strict';

  var PUBLIC_MCP_URL = 'https://gezahorvath.dev/mcp';
  var LOCAL_MCP_PATH = '/mcp';

  var state = {
    lang: 'en',
    mode: 'playground',
    clientTab: 'claude',
    activeTool: 'check_availability',
    viewMode: 'formatted',
    sessionId: null,
    reqCounter: 1,
    lastRequest: null,
    lastResponse: null,
    lastText: '',
    lastLatencyMs: null,
    lastHttpStatus: null,
    lastIsError: false,
    experienceTopic: '',
    askQuestion: '',
    connected: false,
    toolCount: 6,
    resourceCount: 3,
    mounted: false
  };

  try {
    var stored = localStorage.getItem('preferred_language');
    if (stored && ['en', 'de', 'hu'].indexOf(stored) !== -1) {
      state.lang = stored;
    }
  } catch (e) {}

  var COPY = {
    en: {
      liveChecking: 'Connecting to /mcp…',
      liveConnected: 'MCP Live · Streamable HTTP · {tools} tools · {ms}ms',
      liveOffline: 'MCP Demo Offline (start server.py)',
      title: 'Live Remote MCP Server',
      subtitle: 'Connect Claude, ChatGPT, Gemini CLI, or Cursor to /mcp for verified profile data — or run a live JSON-RPC call below.',
      endpointTag: 'MCP Endpoint',
      copyEndpoint: 'Copy URL',
      tabPlayground: 'Live MCP Playground',
      tabConnect: 'Connect Claude / ChatGPT / Gemini',
      toolsLabel: 'Select an MCP tool to execute live against /mcp:',
      runTool: 'Run MCP Tool',
      running: 'Calling /mcp…',
      viewFormatted: 'Answer',
      viewRaw: 'Raw JSON-RPC',
      copySnippet: 'Copy',
      askPlaceholder: 'Ask any recruiter question about Geza…',
      askDefault: 'What is Geza most proud of?',
      topicLabel: 'Filter topic:',
      discoveryNote: '<strong>AI Search & Agent Discovery:</strong> Alongside MCP (opt-in connector), this site publishes <code>/llms.txt</code>, <code>/llms-full.txt</code>, <code>/.well-known/agent.json</code>, and Schema.org JSON-LD so Google, ChatGPT Search, Claude, and Perplexity can crawl and recommend my profile accurately.',
      tools: {
        check_availability: { desc: 'Employment status, Vienna work auth & work modes' },
        get_profile: { desc: 'Executive summary & direct contact links' },
        get_experience: { desc: 'Structured roles at Ontinue, Open Systems & Tricentis' },
        get_skills: { desc: 'ServiceNow modules, AI/MCP stack & certifications' },
        ask_about_geza: { desc: 'Grounded Q&A from verified knowledge base' },
        send_inquiry: { desc: 'Dry-run preview of recruiter inquiry delivery' }
      },
      clients: {
        claude: 'Add as a Remote Connector in Claude.ai / Claude Desktop, or run one command in Claude Code:',
        chatgpt: 'In ChatGPT (Settings → Apps & Connectors → Developer Mode → Create Connector), paste the MCP Server URL below (Authentication: None):',
        gemini: 'Add to your Gemini CLI (~/.gemini/settings.json) or Antigravity MCP configuration:',
        cursor: 'Add to .cursor/mcp.json (Cursor) or .vscode/mcp.json (VS Code Copilot):',
        curl: 'Test the live Streamable HTTP JSON-RPC 2.0 endpoint directly from any terminal:'
      }
    },
    de: {
      liveChecking: 'Verbinde mit /mcp…',
      liveConnected: 'MCP Live · Streamable HTTP · {tools} Tools · {ms}ms',
      liveOffline: 'MCP-Demo Offline (server.py starten)',
      title: 'Live Remote MCP-Server',
      subtitle: 'Verbinden Sie Claude, ChatGPT, Gemini CLI oder Cursor mit /mcp – oder testen Sie einen Live-JSON-RPC-Aufruf unten.',
      endpointTag: 'MCP-Endpunkt',
      copyEndpoint: 'URL kopieren',
      tabPlayground: 'Live MCP-Playground',
      tabConnect: 'Claude / ChatGPT / Gemini verbinden',
      toolsLabel: 'Wählen Sie ein MCP-Tool für einen Live-Aufruf an /mcp:',
      runTool: 'MCP-Tool ausführen',
      running: 'Rufe /mcp auf…',
      viewFormatted: 'Antwort',
      viewRaw: 'Raw JSON-RPC',
      copySnippet: 'Kopieren',
      askPlaceholder: 'Stellen Sie eine Recruiter-Frage zu Geza…',
      askDefault: 'Worauf ist Geza am meisten stolz?',
      topicLabel: 'Thema filtern:',
      discoveryNote: '<strong>KI-Suche & Agent-Discovery:</strong> Zusätzlich zum MCP-Server (Opt-in) stellt diese Seite <code>/llms.txt</code>, <code>/llms-full.txt</code>, <code>/.well-known/agent.json</code> und Schema.org JSON-LD bereit, damit Google, ChatGPT Search, Claude und Perplexity mein Profil korrekt indexieren.',
      tools: {
        check_availability: { desc: 'Verfügbarkeit, Arbeitserlaubnis Österreich & Arbeitsmodelle' },
        get_profile: { desc: 'Kurzprofil & direkte Kontaktdaten' },
        get_experience: { desc: 'Stationen bei Ontinue, Open Systems & Tricentis' },
        get_skills: { desc: 'ServiceNow-Module, KI/MCP-Stack & Zertifikate' },
        ask_about_geza: { desc: 'Verifizierte Antworten aus der Wissensbasis' },
        send_inquiry: { desc: 'Dry-Run-Vorschau für Recruiter-Anfragen' }
      },
      clients: {
        claude: 'Als Remote Connector in Claude.ai / Claude Desktop hinzufügen oder direkt per Claude Code CLI:',
        chatgpt: 'In ChatGPT (Einstellungen → Apps & Connectors → Developer Mode → Create Connector) folgende MCP-URL eintragen (Authentifizierung: Keine):',
        gemini: 'In der Gemini CLI (~/.gemini/settings.json) oder Antigravity MCP-Konfiguration eintragen:',
        cursor: 'In .cursor/mcp.json (Cursor) oder .vscode/mcp.json (VS Code Copilot) hinzufügen:',
        curl: 'Testen Sie den Streamable-HTTP-JSON-RPC-Endpunkt direkt im Terminal:'
      }
    },
    hu: {
      liveChecking: 'Kapcsolódás a /mcp végponthoz…',
      liveConnected: 'MCP Élő · Streamable HTTP · {tools} eszköz · {ms}ms',
      liveOffline: 'MCP Demó Offline (server.py indítása)',
      title: 'Élő Remote MCP Szerver',
      subtitle: 'Csatlakoztasd a Claude, ChatGPT, Gemini CLI vagy Cursor eszközöd a /mcp címhez — vagy futtass élő JSON-RPC hívást alább.',
      endpointTag: 'MCP Végpont',
      copyEndpoint: 'URL másolása',
      tabPlayground: 'Élő MCP Playground',
      tabConnect: 'Claude / ChatGPT / Gemini csatlakoztatása',
      toolsLabel: 'Válassz egy MCP eszközt élő /mcp végrehajtáshoz:',
      runTool: 'MCP eszköz futtatása',
      running: '/mcp hívása…',
      viewFormatted: 'Válasz',
      viewRaw: 'Nyers JSON-RPC',
      copySnippet: 'Másolás',
      askPlaceholder: 'Tegyél fel bármilyen kérdést Gézáról…',
      askDefault: 'Mire a legbüszkébb Géza?',
      topicLabel: 'Téma szűrése:',
      discoveryNote: '<strong>AI-keresés & Agent Discovery:</strong> Az MCP szerver mellett az oldal publikálja a <code>/llms.txt</code>, <code>/llms-full.txt</code>, <code>/.well-known/agent.json</code> fájlokat és Schema.org JSON-LD metaadatokat is, hogy a Google, ChatGPT Search, Claude és Perplexity pontosan megtalálja és ajánlhassa a profilomat.',
      tools: {
        check_availability: { desc: 'Elérhetőség, osztrák munkavállalás és munkarend' },
        get_profile: { desc: 'Szakmai összefoglaló és közvetlen elérhetőségek' },
        get_experience: { desc: 'Karrierállomások (Ontinue, Open Systems, Tricentis)' },
        get_skills: { desc: 'ServiceNow modulok, AI/MCP stack és tanúsítványok' },
        ask_about_geza: { desc: 'Hiteles válaszok az ellenőrzött tudásbázisból' },
        send_inquiry: { desc: 'Teszt (dry-run) előnézet megkeresés küldéséhez' }
      },
      clients: {
        claude: 'Add hozzá Remote Connectorként a Claude.ai / Claude Desktop felületen, vagy futtasd Claude Code-ban:',
        chatgpt: 'ChatGPT-ben (Settings → Apps & Connectors → Developer Mode → Create Connector) illeszd be az alábbi URL-t (Hitelesítés: None):',
        gemini: 'Add hozzá a Gemini CLI (~/.gemini/settings.json) vagy Antigravity MCP beállításaihoz:',
        cursor: 'Add hozzá a .cursor/mcp.json (Cursor) vagy .vscode/mcp.json (VS Code Copilot) fájlhoz:',
        curl: 'Próbáld ki az élő Streamable HTTP JSON-RPC 2.0 végpontot közvetlenül terminálból:'
      }
    }
  };

  function t() {
    return COPY[state.lang] || COPY.en;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getActiveMcpDisplayUrl() {
    if (window.location.hostname === 'gezahorvath.dev' || window.location.hostname === 'www.gezahorvath.dev') {
      return window.location.origin + '/mcp';
    }
    return PUBLIC_MCP_URL;
  }

  function getClientSnippet(clientKey) {
    var url = getActiveMcpDisplayUrl();
    if (clientKey === 'claude') {
      return (
        '# Claude Code CLI (one-liner):\n' +
        'claude mcp add --transport http geza-horvath-cv ' + url + '\n\n' +
        '# Or Claude.ai / Claude Desktop Custom Connector:\n' +
        '# Settings -> Connectors -> Add custom connector\n' +
        '# Remote MCP Server URL: ' + url
      );
    }
    if (clientKey === 'chatgpt') {
      return (
        'Connector Name: Geza Horvath CV\n' +
        'MCP Server URL: ' + url + '\n' +
        'Authentication: None (Public Read-Only + Inquiry Tool)\n\n' +
        'Example prompt in ChatGPT:\n' +
        '"Use Geza Horvath CV to check his availability and summarize his ServiceNow + MCP experience."'
      );
    }
    if (clientKey === 'gemini') {
      return JSON.stringify({
        mcpServers: {
          'geza-horvath-cv': {
            httpUrl: url,
            trust: true
          }
        }
      }, null, 2);
    }
    if (clientKey === 'cursor') {
      return JSON.stringify({
        mcpServers: {
          'geza-horvath-cv': {
            url: url
          }
        }
      }, null, 2);
    }
    return (
      'curl -s -X POST ' + url + ' \\\n' +
      '  -H "Content-Type: application/json" \\\n' +
      '  -H "Accept: application/json, text/event-stream" \\\n' +
      '  -d \'{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"check_availability","arguments":{}}}\' | python3 -m json.tool'
    );
  }

  function rpcCall(method, params) {
    var reqBody = {
      jsonrpc: '2.0',
      id: state.reqCounter++,
      method: method,
      params: params || {}
    };
    var headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    };
    if (state.sessionId) {
      headers['Mcp-Session-Id'] = state.sessionId;
    }

    var start = performance.now();
    return fetch(LOCAL_MCP_PATH, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(reqBody)
    }).then(function (res) {
      var sid = res.headers.get('Mcp-Session-Id');
      if (sid) state.sessionId = sid;
      var httpStatus = res.status;
      return res.json().then(function (json) {
        var elapsed = Math.max(1, Math.round(performance.now() - start));
        return {
          request: reqBody,
          response: json,
          httpStatus: httpStatus,
          latencyMs: elapsed
        };
      });
    });
  }

  function initializeMcp() {
    var start = performance.now();
    rpcCall('initialize', {
      protocolVersion: '2025-03-26',
      clientInfo: { name: 'gezahorvath-web-playground', version: '1.0.0' },
      capabilities: {}
    })
      .then(function () {
        return rpcCall('tools/list', {});
      })
      .then(function (res) {
        var elapsed = Math.max(1, Math.round(performance.now() - start));
        state.connected = true;
        if (res.response && res.response.result && Array.isArray(res.response.result.tools)) {
          state.toolCount = res.response.result.tools.length;
        }
        updateStatusBadge(elapsed);
        // Automatically execute the initial tool so the visitor immediately sees live verified output
        return runActiveTool();
      })
      .catch(function () {
        state.connected = false;
        updateStatusBadge(null);
      });
  }

  function updateStatusBadge(ms) {
    var pill = document.getElementById('mcp-live-pill');
    var label = document.getElementById('mcp-live-label');
    if (!pill || !label) return;
    var c = t();
    if (state.connected) {
      pill.classList.remove('is-offline');
      label.textContent = c.liveConnected
        .replace('{tools}', String(state.toolCount))
        .replace('{ms}', String(ms || state.lastLatencyMs || 5));
    } else {
      pill.classList.add('is-offline');
      label.textContent = c.liveOffline;
    }
    try {
      window.dispatchEvent(new CustomEvent('mcp:status', {
        detail: {
          connected: state.connected,
          toolCount: state.toolCount,
          latencyMs: ms || state.lastLatencyMs || null
        }
      }));
    } catch (e) {}
  }

  function buildToolArguments(toolName) {
    if (toolName === 'get_profile') {
      return { language: state.lang };
    }
    if (toolName === 'get_experience') {
      return state.experienceTopic ? { topic: state.experienceTopic } : {};
    }
    if (toolName === 'get_skills') {
      return { category: 'all' };
    }
    if (toolName === 'ask_about_geza') {
      var q = (state.askQuestion || '').trim() || t().askDefault;
      return { question: q, language: state.lang };
    }
    if (toolName === 'send_inquiry') {
      return {
        name: 'External AI Agent (Demo)',
        email: 'recruiter@example.com',
        company: 'Enterprise Hiring Team',
        role_type: 'Full-time ServiceNow Architecture',
        message: 'Checking interest for a Lead ServiceNow Architect role in Vienna (Hybrid).',
        dry_run: true
      };
    }
    return {};
  }

  function runActiveTool() {
    var runBtn = document.getElementById('mcp-run-btn');
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = t().running;
    }

    var args = buildToolArguments(state.activeTool);
    return rpcCall('tools/call', {
      name: state.activeTool,
      arguments: args
    })
      .then(function (res) {
        state.connected = true;
        state.lastRequest = res.request;
        state.lastResponse = res.response;
        state.lastLatencyMs = res.latencyMs;
        state.lastHttpStatus = res.httpStatus;

        var result = res.response && res.response.result ? res.response.result : null;
        if (result && Array.isArray(result.content) && result.content[0]) {
          state.lastText = result.content[0].text || '';
          state.lastIsError = Boolean(result.isError);
        } else if (res.response && res.response.error) {
          state.lastText = 'JSON-RPC Error: ' + res.response.error.message;
          state.lastIsError = true;
        } else {
          state.lastText = JSON.stringify(res.response, null, 2);
          state.lastIsError = false;
        }

        updateStatusBadge(res.latencyMs);
        renderOutput();
      })
      .catch(function (err) {
        state.lastIsError = true;
        state.lastHttpStatus = 'ERR';
        state.lastText = 'Could not reach /mcp (' + err.message + '). Make sure server.py is running.';
        renderOutput();
      })
      .finally(function () {
        if (runBtn) {
          runBtn.disabled = false;
          runBtn.textContent = t().runTool;
        }
      });
  }

  function renderOutput() {
    var metaEl = document.getElementById('mcp-output-meta');
    var formattedEl = document.getElementById('mcp-output-formatted');
    var rawEl = document.getElementById('mcp-output-raw');
    if (!metaEl || !formattedEl || !rawEl) return;

    var statusClass = state.lastIsError ? 'mcp-http-badge err' : 'mcp-http-badge';
    var sidShort = state.sessionId ? ' · session: ' + state.sessionId : '';
    metaEl.innerHTML =
      '<span class="' + statusClass + '">HTTP ' + escapeHtml(state.lastHttpStatus || 200) + '</span>' +
      '<span>tools/call → <strong>' + escapeHtml(state.activeTool) + '</strong></span>' +
      (state.lastLatencyMs !== null ? '<span>' + state.lastLatencyMs + 'ms' + escapeHtml(sidShort) + '</span>' : '');

    formattedEl.textContent = state.lastText;

    rawEl.innerHTML =
      '<div class="mcp-raw-label">→ JSON-RPC 2.0 Request (POST /mcp)</div>' +
      '<pre>' + escapeHtml(JSON.stringify(state.lastRequest, null, 2)) + '</pre>' +
      '<div class="mcp-raw-label">← JSON-RPC 2.0 Response</div>' +
      '<pre>' + escapeHtml(JSON.stringify(state.lastResponse, null, 2)) + '</pre>';

    if (state.viewMode === 'raw') {
      formattedEl.classList.add('hidden');
      rawEl.classList.add('visible');
    } else {
      formattedEl.classList.remove('hidden');
      rawEl.classList.remove('visible');
    }
  }

  function renderArgsBar() {
    var bar = document.getElementById('mcp-args-bar');
    if (!bar) return;
    var c = t();

    if (state.activeTool === 'get_experience') {
      var topics = [
        { label: 'All Roles', val: '' },
        { label: 'MCP', val: 'MCP' },
        { label: 'CMDB', val: 'CMDB' },
        { label: 'Integrations', val: 'integrations' },
        { label: 'Migration', val: 'migration' }
      ];
      bar.style.display = 'flex';
      bar.innerHTML =
        '<span style="font-size:12px;font-weight:700;color:var(--c-text-muted);">' + escapeHtml(c.topicLabel) + '</span>' +
        topics.map(function (tp) {
          var cls = state.experienceTopic === tp.val ? 'mcp-chip active' : 'mcp-chip';
          return '<button type="button" class="' + cls + '" data-topic="' + escapeHtml(tp.val) + '">' + escapeHtml(tp.label) + '</button>';
        }).join('') +
        '<button type="button" id="mcp-run-btn" class="mcp-run-btn" style="margin-left:auto;">' + escapeHtml(c.runTool) + '</button>';

      bar.querySelectorAll('.mcp-chip').forEach(function (chip) {
        chip.addEventListener('click', function () {
          state.experienceTopic = chip.getAttribute('data-topic') || '';
          renderArgsBar();
          runActiveTool();
        });
      });
    } else if (state.activeTool === 'ask_about_geza') {
      bar.style.display = 'flex';
      bar.innerHTML =
        '<input type="text" id="mcp-ask-input" class="mcp-args-input" placeholder="' + escapeHtml(c.askPlaceholder) + '" value="' + escapeHtml(state.askQuestion || c.askDefault) + '">' +
        '<button type="button" id="mcp-run-btn" class="mcp-run-btn">' + escapeHtml(c.runTool) + '</button>';

      var inp = document.getElementById('mcp-ask-input');
      if (inp) {
        inp.addEventListener('input', function () {
          state.askQuestion = inp.value;
        });
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            runActiveTool();
          }
        });
      }
    } else {
      bar.style.display = 'none';
      bar.innerHTML = '';
    }

    var runBtn = document.getElementById('mcp-run-btn');
    if (runBtn) {
      runBtn.addEventListener('click', runActiveTool);
    }
  }

  function renderClientPanel() {
    var instrEl = document.getElementById('mcp-client-instructions');
    var codeEl = document.getElementById('mcp-client-code');
    if (!instrEl || !codeEl) return;

    instrEl.textContent = t().clients[state.clientTab] || '';
    codeEl.textContent = getClientSnippet(state.clientTab);

    document.querySelectorAll('.mcp-client-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-client') === state.clientTab);
    });
  }

  function copyWithToast(text, label) {
    if (typeof window.copyText === 'function') {
      window.copyText(text, label);
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
  }

  function renderWidget() {
    var container = document.getElementById('mcp-demo-container');
    if (!container) return;

    var c = t();
    var displayUrl = getActiveMcpDisplayUrl();
    var toolOrder = [
      'check_availability',
      'get_profile',
      'get_experience',
      'get_skills',
      'ask_about_geza',
      'send_inquiry'
    ];

    container.innerHTML =
      '<div class="mcp-demo-card">' +
        '<div class="mcp-header">' +
          '<div class="mcp-status-row">' +
            '<span class="mcp-live-pill" id="mcp-live-pill">' +
              '<span class="mcp-live-dot" aria-hidden="true"></span>' +
              '<span id="mcp-live-label">' + escapeHtml(c.liveChecking) + '</span>' +
            '</span>' +
            '<div class="mcp-meta-badges">' +
              '<a class="mcp-discovery-link" href="/llms.txt" target="_blank" rel="noreferrer">/llms.txt</a>' +
              '<a class="mcp-discovery-link" href="/llms-full.txt" target="_blank" rel="noreferrer">/llms-full.txt</a>' +
              '<a class="mcp-discovery-link" href="/.well-known/agent.json" target="_blank" rel="noreferrer">agent.json</a>' +
              '<a class="mcp-discovery-link" href="/mcp" target="_blank" rel="noreferrer">GET /mcp</a>' +
            '</div>' +
          '</div>' +
          '<h3 class="mcp-title">' + escapeHtml(c.title) + '</h3>' +
          '<p class="mcp-subtitle">' + escapeHtml(c.subtitle) + '</p>' +
        '</div>' +

        '<div class="mcp-endpoint-bar">' +
          '<div class="mcp-endpoint-left">' +
            '<span class="mcp-endpoint-tag">' + escapeHtml(c.endpointTag) + '</span>' +
            '<code class="mcp-endpoint-url">' + escapeHtml(displayUrl) + '</code>' +
          '</div>' +
          '<button type="button" class="mcp-copy-btn" id="mcp-copy-url-btn">' +
            '<span>' + escapeHtml(c.copyEndpoint) + '</span>' +
          '</button>' +
        '</div>' +

        '<div class="mcp-mode-tabs" role="tablist">' +
          '<button type="button" role="tab" class="mcp-mode-tab ' + (state.mode === 'playground' ? 'active' : '') + '" data-mode="playground">' + escapeHtml(c.tabPlayground) + '</button>' +
          '<button type="button" role="tab" class="mcp-mode-tab ' + (state.mode === 'connect' ? 'active' : '') + '" data-mode="connect">' + escapeHtml(c.tabConnect) + '</button>' +
        '</div>' +

        '<div class="mcp-panel ' + (state.mode === 'playground' ? 'active' : '') + '" id="mcp-panel-playground">' +
          '<div class="mcp-tools-label">' + escapeHtml(c.toolsLabel) + '</div>' +
          '<div class="mcp-tool-grid">' +
            toolOrder.map(function (name) {
              var activeCls = state.activeTool === name ? 'mcp-tool-btn active' : 'mcp-tool-btn';
              return (
                '<button type="button" class="' + activeCls + '" data-tool="' + name + '">' +
                  '<span class="mcp-tool-name">' + name + '()</span>' +
                  '<span class="mcp-tool-desc">' + escapeHtml(c.tools[name].desc) + '</span>' +
                '</button>'
              );
            }).join('') +
          '</div>' +
          '<div class="mcp-args-bar" id="mcp-args-bar" style="display:none;"></div>' +
          '<div class="mcp-output-shell">' +
            '<div class="mcp-output-header">' +
              '<div class="mcp-output-meta" id="mcp-output-meta">Waiting for response…</div>' +
              '<div class="mcp-view-toggle">' +
                '<button type="button" class="mcp-view-btn ' + (state.viewMode === 'formatted' ? 'active' : '') + '" data-view="formatted">' + escapeHtml(c.viewFormatted) + '</button>' +
                '<button type="button" class="mcp-view-btn ' + (state.viewMode === 'raw' ? 'active' : '') + '" data-view="raw">' + escapeHtml(c.viewRaw) + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="mcp-output-formatted" id="mcp-output-formatted"></div>' +
            '<div class="mcp-output-raw" id="mcp-output-raw"></div>' +
          '</div>' +
        '</div>' +

        '<div class="mcp-panel ' + (state.mode === 'connect' ? 'active' : '') + '" id="mcp-panel-connect">' +
          '<div class="mcp-client-tabs">' +
            '<button type="button" class="mcp-client-tab" data-client="claude">Claude</button>' +
            '<button type="button" class="mcp-client-tab" data-client="chatgpt">ChatGPT</button>' +
            '<button type="button" class="mcp-client-tab" data-client="gemini">Gemini / AGY</button>' +
            '<button type="button" class="mcp-client-tab" data-client="cursor">Cursor / VS Code</button>' +
            '<button type="button" class="mcp-client-tab" data-client="curl">cURL</button>' +
          '</div>' +
          '<p class="mcp-client-instructions" id="mcp-client-instructions"></p>' +
          '<div class="mcp-code-wrap">' +
            '<button type="button" class="mcp-code-copy-btn" id="mcp-copy-code-btn">' + escapeHtml(c.copySnippet) + '</button>' +
            '<pre id="mcp-client-code"></pre>' +
          '</div>' +
        '</div>' +

        '<div class="mcp-discovery-note">' + c.discoveryNote + '</div>' +
      '</div>';

    // Bind events
    var copyUrlBtn = document.getElementById('mcp-copy-url-btn');
    if (copyUrlBtn) {
      copyUrlBtn.addEventListener('click', function () {
        copyWithToast(displayUrl, 'MCP Endpoint URL');
      });
    }

    var copyCodeBtn = document.getElementById('mcp-copy-code-btn');
    if (copyCodeBtn) {
      copyCodeBtn.addEventListener('click', function () {
        copyWithToast(getClientSnippet(state.clientTab), 'MCP Config');
      });
    }

    container.querySelectorAll('.mcp-mode-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.mode = tab.getAttribute('data-mode');
        container.querySelectorAll('.mcp-mode-tab').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-mode') === state.mode);
        });
        document.getElementById('mcp-panel-playground').classList.toggle('active', state.mode === 'playground');
        document.getElementById('mcp-panel-connect').classList.toggle('active', state.mode === 'connect');
      });
    });

    container.querySelectorAll('.mcp-tool-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeTool = btn.getAttribute('data-tool');
        container.querySelectorAll('.mcp-tool-btn').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-tool') === state.activeTool);
        });
        renderArgsBar();
        runActiveTool();
      });
    });

    container.querySelectorAll('.mcp-view-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.viewMode = btn.getAttribute('data-view');
        container.querySelectorAll('.mcp-view-btn').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-view') === state.viewMode);
        });
        renderOutput();
      });
    });

    container.querySelectorAll('.mcp-client-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.clientTab = btn.getAttribute('data-client');
        renderClientPanel();
      });
    });

    renderArgsBar();
    renderClientPanel();
    if (state.lastResponse) {
      updateStatusBadge(state.lastLatencyMs);
      renderOutput();
    }
  }

  window.McpDemo = {
    init: function () {
      if (state.mounted) return;
      state.mounted = true;
      renderWidget();
      initializeMcp();
    },
    selectAndRunTool: function (toolName) {
      if (!state.mounted) {
        this.init();
      }
      state.mode = 'playground';
      if (toolName) {
        state.activeTool = toolName;
      }
      renderWidget();
      runActiveTool();
    },
    setLanguage: function (lang) {
      if (['en', 'de', 'hu'].indexOf(lang) === -1) return;
      state.lang = lang;
      if (state.mounted) {
        renderWidget();
        if (state.connected && (state.activeTool === 'get_profile' || state.activeTool === 'ask_about_geza')) {
          runActiveTool();
        }
      }
    }
  };
})();
