/**
 * 3D Page Flythrough Engine (Experimental)
 *
 * When the user scrolls, smoothly zooms out onto an architectural 3D flyover
 * overview where website elements protrude vertically off a blueprint canvas
 * plate as extruded 3D blocks. When the user lets go (scroll settles and no
 * touch/key/scrollbar drag is held), smoothly re-zooms back into the crisp
 * flat website with zero residual transforms.
 *
 * Works across both Overview Mode (index.html) and CV Mode (cv.html).
 */

(function () {
  'use strict';

  var STORAGE_KEY = 'flythrough_3d_enabled_v1';
  var prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Element elevation map: [selector, heightPx, accentTone, cornerInsetPx, mode]
  // mode: 'block' (solid extruded prism) | 'float' (lifted frameless element) | 'pop' (nested micro-relief)
  var ELEVATION_RULES = [
    // Overview Mode (index.html) — Major towers & panels
    { sel: '.telemetry-panel', z: 66, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.featured-case-wide', z: 62, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.ai-console-card', z: 58, accent: 'green', r: 10, mode: 'block' },
    { sel: '.mcp-host-wrap', z: 56, accent: 'blue', r: 10, mode: 'block' },
    { sel: '.data-card', z: 50, accent: 'blue', r: 10, mode: 'block' },
    { sel: '.contact-form-card', z: 48, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.principles-list', z: 44, accent: 'neutral', r: 10, mode: 'block' },
    { sel: '.learning-list', z: 44, accent: 'blue', r: 10, mode: 'block' },
    { sel: '.built-card', z: 38, accent: 'neutral', r: 9, mode: 'block', vary: true },
    { sel: '.spec-card', z: 34, accent: 'neutral', r: 9, mode: 'block', vary: true },
    { sel: '.direct-links-box', z: 34, accent: 'amber', r: 9, mode: 'block' },
    { sel: '.hero-copy', z: 36, accent: 'neutral', r: 0, mode: 'float' },
    { sel: '.section-head', z: 24, accent: 'neutral', r: 0, mode: 'float' },
    { sel: '.hero-actions .btn', z: 18, accent: 'amber', r: 0, mode: 'pop' },
    { sel: '.kpi-cell', z: 12, accent: 'amber', r: 0, mode: 'pop' },
    { sel: '.site-footer', z: 22, accent: 'neutral', r: 6, mode: 'block' },

    // CV Mode (cv.html)
    { sel: '.sidebar-header', z: 54, accent: 'amber', r: 10, mode: 'block' },
    { sel: '.metric-card', z: 28, accent: 'amber', r: 8, mode: 'block', vary: true },
    { sel: '.card-item', z: 46, accent: 'blue', r: 10, mode: 'block', vary: true },
    { sel: '.sticky-section-header', z: 28, accent: 'neutral', r: 0, mode: 'float' },
    { sel: '.resume-download-btn', z: 16, accent: 'amber', r: 0, mode: 'pop' }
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
    ArrowDown: true,
    ArrowUp: true,
    PageDown: true,
    PageUp: true,
    Space: true,
    ' ': true,
    Home: true,
    End: true
  };

  var state = {
    initialized: false,
    enabled: !prefersReducedMotion,
    pinned: false,
    engaged: false,

    // Physics values (0 = plain flat website, 1 = full 3D flyover overview)
    p: 0,
    pVel: 0,
    targetP: 0,

    // Scroll kinematics
    lastScrollY: 0,
    lastScrollTs: 0,
    velRaw: 0,
    velSmooth: 0,
    extraAltSmooth: 0,

    // Pointer parallax (normalized -1..1)
    pointerX: 0,
    pointerY: 0,
    pointerXSmooth: 0,
    pointerYSmooth: 0,

    // Active hold states ("user hasn't let go yet")
    touchActive: false,
    touchDragging: false,
    touchStartY: 0,
    scrollbarHold: false,
    keyHeld: false,
    idleTimer: null,

    // Cached geometry
    sceneTop: 0,
    rafId: null,
    lastFrameTs: 0,
    lastSectionId: '',

    // DOM refs
    sceneEl: null,
    stageEl: null,
    backdropEl: null,
    hudEl: null,
    hudLabelEl: null,
    hudPinBtn: null,
    hudToggleBtn: null,
    observer: null,
    refreshTimer: null
  };

  /* =========================================================================
     HELPERS
     ========================================================================= */

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function loadEnabledPref() {
    try {
      var saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch (e) {}
    return !prefersReducedMotion;
  }

  function saveEnabledPref(val) {
    try {
      sessionStorage.setItem(STORAGE_KEY, val ? '1' : '0');
    } catch (e) {}
  }

  function isModalOpen() {
    var searchBackdrop = document.getElementById('search-backdrop');
    if (searchBackdrop && !searchBackdrop.hidden) return true;
    return false;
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

  function detectActiveSectionId() {
    var sections = document.querySelectorAll('main section[id], .main-content section[id]');
    if (!sections.length) return '';
    // Use un-transformed layout offsets so 3D perspective zoom-out never skews active section detection
    var focusY = window.scrollY + window.innerHeight * 0.36;
    var bestId = sections[0].id;
    for (var i = 0; i < sections.length; i++) {
      var top = getDocumentTop(sections[i]);
      if (top <= focusY + 60) {
        bestId = sections[i].id;
      }
    }
    return bestId;
  }

  function detectActiveSectionName() {
    var id = detectActiveSectionId();
    return SECTION_LABELS[id] || id;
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
     DOM WRAPPING & 3D EXTRUSION PRISM INJECTION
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

    // Create studio atmosphere backdrop behind the scene
    var backdrop = document.createElement('div');
    backdrop.className = 'fly3d-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    body.insertBefore(backdrop, body.firstChild);

    // Create 3D scene & stage wrappers
    var scene = document.createElement('div');
    scene.className = 'fly3d-scene';
    scene.id = 'fly3d-scene';

    var stage = document.createElement('div');
    stage.className = 'fly3d-stage';
    stage.id = 'fly3d-stage';

    // Create the physical architectural canvas baseplate underneath the page
    var plate = document.createElement('div');
    plate.className = 'fly3d-canvas-plate';
    plate.setAttribute('aria-hidden', 'true');
    plate.innerHTML =
      '<span class="fly3d-plate-grid"></span>' +
      '<span class="fly3d-plate-wall fly3d-plate-wall-bottom"></span>' +
      '<span class="fly3d-plate-wall fly3d-plate-wall-right"></span>' +
      '<span class="fly3d-plate-wall fly3d-plate-wall-left"></span>' +
      '<span class="fly3d-plate-shadow"></span>';

    stage.appendChild(plate);

    // Insert scene right where the first target currently sits
    var first = targets[0];
    first.parentNode.insertBefore(scene, first);
    for (var i = 0; i < targets.length; i++) {
      stage.appendChild(targets[i]);
    }
    scene.appendChild(stage);

    state.backdropEl = backdrop;
    state.sceneEl = scene;
    state.stageEl = stage;

    updateCachedGeometry();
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
            // Subtle architectural height rhythm across sibling cards
            var offsets = [0, 8, -4, 10, -2, 6];
            depth += offsets[i % offsets.length];
          }
          el.style.setProperty('--fly-z', depth + 'px');
          el.style.setProperty('--fly-r', (rule.r || 8) + 'px');
          if (rule.accent && rule.accent !== 'neutral') {
            el.setAttribute('data-fly-accent', rule.accent);
          }

          // Inject extruded 3D prism faces (zero layout impact)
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

  function updateCachedGeometry() {
    if (!state.sceneEl) return;
    var rect = state.sceneEl.getBoundingClientRect();
    state.sceneTop = rect.top + window.scrollY;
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
      '<button type="button" class="fly3d-hud-btn is-active" id="fly3d-toggle-btn" title="Toggle 3D scroll flythrough" aria-pressed="true">On</button>' +
      '<span class="fly3d-hud-meter" aria-hidden="true"></span>';

    document.body.appendChild(hud);

    state.hudEl = hud;
    state.hudLabelEl = hud.querySelector('#fly3d-hud-label');
    state.hudPinBtn = hud.querySelector('#fly3d-pin-btn');
    state.hudToggleBtn = hud.querySelector('#fly3d-toggle-btn');

    state.hudPinBtn.addEventListener('click', function () {
      if (!state.enabled) {
        setEnabled(true);
      }
      setPinned(!state.pinned);
    });

    state.hudToggleBtn.addEventListener('click', function () {
      setEnabled(!state.enabled);
    });

    syncHud();
  }

  function syncHud() {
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

    if (state.hudLabelEl) {
      if (!state.enabled) {
        state.hudLabelEl.textContent = '3D Flythrough · Off';
      } else if (state.pinned) {
        var secIdP = detectActiveSectionId();
        var secP = SECTION_LABELS[secIdP] || secIdP;
        syncNavHighlight(secIdP);
        state.hudLabelEl.textContent = secP ? '3D Overview · ' + secP : '3D Overview';
      } else if (flying) {
        var secIdF = detectActiveSectionId();
        var secF = SECTION_LABELS[secIdF] || secIdF;
        syncNavHighlight(secIdF);
        state.hudLabelEl.textContent = secF ? 'Flyover · ' + secF : '3D Flyover';
      } else {
        state.hudLabelEl.textContent = '3D Flythrough';
      }
    }
  }

  /* =========================================================================
     FLYOVER TRIGGERING & "LET GO" SETTLE LOGIC
     ========================================================================= */

  function isUserHoldingScroll() {
    return state.pinned || state.touchDragging || state.scrollbarHold || state.keyHeld;
  }

  function scheduleLand(delayMs) {
    clearTimeout(state.idleTimer);
    if (isUserHoldingScroll()) return;
    state.idleTimer = setTimeout(function () {
      if (!isUserHoldingScroll()) {
        state.targetP = 0;
        ensureLoopRunning();
      }
    }, delayMs);
  }

  function triggerFlyover(settleDelayMs) {
    if (!state.enabled || isModalOpen()) return;
    state.targetP = 1;
    ensureLoopRunning();
    scheduleLand(settleDelayMs || 340);
  }

  function setEnabled(next) {
    state.enabled = !!next;
    saveEnabledPref(state.enabled);
    if (state.enabled && prefersReducedMotion) {
      document.body.classList.add('fly3d-force-motion');
    }
    if (!state.enabled) {
      state.pinned = false;
      state.targetP = 0;
      clearTimeout(state.idleTimer);
      ensureLoopRunning();
    }
    syncHud();
  }

  function setPinned(next) {
    state.pinned = !!next;
    if (state.pinned) {
      if (!state.enabled) setEnabled(true);
      clearTimeout(state.idleTimer);
      state.targetP = 1;
      ensureLoopRunning();
    } else {
      state.targetP = 0;
      ensureLoopRunning();
    }
    syncHud();
  }

  /* =========================================================================
     ANIMATION LOOP (SPRING PHYSICS + VIEWPORT-CENTERED 3D CAMERA)
     ========================================================================= */

  function engageStage() {
    if (state.engaged) return;
    state.engaged = true;
    document.body.classList.add('fly3d-engaged');
    updateCachedGeometry();
  }

  function disengageStage() {
    if (!state.engaged) return;
    state.engaged = false;
    document.body.classList.remove('fly3d-engaged');

    // Cleanly remove ALL inline transforms & perspective so plain flat website is razor sharp
    if (state.sceneEl) {
      state.sceneEl.style.perspective = '';
      state.sceneEl.style.perspectiveOrigin = '';
    }
    if (state.stageEl) {
      state.stageEl.style.transform = '';
      state.stageEl.style.transformOrigin = '';
    }
    document.documentElement.style.setProperty('--fly3d-p', '0');
    state.lastSectionId = '';
    syncNavHighlight(detectActiveSectionId());
    state.lastSectionId = '';
    syncHud();
  }

  function ensureLoopRunning() {
    if (state.rafId !== null) return;
    state.lastFrameTs = performance.now();
    state.rafId = requestAnimationFrame(tick);
  }

  function tick(now) {
    state.rafId = null;

    var dt = Math.min(0.05, Math.max(0.004, (now - state.lastFrameTs) / 1000));
    state.lastFrameTs = now;

    // Decay instantaneous scroll velocity smoothly toward 0 when scroll events pause
    if (now - state.lastScrollTs > 70) {
      state.velRaw *= Math.pow(0.001, dt);
      if (Math.abs(state.velRaw) < 0.01) state.velRaw = 0;
    }
    state.velSmooth += (state.velRaw - state.velSmooth) * Math.min(1, dt * 11);

    // Critically damped spring for flyover zoom-out (snappy) vs re-zoom landing (silky)
    var zoomingOut = state.targetP > state.p;
    var stiffness = zoomingOut ? 145 : 74;
    var damping = zoomingOut ? 22 : 17.2;

    var accel = (state.targetP - state.p) * stiffness - state.pVel * damping;
    state.pVel += accel * dt;
    state.p += state.pVel * dt;

    if (state.p < 0) {
      state.p = 0;
      if (state.pVel < 0) state.pVel = 0;
    } else if (state.p > 1.06) {
      state.p = 1.06;
    }

    var pClamped = clamp(state.p, 0, 1);

    // Smooth pointer parallax for subtle interactive inspection
    var ptrTargetX = state.targetP > 0.5 ? state.pointerX : 0;
    var ptrTargetY = state.targetP > 0.5 ? state.pointerY : 0;
    state.pointerXSmooth += (ptrTargetX - state.pointerXSmooth) * Math.min(1, dt * 6);
    state.pointerYSmooth += (ptrTargetY - state.pointerYSmooth) * Math.min(1, dt * 6);

    // Velocity-based extra altitude (scrolling faster pulls camera slightly higher for wide vista)
    var targetExtraAlt = Math.min(110, Math.abs(state.velSmooth) * 44) * pClamped;
    state.extraAltSmooth += (targetExtraAlt - state.extraAltSmooth) * Math.min(1, dt * 8);

    // Check if settled back onto the plain flat website
    var settledFlat =
      state.targetP === 0 &&
      pClamped < 0.0025 &&
      Math.abs(state.pVel) < 0.015;

    if (settledFlat) {
      state.p = 0;
      state.pVel = 0;
      state.velRaw = 0;
      state.velSmooth = 0;
      state.extraAltSmooth = 0;
      disengageStage();
      return;
    }

    // Actively engaged in 3D flyover
    engageStage();

    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var isMobile = vw < 768;

    // Anchor perspective & transform-origin to exact vertical center of current viewport!
    var originY = Math.max(0, window.scrollY + vh * 0.48 - state.sceneTop);

    // Dynamic camera parameters
    var persp = Math.round(1700 - 260 * pClamped);
    var baseZoomZ = isMobile ? -190 : -260;
    var zoomZ = baseZoomZ * pClamped - state.extraAltSmooth;
    var baseScale = isMobile ? 0.13 : 0.145;
    var scaleVal = 1 - baseScale * pClamped - state.extraAltSmooth * 0.00042;

    var basePitch = isMobile ? 27 : 39;
    var velPitch = clamp(state.velSmooth * 3.4, -6.5, 8.5) * pClamped;
    var ptrPitch = state.pointerYSmooth * (state.pinned ? -6 : -3) * pClamped;
    var pitchX = basePitch * pClamped + velPitch + ptrPitch;

    var baseYaw = isMobile ? -4.5 : -9.5;
    var ptrYaw = state.pointerXSmooth * (state.pinned ? 11 : 5.5) * pClamped;
    var yawY = baseYaw * pClamped + ptrYaw;

    var rollZ = (isMobile ? -1.2 : -2.6) * pClamped + ptrYaw * 0.18;

    // Apply GPU-composited transforms
    state.sceneEl.style.perspective = persp + 'px';
    state.sceneEl.style.perspectiveOrigin = '50% ' + originY.toFixed(1) + 'px';

    state.stageEl.style.transformOrigin = '50% ' + originY.toFixed(1) + 'px';
    state.stageEl.style.transform =
      'translate3d(0, 0, ' + zoomZ.toFixed(1) + 'px) ' +
      'rotateX(' + pitchX.toFixed(2) + 'deg) ' +
      'rotateY(' + yawY.toFixed(2) + 'deg) ' +
      'rotateZ(' + rollZ.toFixed(2) + 'deg) ' +
      'scale(' + scaleVal.toFixed(4) + ')';

    document.documentElement.style.setProperty('--fly3d-p', pClamped.toFixed(4));

    // Keep HUD telemetry fresh during flyover
    syncHud();

    // Keep animating while transitioning, flying, or pinned with motion
    var stillMoving =
      Math.abs(state.targetP - state.p) > 0.001 ||
      Math.abs(state.pVel) > 0.004 ||
      Math.abs(state.velSmooth) > 0.015 ||
      Math.abs(state.extraAltSmooth) > 0.4 ||
      Math.abs(ptrTargetX - state.pointerXSmooth) > 0.005 ||
      Math.abs(ptrTargetY - state.pointerYSmooth) > 0.005 ||
      state.targetP > 0;

    if (stillMoving) {
      state.rafId = requestAnimationFrame(tick);
    }
  }

  /* =========================================================================
     INPUT & EVENT BINDINGS
     ========================================================================= */

  function bindEvents() {
    state.lastScrollY = window.scrollY;
    state.lastScrollTs = performance.now();

    // 1. Primary scroll listener (captures wheel, trackpad inertia, scrollbar drag, touch momentum, anchor jumps)
    window.addEventListener(
      'scroll',
      function () {
        var now = performance.now();
        var y = window.scrollY;
        var dy = y - state.lastScrollY;
        var dtMs = Math.max(8, now - state.lastScrollTs);

        state.lastScrollY = y;
        state.lastScrollTs = now;

        if (!state.enabled || isModalOpen()) return;

        // Ignore sub-pixel scroll jitter
        if (Math.abs(dy) < 0.5) return;

        state.velRaw = clamp(dy / dtMs, -3.5, 3.5);
        triggerFlyover(340);
      },
      { passive: true }
    );

    // 2. Wheel listener — instant response on first tick (even before scroll paint)
    window.addEventListener(
      'wheel',
      function (evt) {
        if (!state.enabled || isModalOpen()) return;
        if (Math.abs(evt.deltaY) < 2) return;
        if (isInsideScrollableSubcontainer(evt.target)) return;

        // Only engage if page actually has room to scroll in that direction (or already flying)
        var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        var atTop = window.scrollY <= 1 && evt.deltaY < 0;
        var atBot = window.scrollY >= maxScroll - 1 && evt.deltaY > 0;
        if ((atTop || atBot) && !state.engaged) return;

        triggerFlyover(360);
      },
      { passive: true }
    );

    // 3. Touch drag detection — stay in 3D flyover while finger is held on screen; re-zoom when released!
    window.addEventListener(
      'touchstart',
      function (evt) {
        if (!state.enabled || isModalOpen() || !evt.touches || !evt.touches.length) return;
        if (isInsideScrollableSubcontainer(evt.target)) return;
        state.touchActive = true;
        state.touchDragging = false;
        state.touchStartY = evt.touches[0].clientY;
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
          clearTimeout(state.idleTimer);
          state.targetP = 1;
          ensureLoopRunning();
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
        scheduleLand(300);
      }
    }

    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    // 4. Native scrollbar drag detection — keep 3D flyover open while dragging scrollbar thumb
    window.addEventListener(
      'pointerdown',
      function (evt) {
        if (!state.enabled) return;
        // Click near right viewport scrollbar gutter
        if (evt.clientX >= window.innerWidth - 22) {
          state.scrollbarHold = true;
          clearTimeout(state.idleTimer);
        }
      },
      { passive: true }
    );

    function onPointerRelease() {
      if (!state.scrollbarHold) return;
      state.scrollbarHold = false;
      if (!state.pinned) {
        scheduleLand(260);
      }
    }

    window.addEventListener('pointerup', onPointerRelease, { passive: true });
    window.addEventListener('pointercancel', onPointerRelease, { passive: true });

    // 5. Keyboard scroll hold & Escape to land pinned 3D overview
    window.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape' && state.pinned) {
        setPinned(false);
        return;
      }
      if (!state.enabled || isModalOpen()) return;
      var tag = evt.target && evt.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (evt.target && evt.target.isContentEditable)) {
        return;
      }
      if (SCROLL_KEYS[evt.key] || SCROLL_KEYS[evt.code]) {
        state.keyHeld = true;
        clearTimeout(state.idleTimer);
        triggerFlyover(360);
      }
    });

    window.addEventListener('keyup', function (evt) {
      if (!state.keyHeld) return;
      if (SCROLL_KEYS[evt.key] || SCROLL_KEYS[evt.code]) {
        state.keyHeld = false;
        if (!state.pinned) {
          scheduleLand(280);
        }
      }
    });

    // 6. Subtle pointer parallax for 3D depth perception while flying or pinned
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

    // 7. Re-measure stage geometry on resize
    window.addEventListener(
      'resize',
      function () {
        updateCachedGeometry();
      },
      { passive: true }
    );

    // 8. Watch dynamic re-renders (language switcher, range filters, MCP widget init)
    if (window.MutationObserver && state.stageEl) {
      state.observer = new MutationObserver(function () {
        clearTimeout(state.refreshTimer);
        state.refreshTimer = setTimeout(function () {
          decorateElements();
          updateCachedGeometry();
        }, 120);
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

    if (!wrapPageIntoStage()) return;

    decorateElements();
    buildHud();
    bindEvents();
  }

  window.Flythrough3D = {
    init: init,
    refresh: decorateElements,
    setEnabled: setEnabled,
    setPinned: setPinned,
    getState: function () {
      return {
        enabled: state.enabled,
        pinned: state.pinned,
        engaged: state.engaged,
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
