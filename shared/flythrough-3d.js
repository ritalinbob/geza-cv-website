/**
 * 3D Page Flythrough Engine — Smooth Gliding & Safari-Optimized (v2)
 *
 * Key Architecture:
 * - Phase-Locked Smooth Inertia Glider: intercepts desktop wheel/trackpad input
 *   and glides scrollCur -> scrollTarget with exponential deceleration, driving
 *   window.scrollTo() and the 3D camera origin in the EXACT same RAF frame
 *   (zero compositor async lag, zero jitter, natural coast-to-stop before landing).
 * - Pure GPU Composited Extrusion: cards and walls transition via CSS transform +
 *   opacity (scaleX/scaleY/translate3d) triggered by a single body class — zero
 *   :root CSS variable thrashing, zero width/height animation, zero filter: blur().
 * - Zero Layout Thrash in RAF: all element bounds & section offsets are pre-cached
 *   on init/resize/mutation; viewport culling (.fly3d-near) keeps active 3D layers
 *   small (~18-24 layers) across the entire page.
 * - Adaptive Safari / Lite Profile: auto-enables on Safari/WebKit, mobile, low-core
 *   devices, or via a live FPS watchdog (and manually toggleable from the HUD pill).
 */

(function () {
  'use strict';

  var ENABLED_KEY = 'flythrough_3d_enabled_v2';
  var QUALITY_KEY = 'flythrough_3d_quality_v2';

  var prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var isSafariBrowser = (function () {
    var ua = navigator.userAgent || '';
    var vendor = navigator.vendor || '';
    return (
      (/Apple Computer/i.test(vendor) || /Safari/i.test(ua)) &&
      !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/i.test(ua)
    );
  })();

  var ELEVATION_RULES = [
    // Overview Mode (index.html)
    { sel: '.telemetry-panel', z: 62, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.featured-case-wide', z: 58, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.ai-console-card', z: 54, accent: 'green', r: 10, mode: 'block' },
    { sel: '.mcp-host-wrap', z: 52, accent: 'blue', r: 10, mode: 'block' },
    { sel: '.data-card', z: 48, accent: 'blue', r: 10, mode: 'block' },
    { sel: '.contact-form-card', z: 46, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.principles-list', z: 42, accent: 'neutral', r: 10, mode: 'block' },
    { sel: '.learning-list', z: 42, accent: 'blue', r: 10, mode: 'block' },
    { sel: '.built-card', z: 36, accent: 'neutral', r: 9, mode: 'block', vary: true },
    { sel: '.spec-card', z: 32, accent: 'neutral', r: 9, mode: 'block', vary: true },
    { sel: '.direct-links-box', z: 32, accent: 'amber', r: 9, mode: 'block' },
    { sel: '.hero-copy', z: 32, accent: 'neutral', r: 0, mode: 'float' },
    { sel: '.section-head', z: 22, accent: 'neutral', r: 0, mode: 'float' },
    { sel: '.hero-actions .btn', z: 16, accent: 'amber', r: 0, mode: 'pop' },
    { sel: '.kpi-cell', z: 10, accent: 'amber', r: 0, mode: 'pop' },
    { sel: '.site-footer', z: 20, accent: 'neutral', r: 6, mode: 'block' },

    // CV Mode (cv.html)
    { sel: '.sidebar-header', z: 52, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.metric-card', z: 28, accent: 'amber', r: 8, mode: 'block', vary: true },
    { sel: '.card-item', z: 44, accent: 'blue', r: 10, mode: 'block', vary: true },
    { sel: '.sticky-section-header', z: 26, accent: 'neutral', r: 0, mode: 'float' },
    { sel: '.resume-download-btn', z: 14, accent: 'amber', r: 0, mode: 'pop' }
  ];

  var SECTION_LABELS = {
    overview: 'Overview',
    built: 'What I Built',
    focus: 'How I Work',
    trajectory: 'Trajectory',
    'mcp-server': 'MCP & AI',
    'off-duty': 'Off Duty',
    contact: 'Contact',
    about: 'About',
    experience: 'Experience',
    competencies: 'Competencies',
    certifications: 'Credentials'
  };

  var SCROLL_KEYS = {
    ArrowDown: 180,
    ArrowUp: -180,
    PageDown: 0.78, // fraction of viewport height
    PageUp: -0.78,
    Space: 0.72,
    ' ': 0.72,
    Home: 'home',
    End: 'end'
  };

  var state = {
    initialized: false,
    enabled: !prefersReducedMotion,
    quality: 'full', // 'full' | 'lite'
    qualityAutoDowngraded: false,
    pinned: false,
    engaged: false,
    activeClass: false,
    disengageTimer: null,

    // Camera flyover spring (0 = flat plain website, 1 = full 3D overview)
    p: 0,
    pVel: 0,
    targetP: 0,

    // Smooth inertia scroll glider (100% phase-locked to 3D camera origin!)
    scrollCur: 0,
    scrollTarget: 0,
    lastOwnScrollY: -1,
    gliding: false,
    lastWheelTs: 0,
    glideSpeedSmooth: 0,

    // Pointer parallax (normalized -1..1)
    pointerX: 0,
    pointerY: 0,
    pointerXSmooth: 0,
    pointerYSmooth: 0,

    // Hold states
    touchActive: false,
    touchDragging: false,
    touchStartY: 0,
    scrollbarHold: false,
    keyHeld: false,
    idleTimer: null,

    // Pre-cached layout geometry (zero forced reflow inside RAF!)
    sceneTop: 0,
    maxScroll: 0,
    sectionOffsets: [],
    trackedItems: [],
    lastCullY: -99999,
    lastOriginStr: '',
    lastSectionId: '',
    lastHudText: '',

    // Live FPS watchdog (auto-switches slow browsers to Lite mode)
    slowFrameStreak: 0,

    // RAF loop
    rafId: null,
    lastFrameTs: 0,

    // DOM refs
    sceneEl: null,
    stageEl: null,
    backdropEl: null,
    hudEl: null,
    hudLabelEl: null,
    hudMeterEl: null,
    hudPinBtn: null,
    hudQualityBtn: null,
    hudToggleBtn: null,
    observer: null,
    refreshTimer: null
  };

  /* =========================================================================
     HELPERS & PREFERENCES
     ========================================================================= */

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function detectDefaultQuality() {
    var cores = navigator.hardwareConcurrency || 8;
    if (isSafariBrowser || window.innerWidth < 768 || cores <= 4) {
      return 'lite';
    }
    return 'full';
  }

  function loadEnabledPref() {
    try {
      var saved = sessionStorage.getItem(ENABLED_KEY);
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch (e) {}
    return !prefersReducedMotion;
  }

  function loadQualityPref() {
    try {
      var saved = sessionStorage.getItem(QUALITY_KEY);
      if (saved === 'lite' || saved === 'full') return saved;
    } catch (e) {}
    return detectDefaultQuality();
  }

  function savePref(key, val) {
    try {
      sessionStorage.setItem(key, val);
    } catch (e) {}
  }

  function isModalOpen() {
    var searchBackdrop = document.getElementById('search-backdrop');
    return !!(searchBackdrop && !searchBackdrop.hidden);
  }

  function isInsideScrollableSubcontainer(target) {
    var el = target;
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.nodeType === 1) {
        if (
          el.classList.contains('ai-messages') ||
          el.classList.contains('search-results') ||
          el.classList.contains('search-dialog') ||
          el.classList.contains('fly3d-hud') ||
          el.classList.contains('ab-hud') ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT'
        ) {
          return true;
        }
        var style = window.getComputedStyle(el);
        var ovY = style.overflowY;
        if ((ovY === 'auto' || ovY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
          return true;
        }
      }
      el = el.parentNode;
    }
    return false;
  }

  function getDocumentTop(el) {
    var top = 0;
    var cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      top += cur.offsetTop || 0;
      cur = cur.offsetParent;
    }
    return top;
  }

  /* =========================================================================
     DOM WRAPPING, PRISM INJECTION & GEOMETRY CACHING
     ========================================================================= */

  function wrapPageIntoStage() {
    var body = document.body;
    if (!body) return false;

    var targets = [];
    var pageFrame = document.querySelector('main.page-frame');
    var siteFooter = document.querySelector('body > footer.site-footer');
    var cvContainer = document.querySelector('body > .site-container');

    if (pageFrame) {
      targets.push(pageFrame);
      if (siteFooter) targets.push(siteFooter);
    } else if (cvContainer) {
      targets.push(cvContainer);
    } else {
      return false;
    }

    var backdrop = document.createElement('div');
    backdrop.className = 'fly3d-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    body.insertBefore(backdrop, body.firstChild);

    var scene = document.createElement('div');
    scene.className = 'fly3d-scene';
    scene.id = 'fly3d-scene';

    var stage = document.createElement('div');
    stage.className = 'fly3d-stage';
    stage.id = 'fly3d-stage';

    var plate = document.createElement('div');
    plate.className = 'fly3d-canvas-plate';
    plate.setAttribute('aria-hidden', 'true');
    plate.innerHTML =
      '<span class="fly3d-plate-grid"></span>' +
      '<span class="fly3d-plate-wall fly3d-plate-wall-bottom"></span>' +
      '<span class="fly3d-plate-wall fly3d-plate-wall-right"></span>' +
      '<span class="fly3d-plate-wall fly3d-plate-wall-left"></span>';

    stage.appendChild(plate);

    var first = targets[0];
    first.parentNode.insertBefore(scene, first);
    for (var i = 0; i < targets.length; i++) {
      stage.appendChild(targets[i]);
    }
    scene.appendChild(stage);

    state.backdropEl = backdrop;
    state.sceneEl = scene;
    state.stageEl = stage;

    // Mount AgenticBuild overlay inside the 3D stage so AI agent cursors & selection boxes fly in true 3D!
    if (window.AgenticBuild && typeof window.AgenticBuild.attachToStage === 'function') {
      window.AgenticBuild.attachToStage(stage);
    }
    return true;
  }

  function createPrismMarkup() {
    var prism = document.createElement('span');
    prism.className = 'fly3d-prism';
    prism.setAttribute('aria-hidden', 'true');
    prism.innerHTML =
      '<span class="fly3d-shadow"></span>' +
      '<span class="fly3d-wall fly3d-wall-bottom"></span>' +
      '<span class="fly3d-wall fly3d-wall-right"></span>' +
      '<span class="fly3d-wall fly3d-wall-left"></span>';
    return prism;
  }

  function decorateElements() {
    if (!state.stageEl) return;

    for (var r = 0; r < ELEVATION_RULES.length; r++) {
      var rule = ELEVATION_RULES[r];
      var nodes = state.stageEl.querySelectorAll(rule.sel);
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el.getAttribute('data-fly3d-ready') === '1') continue;

        el.setAttribute('data-fly3d-ready', '1');

        if (rule.mode === 'block') {
          el.classList.add('fly3d-block');
          var depth = rule.z;
          if (rule.vary) {
            var offsets = [0, 7, -4, 9, -2, 5];
            depth += offsets[i % offsets.length];
          }
          el.style.setProperty('--fly-z', depth + 'px');
          el.style.setProperty('--fly-r', (rule.r || 8) + 'px');
          if (rule.accent && rule.accent !== 'neutral') {
            el.setAttribute('data-fly-accent', rule.accent);
          }

          if (!el.querySelector(':scope > .fly3d-prism')) {
            el.appendChild(createPrismMarkup());
          }
        } else if (rule.mode === 'float') {
          el.classList.add('fly3d-float');
          el.style.setProperty('--fly-z', rule.z + 'px');
        } else if (rule.mode === 'pop') {
          el.classList.add('fly3d-pop');
          el.style.setProperty('--fly-pop-z', rule.z + 'px');
        }
      }
    }
  }

  // Pre-compute ALL layout measurements outside RAF so tick() performs ZERO layout reads!
  function rebuildGeometryCache() {
    if (!state.sceneEl || !state.stageEl) return;

    state.sceneTop = getDocumentTop(state.sceneEl);
    state.maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    var sections = state.stageEl.querySelectorAll('main section[id], .main-content section[id]');
    var secList = [];
    for (var s = 0; s < sections.length; s++) {
      var sid = sections[s].id;
      secList.push({
        id: sid,
        label: SECTION_LABELS[sid] || sid,
        top: getDocumentTop(sections[s])
      });
    }
    state.sectionOffsets = secList;

    var tracked = state.stageEl.querySelectorAll('.fly3d-block, .fly3d-float, .fly3d-pop');
    var items = [];
    for (var i = 0; i < tracked.length; i++) {
      var el = tracked[i];
      var top = getDocumentTop(el);
      var h = el.offsetHeight || 120;
      items.push({
        el: el,
        top: top,
        bottom: top + h,
        isNear: el.classList.contains('fly3d-near')
      });
    }
    state.trackedItems = items;
    state.lastCullY = -99999;

    if (state.engaged) {
      updateViewportCulling(state.scrollCur, true);
    }
  }

  // Pure arithmetic viewport culling — zero DOM layout reads!
  function updateViewportCulling(scrollY, force) {
    if (!force && Math.abs(scrollY - state.lastCullY) < 90) return;
    state.lastCullY = scrollY;

    var vh = window.innerHeight || 900;
    var margin = state.quality === 'lite' ? vh * 0.85 : vh * 1.25;
    var minY = scrollY - margin;
    var maxY = scrollY + vh + margin;

    var items = state.trackedItems;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var near = item.bottom >= minY && item.top <= maxY;
      if (near !== item.isNear) {
        item.isNear = near;
        item.el.classList.toggle('fly3d-near', near);
      }
    }
  }

  // Pure arithmetic active section detection — zero DOM layout reads!
  function detectActiveSection(scrollY) {
    var list = state.sectionOffsets;
    if (!list.length) return { id: '', label: '' };
    var focusY = scrollY + window.innerHeight * 0.36;
    var best = list[0];
    for (var i = 0; i < list.length; i++) {
      if (list[i].top <= focusY + 60) {
        best = list[i];
      }
    }
    return best;
  }

  function syncNavHighlight(sectionId) {
    if (!sectionId || sectionId === state.lastSectionId) return;
    state.lastSectionId = sectionId;
    var navLinks = document.querySelectorAll('.nav-anchor, .top-nav-list .nav-link');
    for (var i = 0; i < navLinks.length; i++) {
      var href = navLinks[i].getAttribute('href');
      if (href && href.charAt(0) === '#') {
        navLinks[i].classList.toggle('active', href === '#' + sectionId);
      }
    }
  }

  /* =========================================================================
     COCKPIT HUD CONTROLS
     ========================================================================= */

  function buildHud() {
    var hud = document.createElement('div');
    hud.className = 'fly3d-hud';
    hud.id = 'fly3d-hud';
    hud.setAttribute('role', 'region');
    hud.setAttribute('aria-label', '3D Scroll Flythrough controls');

    hud.innerHTML =
      '<span class="fly3d-hud-icon" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M12 2.5L20.5 7.25V16.75L12 21.5L3.5 16.75V7.25L12 2.5Z"/>' +
          '<path d="M12 12L20.5 7.25"/>' +
          '<path d="M12 12V21.5"/>' +
          '<path d="M12 12L3.5 7.25"/>' +
        '</svg>' +
      '</span>' +
      '<span class="fly3d-hud-label" id="fly3d-hud-label">3D Flythrough</span>' +
      '<span class="fly3d-hud-sep" aria-hidden="true"></span>' +
      '<button type="button" class="fly3d-hud-btn" id="fly3d-pin-btn" title="Pin 3D overview to inspect (Esc to exit)" aria-pressed="false">3D View</button>' +
      '<button type="button" class="fly3d-hud-btn" id="fly3d-quality-btn" title="Switch between Full 3D and Safari/Optimized Lite 3D"></button>' +
      '<button type="button" class="fly3d-hud-btn is-active" id="fly3d-toggle-btn" title="Toggle 3D scroll flythrough" aria-pressed="true">On</button>' +
      '<span class="fly3d-hud-meter" id="fly3d-hud-meter" aria-hidden="true"></span>';

    document.body.appendChild(hud);

    state.hudEl = hud;
    state.hudLabelEl = hud.querySelector('#fly3d-hud-label');
    state.hudMeterEl = hud.querySelector('#fly3d-hud-meter');
    state.hudPinBtn = hud.querySelector('#fly3d-pin-btn');
    state.hudQualityBtn = hud.querySelector('#fly3d-quality-btn');
    state.hudToggleBtn = hud.querySelector('#fly3d-toggle-btn');

    state.hudPinBtn.addEventListener('click', function () {
      if (!state.enabled) setEnabled(true);
      setPinned(!state.pinned);
    });

    state.hudQualityBtn.addEventListener('click', function () {
      setQuality(state.quality === 'lite' ? 'full' : 'lite', true);
    });

    state.hudToggleBtn.addEventListener('click', function () {
      setEnabled(!state.enabled);
    });

    applyQualityClass();
    syncHud(state.scrollCur);
  }

  function applyQualityClass() {
    document.body.classList.toggle('fly3d-lite', state.quality === 'lite');
    if (state.hudQualityBtn) {
      var isLite = state.quality === 'lite';
      state.hudQualityBtn.textContent = isLite ? 'Lite' : 'Full';
      state.hudQualityBtn.classList.toggle('is-active', isLite);
      state.hudQualityBtn.setAttribute('aria-pressed', isLite ? 'true' : 'false');
      state.hudQualityBtn.title = isLite
        ? 'Optimized Lite 3D active (fast on Safari & low-power GPUs) — click for Full 3D'
        : 'Full 3D active — click for Safari/Optimized Lite 3D';
    }
  }

  function setQuality(mode, persist) {
    var next = mode === 'lite' ? 'lite' : 'full';
    state.quality = next;
    state.slowFrameStreak = 0;
    if (persist) savePref(QUALITY_KEY, next);
    applyQualityClass();
    if (state.engaged) {
      updateViewportCulling(state.scrollCur, true);
    }
  }

  function syncHud(scrollY) {
    if (!state.hudEl) return;
    var flying = state.p > 0.04 || state.targetP > 0.5;
    state.hudEl.classList.toggle('is-flying', flying);
    state.hudEl.classList.toggle('is-pinned', state.pinned);
    state.hudEl.classList.toggle('is-disabled', !state.enabled);

    if (state.hudToggleBtn) {
      state.hudToggleBtn.textContent = state.enabled ? 'On' : 'Off';
      state.hudToggleBtn.classList.toggle('is-active', state.enabled);
      state.hudToggleBtn.setAttribute('aria-pressed', state.enabled ? 'true' : 'false');
    }

    if (state.hudPinBtn) {
      state.hudPinBtn.textContent = state.pinned ? 'Land' : '3D View';
      state.hudPinBtn.classList.toggle('is-active', state.pinned);
      state.hudPinBtn.setAttribute('aria-pressed', state.pinned ? 'true' : 'false');
    }

    var text = '3D Flythrough';
    if (!state.enabled) {
      text = '3D Flythrough · Off';
    } else if (state.pinned) {
      var secP = detectActiveSection(scrollY);
      syncNavHighlight(secP.id);
      text = secP.label ? '3D Overview · ' + secP.label : '3D Overview';
    } else if (flying) {
      var secF = detectActiveSection(scrollY);
      syncNavHighlight(secF.id);
      text = secF.label ? 'Flyover · ' + secF.label : '3D Flyover';
    }

    if (state.hudLabelEl && text !== state.lastHudText) {
      state.lastHudText = text;
      state.hudLabelEl.textContent = text;
    }
  }

  /* =========================================================================
     ENGAGE / ACTIVE / DISENGAGE LIFECYCLE (PURE GPU CLASS TRANSITIONS)
     ========================================================================= */

  function engageStage() {
    clearTimeout(state.disengageTimer);
    if (state.engaged) return;

    state.engaged = true;
    state.maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    updateViewportCulling(state.scrollCur, true);
    document.body.classList.add('fly3d-engaged');
  }

  function setExtrusionActive(nextActive) {
    if (nextActive === state.activeClass) return;
    state.activeClass = nextActive;

    if (nextActive) {
      engageStage();
      // Double-RAF guarantees Safari/WebKit commits the flat scale(0) start frame before GPU transition
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (state.activeClass && state.engaged) {
            document.body.classList.add('fly3d-active');
          }
        });
      });
    } else {
      document.body.classList.remove('fly3d-active');
    }
  }

  function disengageStage() {
    if (!state.engaged) return;
    state.engaged = false;
    state.activeClass = false;
    document.body.classList.remove('fly3d-active');
    document.body.classList.remove('fly3d-engaged');
    document.documentElement.classList.remove('fly3d-gliding');

    // Clear all inline 3D transforms so resting flat page is 100% razor-sharp native 2D
    if (state.sceneEl) {
      state.sceneEl.style.perspectiveOrigin = '';
    }
    if (state.stageEl) {
      state.stageEl.style.transform = '';
      state.stageEl.style.transformOrigin = '';
    }
    if (state.hudMeterEl) {
      state.hudMeterEl.style.transform = 'scaleX(0)';
    }

    var items = state.trackedItems;
    for (var i = 0; i < items.length; i++) {
      if (items[i].isNear) {
        items[i].isNear = false;
        items[i].el.classList.remove('fly3d-near');
      }
    }

    state.lastOriginStr = '';
    state.lastSectionId = '';
    syncNavHighlight(detectActiveSection(window.scrollY).id);
    state.lastSectionId = '';
    syncHud(window.scrollY);
  }

  function isUserHoldingScroll() {
    return state.pinned || state.touchDragging || state.scrollbarHold || state.keyHeld;
  }

  function activateFlyover() {
    if (!state.enabled || isModalOpen()) return;
    clearTimeout(state.idleTimer);
    state.targetP = 1;
    setExtrusionActive(true);
    ensureLoopRunning();
  }

  function beginLanding() {
    if (isUserHoldingScroll()) return;
    state.targetP = 0;
    setExtrusionActive(false);
    ensureLoopRunning();
  }

  function scheduleLand(delayMs) {
    clearTimeout(state.idleTimer);
    if (isUserHoldingScroll()) return;
    state.idleTimer = setTimeout(function () {
      if (!isUserHoldingScroll() && Math.abs(state.scrollTarget - state.scrollCur) <= 18) {
        beginLanding();
      }
    }, delayMs);
  }

  function setEnabled(next) {
    state.enabled = !!next;
    savePref(ENABLED_KEY, state.enabled ? '1' : '0');
    if (state.enabled && prefersReducedMotion) {
      document.body.classList.add('fly3d-force-motion');
    }
    if (!state.enabled) {
      state.pinned = false;
      state.gliding = false;
      state.scrollTarget = state.scrollCur = window.scrollY;
      document.documentElement.classList.remove('fly3d-gliding');
      clearTimeout(state.idleTimer);
      beginLanding();
    }
    syncHud(window.scrollY);
  }

  function setPinned(next) {
    state.pinned = !!next;
    if (state.pinned) {
      if (!state.enabled) setEnabled(true);
      state.scrollCur = state.scrollTarget = window.scrollY;
      activateFlyover();
    } else {
      beginLanding();
    }
    syncHud(state.scrollCur);
  }

  /* =========================================================================
     SINGLE PHASE-LOCKED RAF LOOP (SMOOTH GLIDE + ROCK-STEADY 3D CAMERA)
     ========================================================================= */

  function ensureLoopRunning() {
    if (state.rafId !== null) return;
    state.lastFrameTs = performance.now();
    state.rafId = requestAnimationFrame(tick);
  }

  function tick(now) {
    state.rafId = null;

    var rawDtMs = now - state.lastFrameTs;
    var dt = Math.min(0.05, Math.max(0.004, rawDtMs / 1000));
    state.lastFrameTs = now;

    // Auto-optimize watchdog: if Full mode sustains < 32fps while flying, drop smoothly to Lite
    if (
      state.engaged &&
      state.quality === 'full' &&
      !state.qualityAutoDowngraded &&
      rawDtMs > 32 &&
      rawDtMs < 250
    ) {
      state.slowFrameStreak++;
      if (state.slowFrameStreak >= 12) {
        state.qualityAutoDowngraded = true;
        setQuality('lite', false);
      }
    } else if (rawDtMs <= 24) {
      state.slowFrameStreak = Math.max(0, state.slowFrameStreak - 1);
    }

    // -----------------------------------------------------------------------
    // 1. SMOOTH INERTIA SCROLL GLIDE (100% PHASE-LOCKED TO CAMERA ORIGIN)
    // -----------------------------------------------------------------------
    var glideDiff = state.scrollTarget - state.scrollCur;
    if (state.gliding) {
      if (Math.abs(glideDiff) > 0.35) {
        // Silky exponential glide: responsive start, velvety coast-to-stop deceleration
        var glideAlpha = 1 - Math.exp(-dt * 7.6);
        state.scrollCur += glideDiff * glideAlpha;
        state.lastOwnScrollY = state.scrollCur;
        window.scrollTo(0, state.scrollCur);
      } else {
        state.scrollCur = state.scrollTarget;
        state.lastOwnScrollY = state.scrollCur;
        window.scrollTo(0, state.scrollCur);
        state.gliding = false;
        glideDiff = 0;
        document.documentElement.classList.remove('fly3d-gliding');
      }

      // Smoothly trigger re-zoom as the glide slows gently near its resting point
      if (
        !isUserHoldingScroll() &&
        state.targetP === 1 &&
        now - state.lastWheelTs > 150 &&
        Math.abs(glideDiff) <= 18
      ) {
        beginLanding();
      }
    } else {
      state.scrollCur = window.scrollY;
      state.scrollTarget = state.scrollCur;
      glideDiff = 0;
    }

    // Smooth monotonic glide speed (-1..+1) — zero noisy dy/dt spikes!
    var rawSpeed = clamp(glideDiff / 260, -1, 1);
    state.glideSpeedSmooth += (rawSpeed - state.glideSpeedSmooth) * Math.min(1, dt * 6.5);

    // -----------------------------------------------------------------------
    // 2. CRITICALLY DAMPED CAMERA ZOOM-OUT / RE-ZOOM SPRING
    // -----------------------------------------------------------------------
    var zoomingOut = state.targetP > state.p;
    var stiffness = zoomingOut ? 132 : 76;
    var damping = zoomingOut ? 21.5 : 17.6;

    var accel = (state.targetP - state.p) * stiffness - state.pVel * damping;
    state.pVel += accel * dt;
    state.p += state.pVel * dt;

    if (state.p < 0) {
      state.p = 0;
      if (state.pVel < 0) state.pVel = 0;
    } else if (state.p > 1.04) {
      state.p = 1.04;
    }

    var pClamped = clamp(state.p, 0, 1);

    // Smooth pointer orbit parallax (only active while flying/pinned in Full mode or pinned in Lite)
    var allowParallax = state.targetP > 0.5 && (state.quality === 'full' || state.pinned);
    var ptrTargetX = allowParallax ? state.pointerX : 0;
    var ptrTargetY = allowParallax ? state.pointerY : 0;
    state.pointerXSmooth += (ptrTargetX - state.pointerXSmooth) * Math.min(1, dt * 5.5);
    state.pointerYSmooth += (ptrTargetY - state.pointerYSmooth) * Math.min(1, dt * 5.5);

    // Check if fully landed back on plain flat website
    var settledFlat =
      !state.gliding &&
      state.targetP === 0 &&
      pClamped < 0.0025 &&
      Math.abs(state.pVel) < 0.015;

    if (settledFlat) {
      state.p = 0;
      state.pVel = 0;
      state.glideSpeedSmooth = 0;
      disengageStage();
      return;
    }

    // -----------------------------------------------------------------------
    // 3. APPLY SINGLE-PASS GPU STAGE CAMERA MATRIX (ZERO LAYOUT THRASH!)
    // -----------------------------------------------------------------------
    engageStage();
    updateViewportCulling(state.scrollCur, false);

    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var isMobile = vw < 768;
    var isLite = state.quality === 'lite';

    // Exact floating-point viewport center matched to state.scrollCur on this very frame!
    var originY = Math.max(0, state.scrollCur + vh * 0.48 - state.sceneTop);

    var gentleAlt = Math.abs(state.glideSpeedSmooth) * (isLite ? 28 : 44) * pClamped;
    var baseZoomZ = isMobile ? -185 : -250;
    var zoomZ = baseZoomZ * pClamped - gentleAlt;

    var baseScale = isMobile ? 0.125 : 0.14;
    var scaleVal = 1 - baseScale * pClamped - gentleAlt * 0.00032;

    var basePitch = isMobile ? 26 : isLite ? 35 : 38;
    var glidePitch = state.glideSpeedSmooth * (isLite ? 1.8 : 2.6) * pClamped;
    var ptrPitch = state.pointerYSmooth * (state.pinned ? -5.5 : -2.2) * pClamped;
    var pitchX = basePitch * pClamped + glidePitch + ptrPitch;

    // Keep Lite yaw negative so only bottom + right walls are ever exposed (matches 2-wall optimization!)
    var baseYaw = isMobile ? -4.5 : isLite ? -8.5 : -9.5;
    var ptrYaw = state.pointerXSmooth * (state.pinned ? (isLite ? 4.5 : 10) : (isLite ? 2.5 : 5)) * pClamped;
    var yawY = baseYaw * pClamped + ptrYaw;

    var rollZ = (isMobile ? -1.1 : -2.3) * pClamped + ptrYaw * 0.16;

    var originVal = isLite ? Math.round(originY) : originY.toFixed(1);
    var originStr = '50% ' + originVal + 'px';
    if (originStr !== state.lastOriginStr) {
      state.lastOriginStr = originStr;
      state.sceneEl.style.perspectiveOrigin = originStr;
      state.stageEl.style.transformOrigin = originStr;
    }
    state.stageEl.style.transform =
      'translate3d(0, 0, ' + zoomZ.toFixed(1) + 'px) ' +
      'rotateX(' + pitchX.toFixed(2) + 'deg) ' +
      'rotateY(' + yawY.toFixed(2) + 'deg) ' +
      'rotateZ(' + rollZ.toFixed(2) + 'deg) ' +
      'scale(' + scaleVal.toFixed(4) + ')';

    if (state.hudMeterEl) {
      state.hudMeterEl.style.transform = 'scaleX(' + pClamped.toFixed(4) + ')';
    }

    syncHud(state.scrollCur);

    var stillActive =
      state.gliding ||
      Math.abs(state.targetP - state.p) > 0.001 ||
      Math.abs(state.pVel) > 0.004 ||
      Math.abs(state.glideSpeedSmooth) > 0.008 ||
      Math.abs(ptrTargetX - state.pointerXSmooth) > 0.004 ||
      Math.abs(ptrTargetY - state.pointerYSmooth) > 0.004 ||
      state.targetP > 0;

    if (stillActive) {
      state.rafId = requestAnimationFrame(tick);
    }
  }

  /* =========================================================================
     GLIDE HELPERS FOR ANCHOR NAVIGATION & KEYBOARD SCROLL
     ========================================================================= */

  function glideTo(targetY) {
    state.maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (!state.gliding) {
      state.scrollCur = window.scrollY;
    }
    state.scrollTarget = clamp(targetY, 0, state.maxScroll);
    state.gliding = true;
    state.lastWheelTs = performance.now();
    document.documentElement.classList.add('fly3d-gliding');
    activateFlyover();
  }

  /* =========================================================================
     EVENT BINDINGS
     ========================================================================= */

  function bindEvents() {
    state.scrollCur = state.scrollTarget = window.scrollY;

    // 1. Desktop Wheel / Trackpad Smooth Inertia Glider (non-passive to phase-lock scroll & 3D camera!)
    window.addEventListener(
      'wheel',
      function (evt) {
        if (!state.enabled || isModalOpen()) return;
        if (evt.ctrlKey || evt.metaKey) return; // never block browser pinch-to-zoom!
        if (Math.abs(evt.deltaY) < 0.5) return;
        if (Math.abs(evt.deltaX) > Math.abs(evt.deltaY) * 1.45) return; // horizontal swipe
        if (isInsideScrollableSubcontainer(evt.target)) return;

        // Normalize across pixel / line / page wheel modes
        var dy = evt.deltaY;
        if (evt.deltaMode === 1) {
          dy *= 34;
        } else if (evt.deltaMode === 2) {
          dy *= window.innerHeight * 0.85;
        }

        // Refresh maxScroll cleanly if starting a new glide
        if (!state.gliding) {
          state.maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          state.scrollCur = window.scrollY;
          state.scrollTarget = state.scrollCur;
        }

        // Allow native boundary bounce if already pinned right at top/bottom edge and not flying
        var atTop = state.scrollTarget <= 0.5 && dy < 0;
        var atBot = state.scrollTarget >= state.maxScroll - 0.5 && dy > 0;
        if ((atTop || atBot) && !state.engaged && !state.gliding) return;

        evt.preventDefault();

        // Give stepped mouse wheels & trackpad flicks a smooth, extra gliding carry
        var glideBoost = Math.abs(dy) >= 36 ? 1.32 : 1.18;
        state.scrollTarget = clamp(state.scrollTarget + dy * glideBoost, 0, state.maxScroll);
        state.gliding = true;
        state.lastWheelTs = performance.now();
        document.documentElement.classList.add('fly3d-gliding');

        activateFlyover();
      },
      { passive: false }
    );

    // 2. Fallback scroll listener (handles touch momentum, scrollbar drag, programmatic jumps)
    window.addEventListener(
      'scroll',
      function () {
        var y = window.scrollY;
        // Ignore scroll events triggered by our own phase-locked RAF scrollTo()
        if (state.gliding && Math.abs(y - state.lastOwnScrollY) < 3) {
          return;
        }

        // External scroll (scrollbar drag, touch, browser find-in-page, etc.) — sync immediately!
        if (state.gliding && Math.abs(y - state.lastOwnScrollY) >= 3) {
          state.gliding = false;
          document.documentElement.classList.remove('fly3d-gliding');
        }

        var delta = Math.abs(y - state.scrollCur);
        state.scrollCur = y;
        state.scrollTarget = y;

        if (!state.enabled || isModalOpen() || delta < 1) return;

        activateFlyover();
        scheduleLand(300);
      },
      { passive: true }
    );

    // 3. Smooth 3D flyover on in-page anchor navigation clicks (#built, #trajectory, #contact, etc.)
    document.addEventListener('click', function (evt) {
      if (!state.enabled || isModalOpen()) return;
      var link = evt.target && evt.target.closest ? evt.target.closest('a[href^="#"]') : null;
      if (!link) return;
      var href = link.getAttribute('href');
      if (!href || href.length < 2) return;
      var targetEl = document.getElementById(href.slice(1));
      if (!targetEl) return;

      evt.preventDefault();
      var targetY = Math.max(0, getDocumentTop(targetEl) - 68);
      if (history && history.replaceState) {
        try {
          history.replaceState(null, '', href);
        } catch (e) {}
      }
      glideTo(targetY);
    });

    // 4. Touch drag detection (native iOS/Android inertia + stay in 3D while finger is down)
    window.addEventListener(
      'touchstart',
      function (evt) {
        if (!state.enabled || isModalOpen() || !evt.touches || !evt.touches.length) return;
        if (isInsideScrollableSubcontainer(evt.target)) return;
        state.touchActive = true;
        state.touchDragging = false;
        state.touchStartY = evt.touches[0].clientY;
        state.gliding = false;
        document.documentElement.classList.remove('fly3d-gliding');
      },
      { passive: true }
    );

    window.addEventListener(
      'touchmove',
      function (evt) {
        if (!state.touchActive || !evt.touches || !evt.touches.length) return;
        var dy = Math.abs(evt.touches[0].clientY - state.touchStartY);
        if (dy > 8) {
          state.touchDragging = true;
          activateFlyover();
        }
      },
      { passive: true }
    );

    function onTouchEnd() {
      if (!state.touchActive) return;
      state.touchActive = false;
      var wasDragging = state.touchDragging;
      state.touchDragging = false;
      if (wasDragging && !state.pinned) {
        scheduleLand(280);
      }
    }

    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    // 5. Native scrollbar drag hold
    window.addEventListener(
      'pointerdown',
      function (evt) {
        if (!state.enabled) return;
        if (evt.clientX >= window.innerWidth - 22) {
          state.scrollbarHold = true;
          state.gliding = false;
          document.documentElement.classList.remove('fly3d-gliding');
          clearTimeout(state.idleTimer);
        }
      },
      { passive: true }
    );

    function onPointerRelease() {
      if (!state.scrollbarHold) return;
      state.scrollbarHold = false;
      if (!state.pinned) {
        scheduleLand(240);
      }
    }

    window.addEventListener('pointerup', onPointerRelease, { passive: true });
    window.addEventListener('pointercancel', onPointerRelease, { passive: true });

    // 6. Smooth gliding keyboard navigation + Escape to land pinned 3D view
    window.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape' && state.pinned) {
        setPinned(false);
        return;
      }
      if (!state.enabled || isModalOpen()) return;
      if (evt.metaKey || evt.ctrlKey || evt.altKey) return;
      var tag = evt.target && evt.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (evt.target && evt.target.isContentEditable)) {
        return;
      }

      var spec = SCROLL_KEYS[evt.key] !== undefined ? SCROLL_KEYS[evt.key] : SCROLL_KEYS[evt.code];
      if (spec === undefined) return;

      evt.preventDefault();
      state.keyHeld = true;
      var base = state.gliding ? state.scrollTarget : window.scrollY;
      var nextY = base;
      if (spec === 'home') {
        nextY = 0;
      } else if (spec === 'end') {
        nextY = document.documentElement.scrollHeight;
      } else if (Math.abs(spec) <= 1) {
        nextY = base + window.innerHeight * spec * (evt.shiftKey && (evt.key === ' ' || evt.code === 'Space') ? -1 : 1);
      } else {
        nextY = base + spec;
      }
      glideTo(nextY);
    });

    window.addEventListener('keyup', function (evt) {
      if (!state.keyHeld) return;
      if (SCROLL_KEYS[evt.key] !== undefined || SCROLL_KEYS[evt.code] !== undefined) {
        state.keyHeld = false;
        if (!state.pinned) {
          scheduleLand(240);
        }
      }
    });

    // 7. Gentle mouse orbit parallax while flying or pinned
    window.addEventListener(
      'pointermove',
      function (evt) {
        if (!state.engaged && !state.pinned) return;
        state.pointerX = clamp((evt.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
        state.pointerY = clamp((evt.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1);
        if (state.pinned) {
          ensureLoopRunning();
        }
      },
      { passive: true }
    );

    // 8. Re-cache geometry on resize (never inside RAF!)
    window.addEventListener(
      'resize',
      function () {
        clearTimeout(state.refreshTimer);
        state.refreshTimer = setTimeout(rebuildGeometryCache, 120);
      },
      { passive: true }
    );

    // 9. Watch dynamic content updates (language switcher, range filters, MCP demo load)
    if (window.MutationObserver && state.stageEl) {
      state.observer = new MutationObserver(function () {
        clearTimeout(state.refreshTimer);
        state.refreshTimer = setTimeout(function () {
          decorateElements();
          rebuildGeometryCache();
        }, 160);
      });
      state.observer.observe(state.stageEl, { childList: true, subtree: true });
    }
  }

  /* =========================================================================
     BOOTSTRAP & PUBLIC API
     ========================================================================= */

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    state.enabled = loadEnabledPref();
    state.quality = loadQualityPref();

    if (!wrapPageIntoStage()) return;

    decorateElements();
    rebuildGeometryCache();
    buildHud();
    bindEvents();
  }

  window.Flythrough3D = {
    init: init,
    refresh: function () {
      decorateElements();
      rebuildGeometryCache();
    },
    setEnabled: setEnabled,
    setPinned: setPinned,
    setQuality: function (mode) {
      setQuality(mode, true);
    },
    glideTo: glideTo,
    getState: function () {
      return {
        enabled: state.enabled,
        quality: state.quality,
        isSafari: isSafariBrowser,
        pinned: state.pinned,
        engaged: state.engaged,
        gliding: state.gliding,
        progress: state.p
      };
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
