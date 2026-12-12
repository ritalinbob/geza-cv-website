/**
 * Global Command Palette & Instant Search (⌘K / Ctrl+K / /)
 * Indexes projects, roles, capabilities, certifications, learning tracks,
 * off-duty entries, live MCP tools, and direct site actions.
 */

(function () {
  'use strict';

  var isOpen = false;
  var activeIndex = 0;
  var currentItems = [];
  var currentLang = 'en';
  var getLangFn = function () { return currentLang; };
  var actionsApi = {};

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function highlightMatch(text, query) {
    var safe = escapeHtml(text);
    if (!query) return safe;
    var escapedQ = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var re = new RegExp('(' + escapedQ + ')', 'ig');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function buildIndex(lang) {
    var content = window.LANDING_CONTENT;
    if (!content) return [];
    var ui = content.ui[lang] || content.ui.en;
    var items = [];

    // 1. Quick Actions & Navigation
    var groupActions = lang === 'de' ? 'Aktionen & Navigation' : (lang === 'hu' ? 'Műveletek & Navigáció' : 'Actions & Navigation');
    items.push({
      group: groupActions,
      title: ui.ctaCv + ' (/cv)',
      sub: lang === 'de' ? 'Zur klassischen Lebenslauf-Ansicht wechseln' : (lang === 'hu' ? 'Váltás a teljes önéletrajz nézetre' : 'Switch to Editorial CV Mode'),
      badge: 'Route',
      keywords: 'cv resume lebenslauf mode page',
      run: function () { window.location.href = '/cv'; }
    });
    items.push({
      group: groupActions,
      title: 'Download Resume (PDF · EN)',
      sub: content.meta.resumeEnFile,
      badge: 'PDF',
      keywords: 'download pdf resume english cv',
      run: function () { window.open(content.meta.resumeEnUrl, '_blank', 'noopener'); }
    });
    items.push({
      group: groupActions,
      title: 'Download Lebenslauf (PDF · DE)',
      sub: content.meta.resumeDeFile,
      badge: 'PDF',
      keywords: 'download pdf lebenslauf deutsch german cv',
      run: function () { window.open(content.meta.resumeDeUrl, '_blank', 'noopener'); }
    });
    items.push({
      group: groupActions,
      title: ui.copyEmailLabel + ' (' + content.meta.email + ')',
      sub: 'Direct email address',
      badge: 'Copy',
      keywords: 'email mail contact ghorvath',
      run: function () {
        if (window.copyText) window.copyText(content.meta.email, 'Email');
      }
    });
    items.push({
      group: groupActions,
      title: document.documentElement.getAttribute('data-theme') === 'dark' ? ui.themeToLight : ui.themeToDark,
      sub: 'Light / Soft Slate-Gray Dark',
      badge: 'Theme',
      keywords: 'theme dark light color mode appearance',
      run: function () {
        if (actionsApi.toggleTheme) actionsApi.toggleTheme();
      }
    });
    ['en', 'de', 'hu'].forEach(function (code) {
      if (code === lang) return;
      var labelMap = { en: 'English (EN)', de: 'Deutsch (DE)', hu: 'Magyar (HU)' };
      items.push({
        group: groupActions,
        title: 'Language → ' + labelMap[code],
        sub: 'Switch site language',
        badge: code.toUpperCase(),
        keywords: 'language lang sprache nyelv ' + labelMap[code],
        run: function () {
          if (actionsApi.setLanguage) actionsApi.setLanguage(code);
        }
      });
    });

    // 2. What I Built
    var groupBuilt = ui.secBuiltTitle;
    content.builtAtWork.forEach(function (b) {
      items.push({
        group: groupBuilt,
        title: b.title[lang] || b.title.en,
        sub: b.summary[lang] || b.summary.en,
        badge: b.metric,
        keywords: b.keywords || '',
        run: function () { scrollToSection('#built'); }
      });
    });
    var featList = (content.builtOwnTime.featuredCases && content.builtOwnTime.featuredCases.length)
      ? content.builtOwnTime.featuredCases
      : (content.builtOwnTime.featured ? [content.builtOwnTime.featured] : []);
    featList.forEach(function (feat) {
      items.push({
        group: groupBuilt,
        title: feat.title[lang] || feat.title.en,
        sub: feat.summary[lang] || feat.summary.en,
        badge: feat.tag,
        keywords: feat.keywords || '',
        run: function () { scrollToSection('#built'); }
      });
    });
    content.builtOwnTime.items.forEach(function (item) {
      items.push({
        group: groupBuilt,
        title: item.title[lang] || item.title.en,
        sub: item.summary[lang] || item.summary.en,
        badge: item.metric,
        keywords: item.keywords || '',
        run: function () { scrollToSection('#built'); }
      });
    });

    // 3. Career Roles
    var groupRoles = ui.rolesChartTitle;
    content.careerRoles.forEach(function (r) {
      items.push({
        group: groupRoles,
        title: (r.role[lang] || r.role.en) + ' · ' + r.company,
        sub: r.mandate[lang] || r.mandate.en,
        badge: r.period[lang] || r.period.en,
        keywords: r.company + ' ' + (r.technologies || []).join(' '),
        run: function () { scrollToSection('#trajectory'); }
      });
    });

    // 4. Capabilities & Credentials
    var groupCap = ui.capTaxonomyTitle;
    content.capabilities.forEach(function (c) {
      items.push({
        group: groupCap,
        title: c.title[lang] || c.title.en,
        sub: c.items.join(' · '),
        badge: c.items.length + ' items',
        keywords: c.items.join(' '),
        run: function () { scrollToSection('#trajectory'); }
      });
    });
    content.certifications.forEach(function (cert) {
      items.push({
        group: ui.credTitle,
        title: cert.name,
        sub: cert.issuer,
        badge: cert.year,
        keywords: 'certification credential ' + cert.issuer,
        run: function () { scrollToSection('#trajectory'); }
      });
    });
    content.education.forEach(function (edu) {
      items.push({
        group: ui.credTitle,
        title: edu.degree,
        sub: edu.institution,
        badge: 'Edu',
        keywords: 'education university degree ' + edu.institution,
        run: function () { scrollToSection('#trajectory'); }
      });
    });

    // 5. Learning & Off Duty
    content.learningAndInterests.forEach(function (l) {
      items.push({
        group: ui.subLearning,
        title: l.topic[lang] || l.topic.en,
        sub: l.detail[lang] || l.detail.en,
        badge: l.status[lang] || l.status.en,
        keywords: l.keywords || '',
        run: function () { scrollToSection('#focus'); }
      });
    });
    content.offDuty.forEach(function (o) {
      items.push({
        group: ui.secOffTitle,
        title: o.title[lang] || o.title.en,
        sub: o.summary[lang] || o.summary.en,
        badge: o.index,
        keywords: (o.detail[lang] || o.detail.en),
        run: function () { scrollToSection('#off-duty'); }
      });
    });

    // 6. Live MCP Tools
    var mcpTools = [
      { name: 'check_availability', desc: 'Employment status, Vienna work authorization & work modes' },
      { name: 'get_profile', desc: 'Executive summary & direct contact links' },
      { name: 'get_experience', desc: 'Structured roles at Ontinue, Open Systems & Tricentis' },
      { name: 'get_skills', desc: 'ServiceNow modules, AI/MCP stack & certifications' },
      { name: 'ask_about_geza', desc: 'Grounded Q&A from verified knowledge base' },
      { name: 'send_inquiry', desc: 'Dry-run preview of recruiter inquiry delivery' }
    ];
    mcpTools.forEach(function (tool) {
      items.push({
        group: 'Live MCP Tools (/mcp)',
        title: tool.name + '()',
        sub: tool.desc,
        badge: 'Run MCP',
        keywords: 'mcp json-rpc tool api endpoint ' + tool.name,
        run: function () {
          scrollToSection('#mcp-server');
          if (window.McpDemo && typeof window.McpDemo.selectAndRunTool === 'function') {
            window.McpDemo.selectAndRunTool(tool.name);
          }
        }
      });
    });

    return items;
  }

  function scrollToSection(hash) {
    var el = document.querySelector(hash);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.AgenticBuild) {
        window.AgenticBuild.focusSection(hash);
      }
    }
  }

  function filterItems(query) {
    var q = (query || '').trim().toLowerCase();
    var all = buildIndex(getLangFn());
    if (!q) {
      // Show concise default set: Actions + Featured + Roles + MCP
      return all.slice(0, 14);
    }
    var terms = q.split(/\s+/).filter(Boolean);
    return all.filter(function (item) {
      var haystack = (item.title + ' ' + item.sub + ' ' + item.badge + ' ' + item.keywords + ' ' + item.group).toLowerCase();
      return terms.every(function (t) { return haystack.indexOf(t) !== -1; });
    }).slice(0, 24);
  }

  function renderResults(query) {
    var container = document.getElementById('search-results');
    if (!container) return;
    currentItems = filterItems(query);
    if (activeIndex >= currentItems.length) activeIndex = 0;

    if (!currentItems.length) {
      var ui = window.LANDING_CONTENT.ui[getLangFn()] || window.LANDING_CONTENT.ui.en;
      container.innerHTML = '<div class="search-empty">' + escapeHtml(ui.searchEmpty) + '</div>';
      return;
    }

    var html = '';
    var lastGroup = null;
    currentItems.forEach(function (item, idx) {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        html += '<div class="search-group-label">' + escapeHtml(item.group) + '</div>';
      }
      var selCls = idx === activeIndex ? 'search-item is-selected' : 'search-item';
      html +=
        '<button type="button" class="' + selCls + '" role="option" aria-selected="' + (idx === activeIndex ? 'true' : 'false') + '" data-idx="' + idx + '">' +
          '<span class="search-item-main">' +
            '<span class="search-item-title">' + highlightMatch(item.title, query.trim()) + '</span>' +
            '<span class="search-item-sub">' + highlightMatch(item.sub, query.trim()) + '</span>' +
          '</span>' +
          '<span class="search-item-badge">' + escapeHtml(item.badge) + '</span>' +
        '</button>';
    });
    container.innerHTML = html;

    container.querySelectorAll('.search-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-idx'), 10);
        executeItem(idx);
      });
      btn.addEventListener('mouseenter', function () {
        activeIndex = parseInt(btn.getAttribute('data-idx'), 10);
        updateActiveHighlight();
      });
    });
  }

  function updateActiveHighlight() {
    var container = document.getElementById('search-results');
    if (!container) return;
    var buttons = container.querySelectorAll('.search-item');
    buttons.forEach(function (b, idx) {
      var isSel = idx === activeIndex;
      b.classList.toggle('is-selected', isSel);
      b.setAttribute('aria-selected', isSel ? 'true' : 'false');
      if (isSel) {
        b.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function executeItem(idx) {
    var item = currentItems[idx];
    if (!item) return;
    closeSearch();
    if (typeof item.run === 'function') {
      item.run();
    }
  }

  function openSearch() {
    var backdrop = document.getElementById('search-backdrop');
    var input = document.getElementById('global-search-input');
    if (!backdrop || !input) return;
    isOpen = true;
    activeIndex = 0;
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    input.value = '';
    renderResults('');
    setTimeout(function () { input.focus(); }, 10);
  }

  function closeSearch() {
    var backdrop = document.getElementById('search-backdrop');
    if (!backdrop) return;
    isOpen = false;
    backdrop.hidden = true;
    document.body.style.overflow = '';
  }

  function init(options) {
    if (options && typeof options.getLanguage === 'function') {
      getLangFn = options.getLanguage;
    }
    if (options && options.actions) {
      actionsApi = options.actions;
    }

    var trigger = document.getElementById('search-trigger-btn');
    var backdrop = document.getElementById('search-backdrop');
    var input = document.getElementById('global-search-input');
    var closeBtn = document.getElementById('search-close-btn');
    var hintEl = document.getElementById('search-shortcut-hint');

    if (hintEl && navigator.platform && navigator.platform.toUpperCase().indexOf('MAC') === -1) {
      hintEl.textContent = 'Ctrl K';
    }

    if (trigger) trigger.addEventListener('click', openSearch);
    if (closeBtn) closeBtn.addEventListener('click', closeSearch);
    if (backdrop) {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) closeSearch();
      });
    }

    if (input) {
      input.addEventListener('input', function () {
        activeIndex = 0;
        renderResults(input.value);
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (currentItems.length) {
            activeIndex = (activeIndex + 1) % currentItems.length;
            updateActiveHighlight();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (currentItems.length) {
            activeIndex = (activeIndex - 1 + currentItems.length) % currentItems.length;
            updateActiveHighlight();
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          executeItem(activeIndex);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeSearch();
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) closeSearch();
        else openSearch();
        return;
      }
      if (e.key === '/' && !isOpen) {
        var tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
          e.preventDefault();
          openSearch();
        }
      } else if (e.key === 'Escape' && isOpen) {
        closeSearch();
      }
    });
  }

  window.LandingSearch = {
    init: init,
    open: openSearch,
    close: closeSearch
  };
})();
