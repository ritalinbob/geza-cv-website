/**
 * Main Controller for Overview Mode (index.html)
 * - Data-driven rendering from window.LANDING_CONTENT
 * - Light-first / Soft Slate-Gray Dark theme toggle with persistence
 * - Full EN / DE / HU language switcher synced with CV Mode & MCP Demo
 * - Interactive career time-range filter, expandable Off-Duty specs
 * - Grounded AI Assistant (/api/chat + verified knowledge-base.json fallback)
 * - Contact form submission (/api/contact + mailto fallback)
 * - Scroll spy, mobile drawer, clipboard copy & toast notifications
 */

(function () {
  'use strict';

  var state = {
    lang: 'en',
    theme: 'dark',
    range: 'all',
    openSpecs: {},
    aiHistory: [],
    aiBusy: false,
    kb: null,
    sessionId: 'ov_' + Math.random().toString(36).slice(2, 10)
  };

  function loadPreferences() {
    try {
      var savedLang = localStorage.getItem('preferred_language');
      if (savedLang && ['en', 'de', 'hu'].indexOf(savedLang) !== -1) {
        state.lang = savedLang;
      }
      var savedTheme = localStorage.getItem('preferred_theme_v2');
      if (savedTheme === 'light' || savedTheme === 'dark') {
        state.theme = savedTheme;
      }
    } catch (e) {}
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ui() {
    var c = window.LANDING_CONTENT;
    return (c && c.ui && c.ui[state.lang]) || c.ui.en;
  }

  function loc(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[state.lang] || obj.en || '';
  }

  /* =========================================================================
     TOAST & CLIPBOARD
     ========================================================================= */
  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('visible');
    }, 2400);
  }
  window.showToast = showToast;

  window.copyText = function (text, label) {
    var tpl = ui().toastCopied || 'Copied {label} to clipboard';
    var msg = tpl.replace('{label}', label || 'text');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(msg);
      }).catch(function () {
        showToast((label ? label + ': ' : '') + text);
      });
    } else {
      showToast((label ? label + ': ' : '') + text);
    }
  };

  /* =========================================================================
     THEME MANAGEMENT (LIGHT-FIRST + SOFT SLATE-GRAY DARK)
     ========================================================================= */
  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    try {
      localStorage.setItem('preferred_theme_v2', state.theme);
    } catch (e) {}

    var btn = document.getElementById('theme-toggle-btn');
    if (btn) {
      var label = state.theme === 'dark' ? ui().themeToLight : ui().themeToDark;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
  }

  function toggleTheme() {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  }

  /* =========================================================================
     RENDER SECTIONS FROM LANDING_CONTENT
     ========================================================================= */
  function applyStaticUiCopy() {
    var strings = ui();
    document.documentElement.lang = state.lang;
    document.title = strings.pageTitle;
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', strings.metaDesc);

    document.querySelectorAll('[data-ui]').forEach(function (el) {
      var key = el.getAttribute('data-ui');
      if (strings[key] !== undefined) {
        el.textContent = strings[key];
      }
    });

    // Update form placeholders & search placeholder
    var mapPh = {
      'global-search-input': 'searchPlaceholder',
      'ai-question-input': 'aiPlaceholder',
      'contact-name': 'phName',
      'contact-email': 'phEmail',
      'contact-company': 'phCompany',
      'contact-phone': 'phPhone',
      'contact-message': 'phMessage'
    };
    Object.keys(mapPh).forEach(function (id) {
      var el = document.getElementById(id);
      if (el && strings[mapPh[id]]) {
        el.setAttribute('placeholder', strings[mapPh[id]]);
      }
    });

    // Language active buttons (desktop + mobile)
    document.querySelectorAll('.lang-opt').forEach(function (btn) {
      var active = btn.getAttribute('data-lang') === state.lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  function renderHero() {
    var c = window.LANDING_CONTENT;
    var strings = ui();

    var metaList = document.getElementById('hero-meta-list');
    if (metaList) {
      metaList.innerHTML = (strings.heroMeta || []).map(function (item) {
        return '<li>' + escapeHtml(item) + '</li>';
      }).join('');
    }

    var kpiGrid = document.getElementById('hero-kpi-grid');
    if (kpiGrid) {
      kpiGrid.innerHTML = c.kpis.map(function (k) {
        var subAttr = k.liveLatencyTarget ? ' id="kpi-mcp-live-sub"' : '';
        return (
          '<div class="kpi-cell" data-kpi-id="' + escapeHtml(k.id) + '">' +
            '<div class="kpi-label">' + escapeHtml(loc(k.label)) + '</div>' +
            '<div class="kpi-value-row">' +
              '<span class="kpi-num">' + escapeHtml(k.value) + '</span>' +
              '<span class="kpi-unit">' + escapeHtml(k.unit) + '</span>' +
            '</div>' +
            '<div class="kpi-sub"' + subAttr + '>' + escapeHtml(loc(k.sub)) + '</div>' +
          '</div>'
        );
      }).join('');
    }

    if (window.LandingCharts) {
      window.LandingCharts.renderKpiTelemetry(
        document.getElementById('focus-evolution-chart'),
        document.getElementById('focus-chart-legend'),
        c.kpiTelemetry,
        state.lang
      );
    }
  }

  function renderBuilt() {
    var c = window.LANDING_CONTENT;
    var strings = ui();

    var workEl = document.getElementById('built-work-list');
    if (workEl) {
      workEl.innerHTML = c.builtAtWork.map(function (item) {
        return (
          '<article class="built-card" id="' + escapeHtml(item.id) + '">' +
            '<div class="built-card-top">' +
              '<h4 class="built-title">' + escapeHtml(loc(item.title)) + '</h4>' +
              '<span class="built-metric">' + escapeHtml(item.metric) + '</span>' +
            '</div>' +
            '<p class="built-desc">' + escapeHtml(loc(item.summary)) + '</p>' +
          '</article>'
        );
      }).join('');
    }

    var featWrap = document.getElementById('built-own-featured');
    var featuredList = (c.builtOwnTime.featuredCases && c.builtOwnTime.featuredCases.length)
      ? c.builtOwnTime.featuredCases
      : (c.builtOwnTime.featured ? [c.builtOwnTime.featured] : []);
    if (featWrap && featuredList.length) {
      featWrap.innerHTML = featuredList.map(function (feat) {
        var linksHtml = (feat.links && feat.links.length)
          ? '<div class="featured-actions">' + feat.links.map(function (lnk) {
              var cls = lnk.primary ? 'featured-action-btn is-primary' : 'featured-action-btn';
              return '<a class="' + cls + '" href="' + escapeHtml(lnk.url) + '" target="_blank" rel="noreferrer noopener">' +
                escapeHtml(loc(lnk.label)) + '</a>';
            }).join('') + '</div>'
          : '';

        var flowHtml = (feat.archFlow && feat.archFlow.length)
          ? '<div class="arch-flow-strip" aria-label="Architecture data flow">' +
              feat.archFlow.map(function (step, idx) {
                var arrow = idx < feat.archFlow.length - 1 ? '<span class="arch-arrow" aria-hidden="true">→</span>' : '';
                return '<span class="arch-node">' + escapeHtml(step) + '</span>' + arrow;
              }).join('') +
            '</div>'
          : '';

        var evalHtml = (feat.evalSummary && feat.evalSummary.rows && feat.evalSummary.rows.length)
          ? '<div class="eval-mini-block">' +
              '<div class="eval-mini-title">' + escapeHtml(loc(feat.evalSummary.title)) + '</div>' +
              '<div class="table-scroll"><table class="eval-mini-table">' +
                '<thead><tr><th scope="col">Model</th><th scope="col">Checks</th><th scope="col">RBAC</th><th scope="col">Avg</th><th scope="col">p95</th><th scope="col">Cost</th></tr></thead>' +
                '<tbody>' + feat.evalSummary.rows.map(function (row) {
                  return '<tr><td><code>' + escapeHtml(row.model) + '</code></td><td>' + escapeHtml(row.pass) +
                    '</td><td>' + escapeHtml(row.rbac) + '</td><td>' + escapeHtml(row.avgMs) +
                    '</td><td>' + escapeHtml(row.p95Ms) + '</td><td>' + escapeHtml(row.cost) + '</td></tr>';
                }).join('') + '</tbody></table></div></div>'
          : '';

        return (
          '<article class="featured-case-wide" id="' + escapeHtml(feat.id) + '">' +
            '<div class="featured-case-head">' +
              '<div>' +
                '<h4 class="featured-title">' + escapeHtml(loc(feat.title)) + '</h4>' +
                '<p class="featured-summary">' + escapeHtml(loc(feat.summary)) + '</p>' +
                linksHtml +
              '</div>' +
              '<span class="featured-tag">' + escapeHtml(feat.tag) + '</span>' +
            '</div>' +
            flowHtml +
            '<div class="featured-case-cols">' +
              feat.rows.map(function (r) {
                return (
                  '<div class="case-col">' +
                    '<span class="case-detail-label">' + escapeHtml(strings[r.labelKey] || '') + '</span>' +
                    '<p class="case-detail-text">' + escapeHtml(loc(r.text)) + '</p>' +
                  '</div>'
                );
              }).join('') +
            '</div>' +
            evalHtml +
          '</article>'
        );
      }).join('');
    }

    var ownList = document.getElementById('built-own-list');
    if (ownList) {
      ownList.innerHTML = c.builtOwnTime.items.map(function (item) {
        var cls = item.placeholder ? 'built-card is-placeholder' : 'built-card';
        return (
          '<article class="' + cls + '" id="' + escapeHtml(item.id) + '">' +
            '<div class="built-card-top">' +
              '<h4 class="built-title">' + escapeHtml(loc(item.title)) + '</h4>' +
              '<span class="built-metric">' + escapeHtml(item.metric) + '</span>' +
            '</div>' +
            '<p class="built-desc">' + escapeHtml(loc(item.summary)) + '</p>' +
          '</article>'
        );
      }).join('');
    }
  }

  function renderFocus() {
    var c = window.LANDING_CONTENT;

    var prinEl = document.getElementById('principles-list');
    if (prinEl) {
      prinEl.innerHTML = c.principles.map(function (p) {
        return (
          '<article class="principle-row">' +
            '<h4 class="principle-title">' + escapeHtml(loc(p.title)) + '</h4>' +
            '<p class="principle-text">' + escapeHtml(loc(p.text)) + '</p>' +
          '</article>'
        );
      }).join('');
    }

    var learnEl = document.getElementById('learning-list');
    if (learnEl) {
      learnEl.innerHTML = c.learningAndInterests.map(function (l) {
        var cls = l.placeholder ? 'learning-row is-placeholder' : 'learning-row';
        var tone = 'tone-' + (l.statusTone || 'neutral');
        return (
          '<article class="' + cls + '" id="' + escapeHtml(l.id) + '">' +
            '<div class="learning-head">' +
              '<h4 class="learning-topic">' + escapeHtml(loc(l.topic)) + '</h4>' +
              '<span class="status-tag ' + tone + '">' + escapeHtml(loc(l.status)) + '</span>' +
            '</div>' +
            '<p class="learning-detail">' + escapeHtml(loc(l.detail)) + '</p>' +
          '</article>'
        );
      }).join('');
    }
  }

  function renderTrajectory() {
    var c = window.LANDING_CONTENT;
    var strings = ui();

    // Update range buttons active state
    document.querySelectorAll('.range-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-range') === state.range);
    });

    if (window.LandingCharts) {
      window.LandingCharts.renderRolesGantt(
        document.getElementById('roles-gantt-chart'),
        document.getElementById('roles-chart-legend'),
        c.careerRoles,
        state.range,
        state.lang,
        strings
      );
      window.LandingCharts.renderEcosystemGraph(
        document.getElementById('ecosystem-graph'),
        c.capabilities,
        state.lang
      );
    }

    // Roles Table (dim roles outside selected range rather than abruptly hiding context)
    var minYear = 2015;
    if (state.range === '3') minYear = 2023;
    else if (state.range === '5') minYear = 2021;
    else if (state.range === '8') minYear = 2018;

    var tbody = document.getElementById('roles-table-body');
    if (tbody) {
      tbody.innerHTML = c.careerRoles.map(function (r) {
        var outside = r.endYear <= minYear;
        var orgHtml = r.url
          ? '<a href="' + escapeHtml(r.url) + '" target="_blank" rel="noreferrer noopener" class="role-org">' + escapeHtml(r.company) + ' ↗</a>'
          : '<span class="role-org">' + escapeHtml(r.company) + '</span>';
        return (
          '<tr class="' + (outside ? 'is-dimmed' : '') + '">' +
            '<td class="role-period-cell">' + escapeHtml(loc(r.period)) + '</td>' +
            '<td class="role-title-cell"><span class="role-name">' + escapeHtml(loc(r.role)) + '</span>' + orgHtml + '</td>' +
            '<td class="role-mandate-cell">' + escapeHtml(loc(r.mandate)) + '</td>' +
          '</tr>'
        );
      }).join('');
    }

    // Capability inline middle-dot taxonomy
    var taxEl = document.getElementById('capability-taxonomy');
    if (taxEl) {
      taxEl.innerHTML = c.capabilities.map(function (cap) {
        return (
          '<div class="taxonomy-row">' +
            '<span class="taxonomy-cat">' + escapeHtml(loc(cap.title)) + '</span>' +
            '<span class="taxonomy-items">' + escapeHtml(cap.items.join(' · ')) + '</span>' +
          '</div>'
        );
      }).join('');
    }

    // Certifications & Education
    var certEl = document.getElementById('certifications-list');
    if (certEl) {
      certEl.innerHTML = c.certifications.map(function (cert) {
        return (
          '<li class="cred-item">' +
            '<span class="cred-main">' + escapeHtml(cert.name) +
              '<span class="cred-org">' + escapeHtml(cert.issuer) + '</span>' +
            '</span>' +
            '<span class="cred-year">' + escapeHtml(cert.year) + '</span>' +
          '</li>'
        );
      }).join('');
    }

    var eduEl = document.getElementById('education-list');
    if (eduEl) {
      eduEl.innerHTML = c.education.map(function (edu) {
        return (
          '<li class="cred-item">' +
            '<span class="cred-main">' + escapeHtml(edu.degree) +
              '<span class="cred-org">' + escapeHtml(edu.institution) + '</span>' +
            '</span>' +
          '</li>'
        );
      }).join('');
    }
  }

  function renderOffDuty() {
    var c = window.LANDING_CONTENT;
    var grid = document.getElementById('off-duty-grid');
    if (!grid) return;

    grid.innerHTML = c.offDuty.map(function (item) {
      var isOpen = Boolean(state.openSpecs[item.id]);
      var cls = 'spec-card' + (isOpen ? ' is-open' : '');
      return (
        '<button type="button" class="' + cls + '" data-spec-id="' + escapeHtml(item.id) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
          '<span class="spec-head">' +
            '<span class="spec-title">' + escapeHtml(loc(item.title)) + '</span>' +
            '<span class="spec-toggle-mark">' + (isOpen ? '−' : '+') + '</span>' +
          '</span>' +
          '<span class="spec-summary">' + escapeHtml(loc(item.summary)) + '</span>' +
          (isOpen ? '<span class="spec-detail">' + escapeHtml(loc(item.detail)) + '</span>' : '') +
        '</button>'
      );
    }).join('');

    grid.querySelectorAll('.spec-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var id = card.getAttribute('data-spec-id');
        state.openSpecs[id] = !state.openSpecs[id];
        renderOffDuty();
        if (window.AgenticBuild) {
          window.AgenticBuild.refreshSection('off-duty', { flash: false });
        }
      });
    });
  }

  /* =========================================================================
     GROUNDED AI ASSISTANT (EMOJI-FREE, /api/chat + VERIFIED KB FALLBACK)
     ========================================================================= */
  function loadKnowledgeBase() {
    fetch('shared/knowledge-base.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { state.kb = data; })
      .catch(function () {});
  }

  function renderAiStarters() {
    var c = window.LANDING_CONTENT;
    var starters = (c.aiStarters && c.aiStarters[state.lang]) || c.aiStarters.en;
    var wrap = document.getElementById('ai-starter-list');
    if (!wrap) return;
    wrap.innerHTML = starters.map(function (s) {
      return '<button type="button" class="ai-starter-btn" data-query="' + escapeHtml(s.query) + '">' + escapeHtml(s.label) + '</button>';
    }).join('');

    wrap.querySelectorAll('.ai-starter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var q = btn.getAttribute('data-query');
        if (q) askAi(q);
      });
    });
  }

  function renderAiMessages() {
    var box = document.getElementById('ai-messages');
    if (!box) return;
    var strings = ui();

    if (!state.aiHistory.length) {
      box.innerHTML = '<div class="ai-msg ai-msg-assistant">' + escapeHtml(strings.aiWelcome) + '</div>';
      return;
    }

    box.innerHTML = state.aiHistory.map(function (m) {
      if (m.role === 'user') {
        return '<div class="ai-msg ai-msg-user">' + escapeHtml(m.text) + '</div>';
      }
      var meta = '';
      if (m.latencySec) {
        meta =
          '<div class="ai-msg-meta">' +
            '<span>' + escapeHtml(strings.aiLatencyPrefix) + ' ' + escapeHtml(m.latencySec) + 's</span>' +
            '<span>' + escapeHtml(m.source || strings.aiSourceKb) + '</span>' +
          '</div>';
      }
      return '<div class="ai-msg ai-msg-assistant"><div>' + escapeHtml(m.text) + '</div>' + meta + '</div>';
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  function getKbFallbackAnswer(question) {
    var kb = state.kb;
    var q = (question || '').toLowerCase();
    if (!kb) {
      return 'Geza Horvath is a Lead ServiceNow Architect & Technical Lead with 8+ years of ServiceNow experience in Vienna (Pressbaum), Austria. Reach him directly at ghorvath@gmail.com.';
    }
    var faqs = (state.lang !== 'en' && kb.translations && kb.translations[state.lang] && kb.translations[state.lang].frequently_asked_recruiter_questions)
      ? kb.translations[state.lang].frequently_asked_recruiter_questions
      : kb.frequently_asked_recruiter_questions || [];

    var bestMatch = null;
    var bestScore = 0;
    var tokens = q.split(/[^a-z0-9áéíóöőúüűäöß]+/i).filter(function (w) { return w.length > 2; });

    faqs.forEach(function (item) {
      var hay = (item.q + ' ' + item.a).toLowerCase();
      var score = 0;
      tokens.forEach(function (t) {
        if (hay.indexOf(t) !== -1) score += 1;
      });
      if (score > bestScore) {
        bestScore = score;
        bestMatch = item.a;
      }
    });

    if (bestMatch && bestScore >= 1) return bestMatch;

    if (state.lang !== 'en' && kb.translations && kb.translations[state.lang] && kb.translations[state.lang].fallback_general) {
      return kb.translations[state.lang].fallback_general.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    }
    return kb.profile.summary + ' Direct contact: ' + kb.profile.email;
  }

  function tryChatEndpoints(payload, endpoints, index) {
    if (index >= endpoints.length) {
      return Promise.reject(new Error('All AI endpoints unreachable'));
    }
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 18000);

    return fetch(endpoints[index], {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
      .then(function (res) {
        clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .catch(function () {
        clearTimeout(timer);
        return tryChatEndpoints(payload, endpoints, index + 1);
      });
  }

  function askAi(question) {
    var trimmed = (question || '').trim();
    if (!trimmed || state.aiBusy) return;

    var strings = ui();
    state.aiBusy = true;
    state.aiHistory.push({ role: 'user', text: trimmed });
    renderAiMessages();

    var input = document.getElementById('ai-question-input');
    var sendBtn = document.getElementById('ai-send-btn');
    if (input) input.value = '';
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = strings.aiSending;
    }

    var isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    var endpoints = isLocal
      ? ['/api/chat', 'https://gezas-mac-mini.taild096ba.ts.net/webhook/resume-chat']
      : ['/api/chat', 'https://gezas-mac-mini.taild096ba.ts.net/webhook/resume-chat'];

    var started = performance.now();
    tryChatEndpoints({
      question: trimmed,
      chatInput: trimmed,
      sessionId: state.sessionId,
      language: state.lang
    }, endpoints, 0)
      .then(function (data) {
        var answer = (data && (data.answer || data.output || data.response || data.text)) || '';
        if (!answer) throw new Error('Empty response');
        var sec = ((performance.now() - started) / 1000).toFixed(2);
        state.aiHistory.push({
          role: 'assistant',
          text: String(answer).trim(),
          latencySec: sec,
          source: strings.aiSourceLocal
        });
      })
      .catch(function () {
        var sec = ((performance.now() - started) / 1000).toFixed(2);
        state.aiHistory.push({
          role: 'assistant',
          text: getKbFallbackAnswer(trimmed),
          latencySec: sec,
          source: strings.aiSourceKb
        });
      })
      .finally(function () {
        state.aiBusy = false;
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.textContent = ui().aiSend;
        }
        renderAiMessages();
      });
  }

  /* =========================================================================
     CONTACT FORM HANDLER (/api/contact + FALLBACK)
     ========================================================================= */
  function bindContactForm() {
    var form = document.getElementById('contact-form');
    if (!form) return;

    var submitBtn = document.getElementById('contact-submit-btn');
    var statusEl = document.getElementById('contact-status');
    var nameInp = document.getElementById('contact-name');
    var emailInp = document.getElementById('contact-email');
    var compInp = document.getElementById('contact-company');
    var roleInp = document.getElementById('contact-role');
    var phoneInp = document.getElementById('contact-phone');
    var msgInp = document.getElementById('contact-message');
    var nameErr = document.getElementById('name-error');
    var emailErr = document.getElementById('email-error');
    var msgErr = document.getElementById('message-error');

    var endpoints = [
      '/api/contact',
      'https://gezas-mac-mini.taild096ba.ts.net/webhook/contact-submit'
    ];

    function postContact(payload, idx) {
      if (idx >= endpoints.length) return Promise.reject(new Error('Unreachable'));
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 12000);
      return fetch(endpoints[idx], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      })
        .then(function (r) {
          clearTimeout(timer);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .catch(function () {
          clearTimeout(timer);
          return postContact(payload, idx + 1);
        });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var strings = ui();
      [nameInp, emailInp, msgInp].forEach(function (i) { if (i) i.classList.remove('is-invalid'); });
      [nameErr, emailErr, msgErr].forEach(function (er) { if (er) er.textContent = ''; });
      if (statusEl) {
        statusEl.hidden = true;
        statusEl.className = 'contact-status';
        statusEl.innerHTML = '';
      }

      var nameVal = (nameInp.value || '').trim();
      var emailVal = (emailInp.value || '').trim();
      var msgVal = (msgInp.value || '').trim();
      var hasErr = false;

      if (!nameVal) {
        nameInp.classList.add('is-invalid');
        nameErr.textContent = strings.errName;
        hasErr = true;
      }
      if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
        emailInp.classList.add('is-invalid');
        emailErr.textContent = strings.errEmail;
        hasErr = true;
      }
      if (!msgVal || msgVal.length < 5) {
        msgInp.classList.add('is-invalid');
        msgErr.textContent = strings.errMessage;
        hasErr = true;
      }
      if (hasErr) return;

      var payload = {
        name: nameVal,
        email: emailVal,
        company: (compInp.value || '').trim(),
        roleOrInterest: roleInp ? roleInp.value : 'Full-time ServiceNow Architecture',
        phone: (phoneInp.value || '').trim(),
        message: msgVal,
        language: state.lang,
        source: window.location.href,
        timestamp: new Date().toISOString()
      };

      submitBtn.disabled = true;
      submitBtn.textContent = strings.btnSubmitting;

      postContact(payload, 0)
        .then(function (data) {
          form.reset();
          statusEl.hidden = false;
          statusEl.className = 'contact-status status-success';
          var ref = data && data.submissionId ? ' (Ref: ' + escapeHtml(data.submissionId) + ')' : '';
          statusEl.textContent = payload.name + ' — ' + strings.statusSuccess + ref;
        })
        .catch(function () {
          var sub = encodeURIComponent('ServiceNow Opportunity Inquiry — ' + payload.name);
          var body = encodeURIComponent(payload.message + '\n\nFrom: ' + payload.name + ' (' + payload.email + ')');
          statusEl.hidden = false;
          statusEl.className = 'contact-status status-error';
          statusEl.innerHTML =
            escapeHtml(strings.statusError) + ' ' +
            '<a href="mailto:ghorvath@gmail.com?subject=' + sub + '&body=' + body + '" style="text-decoration:underline;font-weight:600;">Open email client →</a>';
        })
        .finally(function () {
          submitBtn.disabled = false;
          submitBtn.textContent = ui().btnSubmit;
        });
    });
  }

  /* =========================================================================
     LANGUAGE SWITCHING & FULL RENDER
     ========================================================================= */
  function setLanguage(lang) {
    if (['en', 'de', 'hu'].indexOf(lang) === -1) return;
    state.lang = lang;
    try {
      localStorage.setItem('preferred_language', lang);
    } catch (e) {}

    applyStaticUiCopy();
    renderHero();
    renderBuilt();
    renderFocus();
    renderTrajectory();
    renderOffDuty();
    renderAiStarters();
    renderAiMessages();
    applyTheme(state.theme);

    if (window.McpDemo && typeof window.McpDemo.setLanguage === 'function') {
      window.McpDemo.setLanguage(lang);
    }
    if (window.AgenticBuild) {
      window.AgenticBuild.refreshAll({ flash: true });
    }
  }

  /* =========================================================================
     SCROLL SPY & NAVIGATION INTERACTIONS
     ========================================================================= */
  function initNavigation() {
    var anchors = document.querySelectorAll('.nav-anchor');
    var sections = document.querySelectorAll('main section[id]');
    if ('IntersectionObserver' in window && anchors.length) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var id = entry.target.getAttribute('id');
            anchors.forEach(function (a) {
              a.classList.toggle('active', a.getAttribute('href') === '#' + id);
            });
          }
        });
      }, { rootMargin: '-25% 0px -65% 0px', threshold: 0 });
      sections.forEach(function (s) { obs.observe(s); });
    }

    // Mobile drawer
    var menuBtn = document.getElementById('mobile-menu-btn');
    var drawer = document.getElementById('mobile-drawer');
    if (menuBtn && drawer) {
      menuBtn.addEventListener('click', function () {
        var nextOpen = drawer.hidden;
        drawer.hidden = !nextOpen;
        menuBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      });
      drawer.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () {
          drawer.hidden = true;
          menuBtn.setAttribute('aria-expanded', 'false');
        });
      });
    }
  }

  /* =========================================================================
     BOOTSTRAP
     ========================================================================= */
  document.addEventListener('DOMContentLoaded', function () {
    loadPreferences();
    applyTheme(state.theme);
    loadKnowledgeBase();

    // Theme button
    var themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

    // Language buttons
    document.querySelectorAll('.lang-opt').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setLanguage(btn.getAttribute('data-lang'));
      });
    });

    // Range filter buttons
    document.querySelectorAll('.range-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.range = btn.getAttribute('data-range') || 'all';
        renderTrajectory();
        if (window.AgenticBuild) {
          window.AgenticBuild.refreshSection('trajectory', { flash: true });
        }
      });
    });

    // AI form & clear
    var aiForm = document.getElementById('ai-input-form');
    var aiInput = document.getElementById('ai-question-input');
    var aiClear = document.getElementById('ai-clear-btn');
    if (aiForm && aiInput) {
      aiForm.addEventListener('submit', function (e) {
        e.preventDefault();
        askAi(aiInput.value);
      });
    }
    if (aiClear) {
      aiClear.addEventListener('click', function () {
        state.aiHistory = [];
        renderAiMessages();
      });
    }

    // Direct contact copy buttons
    var copyEmail = document.getElementById('copy-email-btn');
    if (copyEmail) {
      copyEmail.addEventListener('click', function () {
        window.copyText(window.LANDING_CONTENT.meta.email, 'Email');
      });
    }
    var copyPhone = document.getElementById('copy-phone-btn');
    if (copyPhone) {
      copyPhone.addEventListener('click', function () {
        window.copyText(window.LANDING_CONTENT.meta.phone, 'Phone');
      });
    }

    // Update Hero MCP KPI subtext once live /mcp responds
    window.addEventListener('mcp:status', function (evt) {
      var sub = document.getElementById('kpi-mcp-live-sub');
      if (sub && evt.detail && evt.detail.connected && evt.detail.latencyMs) {
        sub.textContent = 'Live · ' + evt.detail.latencyMs + 'ms (/mcp)';
      }
    });

    // Initial render
    setLanguage(state.lang);
    initNavigation();
    bindContactForm();

    // Init Global Search
    if (window.LandingSearch) {
      window.LandingSearch.init({
        getLanguage: function () { return state.lang; },
        actions: {
          toggleTheme: toggleTheme,
          setLanguage: setLanguage
        }
      });
    }

    // Init relocated Live MCP Server Demo
    if (window.McpDemo) {
      window.McpDemo.init();
    }

    // Init Agentic Build live choreography across Overview sections
    if (window.AgenticBuild) {
      window.AgenticBuild.init();
    }
  });
})();
