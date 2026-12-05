/**
 * Agentic Build — Multi-Agent (2–3 Concurrent Agents) Live-Assembled Website Choreography
 *
 * Three specialist AI agents collaborate simultaneously to assemble, select,
 * code, and summon sections and components on the fly as the visitor views
 * and scrolls through the Overview page:
 *   • Agent A (Amber)      — architect   : headlines, core layout, primary cards
 *   • Agent B (Periwinkle) — ui-agent    : parallel grids, panels, interactive UI
 *   • Agent C (Emerald)    — data-agent  : telemetry, SVG charts, bindings & MCP
 *
 * Performance & Reliability Guarantees:
 * - Strict Read-Then-Write batched RAF loop (zero forced synchronous layout thrash)
 * - On-demand RAF loop (automatically sleeps at 0% CPU when agents are idle)
 * - Token-owned async cancellation (every cancelled wait resolves immediately —
 *   zero promise leaks, zero queue deadlocks across unlimited rapid replays)
 * - Web Animations API click ripples (zero offsetWidth forced reflow)
 * - Zero layout shift + prefers-reduced-motion compliance
 */

(function () {
  'use strict';

  var prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SECTION_ORDER = [
    'overview',
    'built',
    'focus',
    'trajectory',
    'mcp-server',
    'off-duty',
    'contact',
    'footer'
  ];

  var AGENT_IDS = ['a', 'b', 'c'];

  var AGENT_META = {
    a: { name: 'ai-architect', colorVar: '--ab-cursor-a', anchorX: 0.22, anchorY: 0.28, showDims: true },
    b: { name: 'ai-ui-agent', colorVar: '--ab-cursor-b', anchorX: 0.72, anchorY: 0.26, showDims: true },
    c: { name: 'ai-data-agent', colorVar: '--ab-cursor-c', anchorX: 0.48, anchorY: 0.64, showDims: false }
  };

  var state = {
    initialized: false,
    enabled: !prefersReducedMotion,
    instantMode: false,
    replayingToTop: false,
    runToken: 0,
    activeQueueToken: 0, // token that currently owns processQueue()
    sectionsState: {}, // sectionId -> 'pending' | 'building' | 'built'
    activeQueue: [],
    builtSectionsCount: 0,
    activeAgents: { a: false, b: false, c: false },
    pendingWaits: new Set(), // { id, resolve }
    fireTimers: new Set(),   // timeout IDs
    streamCleanups: new Set(),
    rafId: null,
    lastFrameTs: 0,
    idleTimer: null,
    hudResetTimer: null
  };

  // Live animated overlay DOM references
  var overlay = {
    root: null,
    agents: {}, // id -> { cursor, svg, pulse, pill, selBox, selTag, selDims }
    hud: null,
    hudDots: {},
    hudText: null,
    hudCount: null,
    hudProgress: null,
    hudInstantBtn: null,
    hudReplayBtn: null
  };

  // Independent spring/lerp physics & live selection frame state per agent
  function createAgentMotion(x, y) {
    return {
      x: x,
      y: y,
      z: 0,
      tx: x,
      ty: y,
      tz: 0,
      visible: false,
      lastX: -9999,
      lastY: -9999,
      lastZ: -9999,
      sel: {
        x: 0,
        y: 0,
        z: 0,
        tz: 0,
        w: 0,
        h: 0,
        lastX: -9999,
        lastY: -9999,
        lastZ: -9999,
        lastW: -1,
        lastH: -1,
        lastDims: '',
        lastFlipped: false,
        visible: false,
        targetEl: null,
        cachedBox: null,
        cachedTs: 0,
        snapped: false,
        streamingCaret: false
      }
    };
  }

  var motion = {
    a: createAgentMotion(110, 120),
    b: createAgentMotion(640, 160),
    c: createAgentMotion(420, 340)
  };

  /* =========================================================================
     DEADLOCK-FREE TIMERS & CANCELLABLE ASYNC HELPERS
     ========================================================================= */
  function wait(ms, token) {
    if (token !== undefined && token !== state.runToken) {
      return Promise.resolve(false);
    }
    return new Promise(function (resolve) {
      var entry = { id: null, resolve: resolve };
      entry.id = setTimeout(function () {
        state.pendingWaits.delete(entry);
        resolve(token === undefined || token === state.runToken);
      }, ms);
      state.pendingWaits.add(entry);
    });
  }

  function scheduleTimer(fn, ms) {
    var id = setTimeout(function () {
      state.fireTimers.delete(id);
      fn();
    }, ms);
    state.fireTimers.add(id);
    return id;
  }

  function cancelAllStreams() {
    state.streamCleanups.forEach(function (fn) {
      try { fn(); } catch (e) {}
    });
    state.streamCleanups.clear();
  }

  function cancelAllPending() {
    // 1. Resolve all awaiting waits immediately with `false` so old async lanes exit cleanly
    var waits = Array.from(state.pendingWaits);
    state.pendingWaits.clear();
    waits.forEach(function (entry) {
      clearTimeout(entry.id);
      try { entry.resolve(false); } catch (e) {}
    });

    // 2. Clear all fire-and-forget timers
    state.fireTimers.forEach(function (id) {
      clearTimeout(id);
    });
    state.fireTimers.clear();

    // 3. Restore any mid-stream heading texts cleanly
    cancelAllStreams();

    clearTimeout(state.idleTimer);
    clearTimeout(state.hudResetTimer);
    state.idleTimer = null;
    state.hudResetTimer = null;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function getSectionElement(sectionId) {
    if (sectionId === 'footer') return document.querySelector('.site-footer');
    return document.getElementById(sectionId);
  }

  function getStageContainer() {
    return overlay.stageEl || document.getElementById('fly3d-stage') || null;
  }

  // Computes layout-accurate box in stage-local coordinates (immune to 3D perspective distortion!)
  function getStageBox(el) {
    if (!el) return null;
    var stage = getStageContainer();
    if (stage && stage.contains(el)) {
      var left = 0;
      var top = 0;
      var cur = el;
      while (cur && cur !== stage && cur !== document.body && cur !== document.documentElement) {
        left += cur.offsetLeft || 0;
        top += cur.offsetTop || 0;
        cur = cur.offsetParent;
      }
      var w = el.offsetWidth || 0;
      var h = el.offsetHeight || 0;
      var stageTop = stage.offsetTop || 0;
      var viewTop = stageTop + top - window.scrollY;
      return {
        left: left,
        top: top,
        width: w,
        height: h,
        bottom: top + h,
        viewTop: viewTop,
        viewBottom: viewTop + h,
        inStage: true
      };
    }
    var r = el.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
      viewTop: r.top,
      viewBottom: r.bottom,
      inStage: false
    };
  }

  function getTargetElevationZ(el) {
    if (!el || !document.body.classList.contains('fly3d-active')) return 0;
    var z = 6;
    var block = el.closest ? el.closest('.fly3d-block, .fly3d-float') : null;
    if (block) {
      var abState = block.getAttribute('data-ab-state');
      var raw = parseFloat(block.style.getPropertyValue('--fly-z'));
      var fullZ = isNaN(raw) ? 40 : raw;
      if (abState === 'pending') {
        z = 3;
      } else if (abState === 'selecting') {
        z = fullZ * 0.45;
      } else {
        z = fullZ;
      }
    }
    if (!document.body.classList.contains('fly3d-lite') && el.closest) {
      var pop = el.closest('.fly3d-pop');
      if (pop && pop !== block) {
        var popZ = parseFloat(pop.style.getPropertyValue('--fly-pop-z'));
        if (!isNaN(popZ)) z += popZ;
      }
    }
    return z;
  }

  function isElementInViewport(el) {
    if (!el) return false;
    var b = getStageBox(el);
    if (!b || b.width <= 0 || b.height <= 0) return false;
    var pad = document.body.classList.contains('fly3d-engaged') ? 260 : 0;
    return b.viewBottom > 24 - pad && b.viewTop < window.innerHeight - 10 + pad;
  }

  function attachToStage(stageEl) {
    if (!stageEl) return;
    overlay.stageEl = stageEl;
    if (overlay.root && overlay.root.parentNode !== stageEl) {
      stageEl.appendChild(overlay.root);
      overlay.root.classList.add('ab-overlay-stage');
      // Reset cached coords so active cursors snap cleanly into stage-local space
      for (var i = 0; i < AGENT_IDS.length; i++) {
        var m = motion[AGENT_IDS[i]];
        m.sel.cachedBox = null;
        m.sel.snapped = false;
        m.lastX = -9999;
        m.lastY = -9999;
        m.lastZ = -9999;
      }
    }
  }

  function countActiveAgents() {
    var n = 0;
    for (var i = 0; i < AGENT_IDS.length; i++) {
      if (state.activeAgents[AGENT_IDS[i]]) n += 1;
    }
    return n;
  }

  function isQueueBusy() {
    return state.activeQueueToken === state.runToken && state.activeQueueToken !== 0;
  }

  /* =========================================================================
     OVERLAY & HUD DOM CREATION (3 CURSORS + 3 SELECTION FRAMES)
     ========================================================================= */
  function buildOverlayDom() {
    if (overlay.root) return;

    var root = document.createElement('div');
    root.className = 'ab-overlay';
    root.setAttribute('aria-hidden', 'true');

    AGENT_IDS.forEach(function (id) {
      var meta = AGENT_META[id];
      var selBox = document.createElement('div');
      selBox.className = 'ab-selection-box ab-sel-' + id;
      selBox.innerHTML =
        '<span class="ab-handle ab-handle-tl"></span>' +
        '<span class="ab-handle ab-handle-tr"></span>' +
        '<span class="ab-handle ab-handle-bl"></span>' +
        '<span class="ab-handle ab-handle-br"></span>' +
        '<span class="ab-sel-tag"></span>' +
        (meta.showDims ? '<span class="ab-sel-dims"></span>' : '');
      root.appendChild(selBox);

      overlay.agents[id] = {
        selBox: selBox,
        selTag: selBox.querySelector('.ab-sel-tag'),
        selDims: selBox.querySelector('.ab-sel-dims')
      };
    });

    AGENT_IDS.forEach(function (id) {
      var meta = AGENT_META[id];
      var cursor = document.createElement('div');
      cursor.className = 'ab-cursor ab-cursor-' + id;
      cursor.innerHTML =
        '<span class="ab-cursor-pulse"></span>' +
        '<svg class="ab-cursor-svg" viewBox="0 0 22 24" fill="none">' +
          '<path d="M2.5 2L19.5 11.2L11.4 13.4L7.8 21.2L2.5 2Z" fill="var(' + meta.colorVar + ')" stroke="var(--ab-cursor-stroke)" stroke-width="1.6" stroke-linejoin="round"/>' +
        '</svg>' +
        '<span class="ab-cursor-pill"><span class="ab-cursor-spark" aria-hidden="true">✦</span><span class="ab-cursor-label">' + meta.name + '</span></span>';
      root.appendChild(cursor);

      overlay.agents[id].cursor = cursor;
      overlay.agents[id].svg = cursor.querySelector('.ab-cursor-svg');
      overlay.agents[id].pulse = cursor.querySelector('.ab-cursor-pulse');
      overlay.agents[id].pill = cursor.querySelector('.ab-cursor-label');
    });

    var stage = document.getElementById('fly3d-stage');
    if (stage) {
      overlay.stageEl = stage;
      root.classList.add('ab-overlay-stage');
      stage.appendChild(root);
    } else {
      document.body.appendChild(root);
    }

    var hud = document.createElement('div');
    hud.className = 'ab-hud';
    hud.setAttribute('role', 'status');
    hud.setAttribute('aria-live', 'polite');
    hud.innerHTML =
      '<span class="ab-hud-swarm" aria-hidden="true">' +
        '<span class="ab-hud-agent-dot" data-dot="a"></span>' +
        '<span class="ab-hud-agent-dot" data-dot="b"></span>' +
        '<span class="ab-hud-agent-dot" data-dot="c"></span>' +
      '</span>' +
      '<span class="ab-hud-text">agentic-build · init</span>' +
      '<span class="ab-hud-count">0/' + SECTION_ORDER.length + '</span>' +
      '<span class="ab-hud-actions">' +
        '<button type="button" class="ab-hud-btn" id="ab-replay-btn" title="Replay agentic build" aria-label="Replay agentic build">' +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>' +
            '<path d="M3 3v5h5"/>' +
          '</svg>' +
        '</button>' +
        '<button type="button" class="ab-hud-btn" id="ab-instant-btn" title="Complete build instantly" aria-label="Complete build instantly">' +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' +
          '</svg>' +
        '</button>' +
      '</span>' +
      '<span class="ab-hud-progress" aria-hidden="true"></span>';

    document.body.appendChild(hud);

    overlay.root = root;
    overlay.hud = hud;
    overlay.hudDots = {
      a: hud.querySelector('[data-dot="a"]'),
      b: hud.querySelector('[data-dot="b"]'),
      c: hud.querySelector('[data-dot="c"]')
    };
    overlay.hudText = hud.querySelector('.ab-hud-text');
    overlay.hudCount = hud.querySelector('.ab-hud-count');
    overlay.hudProgress = hud.querySelector('.ab-hud-progress');
    overlay.hudReplayBtn = hud.querySelector('#ab-replay-btn');
    overlay.hudInstantBtn = hud.querySelector('#ab-instant-btn');

    if (overlay.hudReplayBtn) {
      overlay.hudReplayBtn.addEventListener('click', function () {
        replayBuild();
      });
    }
    if (overlay.hudInstantBtn) {
      overlay.hudInstantBtn.addEventListener('click', function () {
        completeAllInstantly();
      });
    }
  }

  function syncHudDots() {
    for (var i = 0; i < AGENT_IDS.length; i++) {
      var id = AGENT_IDS[i];
      var dot = overlay.hudDots[id];
      if (dot) dot.classList.toggle('is-active', Boolean(state.activeAgents[id]));
    }
  }

  function updateHud(label, isBuilding) {
    if (!overlay.hud) return;
    if (label && overlay.hudText && overlay.hudText.textContent !== label) {
      overlay.hudText.textContent = label;
    }

    var builtCount = 0;
    for (var i = 0; i < SECTION_ORDER.length; i++) {
      if (state.sectionsState[SECTION_ORDER[i]] === 'built') builtCount += 1;
    }
    state.builtSectionsCount = builtCount;

    var allDone = builtCount >= SECTION_ORDER.length;
    overlay.hud.classList.toggle('is-building', Boolean(isBuilding));
    overlay.hud.classList.toggle('is-synced', allDone && !isBuilding);
    syncHudDots();

    var countStr = builtCount + '/' + SECTION_ORDER.length;
    if (overlay.hudCount && overlay.hudCount.textContent !== countStr) {
      overlay.hudCount.textContent = countStr;
    }
    if (overlay.hudProgress) {
      var pctStr = Math.round((builtCount / SECTION_ORDER.length) * 100) + '%';
      if (overlay.hudProgress.style.width !== pctStr) {
        overlay.hudProgress.style.width = pctStr;
      }
    }
    if (overlay.hudInstantBtn) {
      overlay.hudInstantBtn.classList.toggle('is-active', allDone);
      overlay.hudInstantBtn.setAttribute(
        'title',
        allDone ? 'All sections built' : 'Complete build instantly'
      );
    }
  }

  /* =========================================================================
     ON-DEMAND, READ/WRITE-BATCHED RAF MOTION LOOP (ZERO LAYOUT THRASHING)
     ========================================================================= */
  function hasAnyActiveVisuals() {
    for (var i = 0; i < AGENT_IDS.length; i++) {
      var m = motion[AGENT_IDS[i]];
      if (m.visible || m.sel.visible) return true;
    }
    return false;
  }

  function ensureMotionLoop() {
    if (state.rafId !== null) return;
    state.lastFrameTs = performance.now();
    state.rafId = requestAnimationFrame(motionTick);
  }

  function stopMotionLoop() {
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function motionTick(now) {
    if (!hasAnyActiveVisuals()) {
      state.rafId = null;
      return;
    }

    var dt = Math.min(40, Math.max(6, now - state.lastFrameTs));
    state.lastFrameTs = now;
    // Smooth readable cursor glide (independent of 60Hz / 120Hz display refresh)
    var cursorFactor = 1 - Math.pow(0.0055, dt / 1000);
    var boxFactor = 1 - Math.pow(0.0018, dt / 1000);

    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var is3D = document.body.classList.contains('fly3d-active');
    var stage = getStageContainer();
    var stageW = stage ? (stage.clientWidth || vw) : vw;

    // PHASE 1: READ ONLY — use cached stage-local boxes (re-measure at most every ~320ms, zero per-frame layout thrash!)
    var rects = { a: null, b: null, c: null };
    var targetZs = { a: 0, b: 0, c: 0 };
    for (var i = 0; i < AGENT_IDS.length; i++) {
      var id = AGENT_IDS[i];
      var sel = motion[id].sel;
      if (sel.visible && sel.targetEl) {
        if (!sel.cachedBox || now - sel.cachedTs > 320) {
          sel.cachedBox = getStageBox(sel.targetEl);
          sel.cachedTs = now;
        }
        rects[id] = sel.cachedBox;
        targetZs[id] = is3D ? getTargetElevationZ(sel.targetEl) : 0;
      }
    }

    // PHASE 2: WRITE ONLY — pure GPU translate3d(x, y, z) updates
    for (var j = 0; j < AGENT_IDS.length; j++) {
      var aid = AGENT_IDS[j];
      var m = motion[aid];
      var dom = overlay.agents[aid];
      var meta = AGENT_META[aid];
      if (!dom) continue;

      var s = m.sel;
      var r = rects[aid];
      var elemZ = targetZs[aid];
      if (s.visible && r && dom.selBox) {
        if (r.width > 0 && r.height > 0) {
          var pad = 4;
          var tx = clamp(r.left - pad, 4, stageW - 20);
          var ty = r.top - pad;
          var tw = Math.min(r.width + pad * 2, stageW - tx - 4);
          var th = r.height + pad * 2;
          s.tz = is3D ? elemZ + 2 : 0;

          if (!s.snapped) {
            s.x = tx;
            s.y = ty;
            s.z = s.tz;
            s.w = tw;
            s.h = th;
            s.snapped = true;
          } else {
            s.x += (tx - s.x) * boxFactor;
            s.y += (ty - s.y) * boxFactor;
            s.z += (s.tz - s.z) * boxFactor;
            s.w += (tw - s.w) * boxFactor;
            s.h += (th - s.h) * boxFactor;
          }

          if (
            Math.abs(s.x - s.lastX) > 0.2 ||
            Math.abs(s.y - s.lastY) > 0.2 ||
            Math.abs(s.z - s.lastZ) > 0.2
          ) {
            s.lastX = s.x;
            s.lastY = s.y;
            s.lastZ = s.z;
            dom.selBox.style.transform =
              'translate3d(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px,' + s.z.toFixed(1) + 'px)';
          }
          if (Math.abs(s.w - s.lastW) > 0.3) {
            s.lastW = s.w;
            dom.selBox.style.width = Math.max(0, s.w).toFixed(1) + 'px';
          }
          if (Math.abs(s.h - s.lastH) > 0.3) {
            s.lastH = s.h;
            dom.selBox.style.height = Math.max(0, s.h).toFixed(1) + 'px';
          }

          var flipped = r.viewTop < 76;
          if (dom.selTag && flipped !== s.lastFlipped) {
            s.lastFlipped = flipped;
            dom.selTag.classList.toggle('is-flipped', flipped);
          }

          if (dom.selDims) {
            var dimsText = Math.round(r.width) + ' × ' + Math.round(r.height);
            if (dimsText !== s.lastDims) {
              s.lastDims = dimsText;
              dom.selDims.textContent = dimsText;
            }
          }

          if (!s.streamingCaret) {
            m.tx = clamp(
              r.left + Math.min(r.width * meta.anchorX, Math.max(20, r.width - 28)),
              14,
              stageW - 118
            );
            m.ty = r.top + Math.min(r.height * meta.anchorY, Math.max(14, r.height - 16));
            m.tz = is3D ? elemZ + 22 : 0;
          }
        }
      } else if (!is3D && m.tz !== 0) {
        m.tz = 0;
      }

      if (m.visible && dom.cursor) {
        m.x += (m.tx - m.x) * cursorFactor;
        m.y += (m.ty - m.y) * cursorFactor;
        m.z += (m.tz - m.z) * cursorFactor;
        if (
          Math.abs(m.x - m.lastX) > 0.15 ||
          Math.abs(m.y - m.lastY) > 0.15 ||
          Math.abs(m.z - m.lastZ) > 0.2
        ) {
          m.lastX = m.x;
          m.lastY = m.y;
          m.lastZ = m.z;
          dom.cursor.style.transform =
            'translate3d(' + m.x.toFixed(1) + 'px,' + m.y.toFixed(1) + 'px,' + m.z.toFixed(1) + 'px)';
        }
      }
    }

    state.rafId = requestAnimationFrame(motionTick);
  }

  function showAgentCursor(id, verbText) {
    var dom = overlay.agents[id];
    var meta = AGENT_META[id];
    if (!dom || !dom.cursor) return;
    if (dom.pill && verbText) {
      var label = meta.name + ' · ' + verbText;
      if (dom.pill.textContent !== label) dom.pill.textContent = label;
    }
    dom.cursor.classList.add('is-visible');
    motion[id].visible = true;
    state.activeAgents[id] = true;
    syncHudDots();
    ensureMotionLoop();
  }

  function hideAgentCursor(id) {
    var dom = overlay.agents[id];
    if (dom && dom.cursor) {
      dom.cursor.classList.remove('is-visible');
    }
    motion[id].visible = false;
    state.activeAgents[id] = false;
    syncHudDots();
  }

  // Zero-reflow compositor click pulse using Web Animations API
  function pulseAgentClick(id) {
    var dom = overlay.agents[id];
    if (!dom) return;
    if (dom.pulse && typeof dom.pulse.animate === 'function') {
      dom.pulse.animate(
        [
          { opacity: 0.85, transform: 'scale(0.35)' },
          { opacity: 0, transform: 'scale(2.15)' }
        ],
        { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    }
    if (dom.svg && typeof dom.svg.animate === 'function') {
      dom.svg.animate(
        [
          { transform: 'scale(1) rotate(0deg)' },
          { transform: 'scale(0.84) rotate(-5deg)', offset: 0.35 },
          { transform: 'scale(1) rotate(0deg)' }
        ],
        { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
  }

  function moveAgentToElement(id, el, verbText) {
    if (!el || !isElementInViewport(el)) return;
    var r = getStageBox(el);
    if (!r) return;
    var stage = getStageContainer();
    var stageW = stage ? (stage.clientWidth || window.innerWidth) : window.innerWidth;
    var meta = AGENT_META[id];
    var tx = clamp(
      r.left + Math.min(r.width * meta.anchorX, Math.max(20, r.width - 28)),
      14,
      stageW - 118
    );
    var ty = r.top + Math.min(r.height * meta.anchorY, Math.max(14, r.height - 16));
    var tz = document.body.classList.contains('fly3d-active') ? getTargetElevationZ(el) + 26 : 0;
    var m = motion[id];
    if (!m.visible) {
      var entryDx = id === 'a' ? -56 : (id === 'b' ? 62 : 24);
      var entryDy = id === 'c' ? 48 : -34;
      m.x = clamp(tx + entryDx, 8, stageW - 40);
      m.y = Math.max(12, ty + entryDy);
      m.z = tz;
      m.lastX = -9999;
      m.lastY = -9999;
      m.lastZ = -9999;
    }
    m.tx = tx;
    m.ty = ty;
    m.tz = tz;
    showAgentCursor(id, verbText);
  }

  function focusAgentSelection(id, el, tagText) {
    var dom = overlay.agents[id];
    var sel = motion[id].sel;
    if (!dom || !dom.selBox || !el || !isElementInViewport(el)) {
      hideAgentSelection(id);
      return;
    }
    sel.targetEl = el;
    sel.cachedBox = getStageBox(el);
    sel.cachedTs = performance.now();
    sel.visible = true;
    if (dom.selTag && dom.selTag.textContent !== (tagText || '<node>')) {
      dom.selTag.textContent = tagText || '<node>';
    }
    dom.selBox.classList.add('is-visible');
    ensureMotionLoop();
  }

  function hideAgentSelection(id) {
    var dom = overlay.agents[id];
    var sel = motion[id].sel;
    sel.visible = false;
    sel.targetEl = null;
    sel.cachedBox = null;
    sel.snapped = false;
    sel.streamingCaret = false;
    if (dom && dom.selBox) dom.selBox.classList.remove('is-visible');
  }

  function hideAllAgents() {
    for (var i = 0; i < AGENT_IDS.length; i++) {
      hideAgentSelection(AGENT_IDS[i]);
      hideAgentCursor(AGENT_IDS[i]);
    }
    stopMotionLoop();
  }

  function scheduleIdlePark(token) {
    clearTimeout(state.idleTimer);
    state.idleTimer = setTimeout(function () {
      if (token !== state.runToken || isQueueBusy()) return;
      hideAllAgents();
      var allDone = state.builtSectionsCount >= SECTION_ORDER.length;
      updateHud(allDone ? 'agentic-build · synced' : 'agentic-build · ready', false);
    }, 560);
  }

  /* =========================================================================
     SPECIALIZED SUMMON EFFECTS (ZERO-THRASH TEXT STREAM, KPI, SVG CHARTS)
     ========================================================================= */
  function streamHeadingText(el, durationMs, token, agentId) {
    if (!el) return Promise.resolve();
    var fullText = (el.getAttribute('data-ab-fulltext') || el.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!fullText || fullText.length < 4) return Promise.resolve();

    // Measure un-transformed stage-local box ONCE before mutating DOM — immune to 3D tilt!
    var rect = getStageBox(el);
    var stage = getStageContainer();
    var stageW = stage ? (stage.clientWidth || window.innerWidth) : window.innerWidth;
    if (rect && rect.height > 0) {
      el.style.minHeight = Math.ceil(rect.height) + 'px';
    }

    el.setAttribute('data-ab-streaming', '1');
    el.setAttribute('data-ab-fulltext', fullText);

    var textNode = document.createTextNode('');
    var caret = document.createElement('span');
    caret.className = 'ab-caret';
    caret.setAttribute('aria-hidden', 'true');
    el.textContent = '';
    el.appendChild(textNode);
    el.appendChild(caret);

    var m = motion[agentId || 'a'];
    m.sel.streamingCaret = true;

    var totalChars = fullText.length;
    var start = performance.now();
    var finished = false;
    var streamRaf = null;
    var keepCaretId = null;
    var resolvePromise = null;

    function finish() {
      if (finished) return;
      finished = true;
      if (streamRaf) cancelAnimationFrame(streamRaf);
      if (keepCaretId) {
        clearTimeout(keepCaretId);
        state.fireTimers.delete(keepCaretId);
      }
      state.streamCleanups.delete(finish);
      m.sel.streamingCaret = false;
      el.removeAttribute('data-ab-streaming');
      var targetText = el.getAttribute('data-ab-fulltext') || fullText;
      el.removeAttribute('data-ab-fulltext');
      el.textContent = targetText;
      el.style.minHeight = '';
      if (resolvePromise) {
        var r = resolvePromise;
        resolvePromise = null;
        r();
      }
    }

    state.streamCleanups.add(finish);

    return new Promise(function (resolve) {
      resolvePromise = resolve;

      function step(now) {
        if (finished || token !== state.runToken || state.instantMode) {
          finish();
          return;
        }
        var progress = Math.min(1, (now - start) / durationMs);
        var eased = 1 - Math.pow(1 - progress, 1.55);
        var count = Math.max(1, Math.round(eased * totalChars));
        textNode.nodeValue = fullText.slice(0, count);

        // Smooth analytical cursor glide across heading in stage-local 3D space — ZERO layout read!
        if (rect && rect.width > 0) {
          m.tx = clamp(rect.left + eased * Math.min(rect.width * 0.78, 360) + 12, 20, stageW - 118);
          m.ty = rect.top + rect.height * 0.48;
          m.tz = document.body.classList.contains('fly3d-active') ? getTargetElevationZ(el) + 26 : 0;
        }

        if (progress < 1) {
          streamRaf = requestAnimationFrame(step);
        } else {
          keepCaretId = scheduleTimer(finish, 140);
        }
      }
      streamRaf = requestAnimationFrame(step);
    });
  }

  function animateKpiNumber(cellEl, token) {
    if (!cellEl) return;
    var numEl = cellEl.querySelector('.kpi-num');
    if (!numEl) return;
    var raw = (numEl.getAttribute('data-ab-kpi-raw') || numEl.textContent || '').trim();
    numEl.setAttribute('data-ab-kpi-raw', raw);
    var match = raw.match(/^(\d+)(.*)$/);
    if (!match) return;

    var target = parseInt(match[1], 10);
    var suffix = match[2] || '';
    if (!target || target <= 0) return;

    var start = performance.now();
    var dur = 340;

    function tick(now) {
      if (token !== state.runToken || state.instantMode) {
        numEl.textContent = raw;
        return;
      }
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 3);
      var current = Math.max(1, Math.round(eased * target));
      numEl.textContent = String(current) + suffix;
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        numEl.textContent = raw;
      }
    }
    requestAnimationFrame(tick);
  }

  function prepareChartBars() {
    var focusSvg = document.querySelector('#focus-evolution-chart svg');
    if (focusSvg) {
      var tagged = focusSvg.querySelectorAll('rect[data-ab-bar]');
      if (!tagged.length) {
        var rects = focusSvg.querySelectorAll('rect');
        var barIdx = 0;
        rects.forEach(function (r) {
          if (r.closest('defs')) return;
          var fill = r.getAttribute('fill') || '';
          if (fill === 'transparent' || fill === 'var(--bg-elevated)') return;
          r.setAttribute('data-ab-bar', '1');
          r.style.transitionDelay = Math.min(340, barIdx * 18) + 'ms';
          barIdx += 1;
        });
      }
    }

    var ganttBars = document.querySelectorAll('#roles-gantt-chart .svg-interactive-bar');
    ganttBars.forEach(function (bar, i) {
      bar.style.transitionDelay = (i * 80) + 'ms';
    });
  }

  function triggerChartBuild(chartName) {
    prepareChartBars();
    var idMap = {
      focus: 'focus-evolution-chart',
      gantt: 'roles-gantt-chart',
      ecosystem: 'ecosystem-graph'
    };
    var el = document.getElementById(idMap[chartName]);
    if (!el) return;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.classList.add('ab-chart-built');
      });
    });
  }

  function setChartInstant(chartName) {
    var idMap = {
      focus: 'focus-evolution-chart',
      gantt: 'roles-gantt-chart',
      ecosystem: 'ecosystem-graph'
    };
    var el = document.getElementById(idMap[chartName]);
    if (el) el.classList.add('ab-chart-built');
  }

  /* =========================================================================
     MULTI-AGENT CONCURRENT WAVE PLANS PER SECTION (2–3 AGENTS IN PARALLEL)
     ========================================================================= */
  function makeSpec(el, kind, tag, verb, agent, extra) {
    if (!el) return null;
    return {
      el: el,
      kind: kind || 'card',
      tag: tag || '<node>',
      verb: verb || 'mounting',
      agent: agent || 'a',
      stream: Boolean(extra && extra.stream),
      countUp: Boolean(extra && extra.countUp),
      chart: (extra && extra.chart) || null,
      showBox: extra && extra.showBox !== undefined ? extra.showBox : true,
      delay: (extra && extra.delay) || 85
    };
  }

  function collectSectionWaves(sectionId) {
    var sec = getSectionElement(sectionId);
    if (!sec) return [];

    function pushIf(arr, spec) {
      if (spec) arr.push(spec);
    }

    switch (sectionId) {
      case 'overview': {
        var laneA = [];
        var laneB = [];
        var laneC = [];

        pushIf(laneA, makeSpec(sec.querySelector('.hero-title'), 'heading', '<h1.hero-title>', 'drafting', 'a', { stream: true, delay: 90 }));
        pushIf(laneA, makeSpec(sec.querySelector('.hero-sub'), 'inline', '<p.hero-sub>', 'composing', 'a', { delay: 75 }));
        sec.querySelectorAll('#hero-meta-list li').forEach(function (el) {
          pushIf(laneA, makeSpec(el, 'inline', '<li.meta>', 'tagging', 'a', { showBox: false, delay: 48 }));
        });
        sec.querySelectorAll('.hero-actions .btn').forEach(function (el, i) {
          pushIf(laneA, makeSpec(el, 'inline', i === 0 ? '<a.cta-primary>' : '<a.cta>', 'wiring', 'a', { delay: 62 }));
        });

        pushIf(laneB, makeSpec(sec.querySelector('.telemetry-panel'), 'panel', '<aside.telemetry>', 'mounting', 'b', { delay: 105 }));
        var kpis = sec.querySelectorAll('#hero-kpi-grid .kpi-cell');
        if (kpis[0]) pushIf(laneB, makeSpec(kpis[0], 'inline', '<kpi.years>', 'hydrating', 'b', { countUp: true, delay: 90 }));
        if (kpis[2]) pushIf(laneB, makeSpec(kpis[2], 'inline', '<kpi.integrations>', 'hydrating', 'b', { countUp: true, delay: 80 }));

        if (kpis[1]) pushIf(laneC, makeSpec(kpis[1], 'inline', '<kpi.automation>', 'hydrating', 'c', { countUp: true, delay: 90 }));
        if (kpis[3]) pushIf(laneC, makeSpec(kpis[3], 'inline', '<kpi.mcp>', 'verifying', 'c', { countUp: true, delay: 85 }));
        pushIf(laneC, makeSpec(sec.querySelector('.mini-chart-box'), 'panel', '<svg.kpi-breakdown>', 'plotting', 'c', { chart: 'focus', delay: 105 }));

        return [
          { lanes: { a: laneA, b: laneB, c: laneC }, offsets: { a: 0, b: 130, c: 260 } }
        ];
      }

      case 'built': {
        var w1A = [];
        var w1B = [];
        var w1C = [];
        var subLabels = sec.querySelectorAll('.subsection-label');

        pushIf(w1A, makeSpec(sec.querySelector('.section-title'), 'heading', '<h2#built>', 'drafting', 'a', { stream: true, delay: 68 }));
        if (subLabels[0]) pushIf(w1A, makeSpec(subLabels[0], 'inline', '<h3.work>', 'labeling', 'a', { showBox: false, delay: 42 }));

        sec.querySelectorAll('#built-work-list .built-card').forEach(function (el, idx) {
          var ag = AGENT_IDS[idx % 3];
          var target = ag === 'a' ? w1A : (ag === 'b' ? w1B : w1C);
          pushIf(target, makeSpec(el, 'card', '<article#' + (el.id || 'work') + '>', ag === 'c' ? 'wiring' : 'mounting', ag, { delay: 90 }));
        });

        var w2A = [];
        var w2B = [];
        var w2C = [];

        if (subLabels[1]) pushIf(w2A, makeSpec(subLabels[1], 'inline', '<h3.own-time>', 'labeling', 'a', { showBox: false, delay: 42 }));
        pushIf(w2A, makeSpec(sec.querySelector('#built-own-featured .featured-case-wide'), 'panel', '<article#mcp-featured>', 'assembling', 'a', { delay: 90 }));

        var ownCards = sec.querySelectorAll('#built-own-list .built-card');
        if (ownCards[0]) pushIf(w2A, makeSpec(ownCards[0], 'card', '<article#' + (ownCards[0].id || 'own-0') + '>', 'mounting', 'a', { delay: 85 }));
        if (ownCards[1]) pushIf(w2B, makeSpec(ownCards[1], 'card', '<article#' + (ownCards[1].id || 'own-1') + '>', 'styling', 'b', { delay: 85 }));
        if (ownCards[2]) pushIf(w2C, makeSpec(ownCards[2], 'card', '<article#' + (ownCards[2].id || 'own-2') + '>', 'binding', 'c', { delay: 85 }));

        return [
          { lanes: { a: w1A, b: w1B, c: w1C }, offsets: { a: 0, b: 130, c: 220 } },
          { lanes: { a: w2A, b: w2B, c: w2C }, offsets: { a: 0, b: 150, c: 230 } }
        ];
      }

      case 'focus': {
        var fA = [];
        var fB = [];
        var fC = [];

        pushIf(fA, makeSpec(sec.querySelector('.section-title'), 'heading', '<h2#focus>', 'drafting', 'a', { stream: true, delay: 68 }));

        sec.querySelectorAll('#principles-list .principle-row').forEach(function (el, idx) {
          if (idx % 2 === 0) {
            pushIf(fA, makeSpec(el, 'card', '<principle[' + idx + ']>', 'codifying', 'a', { delay: 90 }));
          } else {
            pushIf(fC, makeSpec(el, 'card', '<principle[' + idx + ']>', 'validating', 'c', { delay: 90 }));
          }
        });

        sec.querySelectorAll('#learning-list .learning-row').forEach(function (el, idx) {
          if (idx % 2 === 0) {
            pushIf(fB, makeSpec(el, 'card', '<track#' + (el.id || idx) + '>', 'mounting', 'b', { delay: 90 }));
          } else {
            pushIf(fC, makeSpec(el, 'card', '<track#' + (el.id || idx) + '>', 'indexing', 'c', { delay: 90 }));
          }
        });

        return [
          { lanes: { a: fA, b: fB, c: fC }, offsets: { a: 0, b: 105, c: 190 } }
        ];
      }

      case 'trajectory': {
        var t1A = [];
        var t1B = [];
        var t1C = [];

        pushIf(t1A, makeSpec(sec.querySelector('.section-title'), 'heading', '<h2#trajectory>', 'drafting', 'a', { stream: true, delay: 68 }));
        var topCard = sec.querySelector(':scope > .data-card');
        if (topCard) {
          pushIf(t1A, makeSpec(topCard, 'panel', '<card.roles-gantt>', 'plotting', 'a', { chart: 'gantt', delay: 105 }));
        }
        sec.querySelectorAll('#roles-table-body tr').forEach(function (el, idx) {
          if (idx % 2 === 0) {
            pushIf(t1B, makeSpec(el, 'inline', '<tr.role[' + idx + ']>', 'binding', 'b', { delay: 68 }));
          } else {
            pushIf(t1C, makeSpec(el, 'inline', '<tr.role[' + idx + ']>', 'hydrating', 'c', { delay: 68 }));
          }
        });

        var t2A = [];
        var t2B = [];
        var t2C = [];
        var bentoCards = sec.querySelectorAll('.bento-two-col > .data-card');

        if (bentoCards[0]) {
          pushIf(t2A, makeSpec(bentoCards[0], 'panel', '<svg.ecosystem-graph>', 'graphing', 'a', { chart: 'ecosystem', delay: 105 }));
        }
        if (bentoCards[1]) {
          pushIf(t2B, makeSpec(bentoCards[1], 'panel', '<card.credentials>', 'mounting', 'b', { delay: 95 }));
        }

        sec.querySelectorAll('#capability-taxonomy .taxonomy-row').forEach(function (el, idx) {
          if (idx < 2) pushIf(t2A, makeSpec(el, 'inline', '<taxonomy[' + idx + ']>', 'indexing', 'a', { showBox: false, delay: 48 }));
          else pushIf(t2C, makeSpec(el, 'inline', '<taxonomy[' + idx + ']>', 'indexing', 'c', { showBox: false, delay: 48 }));
        });
        sec.querySelectorAll('#certifications-list .cred-item').forEach(function (el) {
          pushIf(t2B, makeSpec(el, 'inline', '<cert.verified>', 'verifying', 'b', { showBox: false, delay: 46 }));
        });
        sec.querySelectorAll('#education-list .cred-item').forEach(function (el) {
          pushIf(t2C, makeSpec(el, 'inline', '<edu.record>', 'verifying', 'c', { showBox: false, delay: 46 }));
        });

        return [
          { lanes: { a: t1A, b: t1B, c: t1C }, offsets: { a: 0, b: 180, c: 250 } },
          { lanes: { a: t2A, b: t2B, c: t2C }, offsets: { a: 0, b: 75, c: 170 } }
        ];
      }

      case 'mcp-server': {
        var mA = [];
        var mB = [];
        var mC = [];

        pushIf(mA, makeSpec(sec.querySelector('.section-title'), 'heading', '<h2#mcp-server>', 'drafting', 'a', { stream: true, delay: 68 }));
        pushIf(mA, makeSpec(sec.querySelector('#mcp-demo-container'), 'panel', '<mcp.playground>', 'connecting /mcp', 'a', { delay: 115 }));

        pushIf(mB, makeSpec(sec.querySelector('#landing-ai-panel'), 'panel', '<ai.console>', 'mounting UI', 'b', { delay: 105 }));

        sec.querySelectorAll('#ai-starter-list .ai-starter-btn').forEach(function (el, idx) {
          if (idx % 2 === 0) {
            pushIf(mC, makeSpec(el, 'inline', '<prompt[' + idx + ']>', 'seeding', 'c', { delay: 62 }));
          } else {
            pushIf(mB, makeSpec(el, 'inline', '<prompt[' + idx + ']>', 'wiring', 'b', { showBox: false, delay: 62 }));
          }
        });

        return [
          { lanes: { a: mA, b: mB, c: mC }, offsets: { a: 0, b: 150, c: 260 } }
        ];
      }

      case 'off-duty': {
        var oA = [];
        var oB = [];
        var oC = [];

        pushIf(oA, makeSpec(sec.querySelector('.section-title'), 'heading', '<h2#off-duty>', 'drafting', 'a', { stream: true, delay: 68 }));

        sec.querySelectorAll('#off-duty-grid .spec-card').forEach(function (el, idx) {
          var ag = AGENT_IDS[idx % 3];
          var target = ag === 'a' ? oA : (ag === 'b' ? oB : oC);
          var sid = el.getAttribute('data-spec-id') || idx;
          pushIf(target, makeSpec(el, 'card', '<spec#' + sid + '>', ag === 'b' ? 'styling' : (ag === 'c' ? 'binding' : 'mounting'), ag, { delay: 90 }));
        });

        return [
          { lanes: { a: oA, b: oB, c: oC }, offsets: { a: 0, b: 105, c: 185 } }
        ];
      }

      case 'contact': {
        var cA = [];
        var cB = [];
        var cC = [];

        pushIf(cA, makeSpec(sec.querySelector('.section-title'), 'heading', '<h2#contact>', 'drafting', 'a', { stream: true, delay: 68 }));
        pushIf(cA, makeSpec(sec.querySelector('.section-sub'), 'inline', '<p.contact-sub>', 'composing', 'a', { delay: 58 }));
        sec.querySelectorAll('.direct-contact-list .copy-row-btn').forEach(function (el, idx) {
          pushIf(cA, makeSpec(el, 'card', '<link.direct[' + idx + ']>', 'wiring', 'a', { delay: 72 }));
        });

        pushIf(cB, makeSpec(sec.querySelector('#contact-form'), 'panel', '<form#contact>', 'generating', 'b', { delay: 95 }));
        sec.querySelectorAll('#contact-form .field-group').forEach(function (el, idx) {
          if (idx % 2 === 0) {
            pushIf(cB, makeSpec(el, 'inline', '<field[' + idx + ']>', 'mounting', 'b', { showBox: false, delay: 58 }));
          } else {
            pushIf(cC, makeSpec(el, 'inline', '<field[' + idx + ']>', 'binding', 'c', { delay: 58 }));
          }
        });
        pushIf(cC, makeSpec(sec.querySelector('#contact-form .form-actions'), 'inline', '<button.submit>', 'wiring', 'c', { delay: 72 }));

        return [
          { lanes: { a: cA, b: cB, c: cC }, offsets: { a: 0, b: 95, c: 210 } }
        ];
      }

      case 'footer': {
        var ftA = [];
        var ftB = [];
        pushIf(ftA, makeSpec(sec.querySelector('.footer-note'), 'inline', '<footer.note>', 'finalizing', 'a', { delay: 68 }));
        pushIf(ftB, makeSpec(sec.querySelector('.footer-links'), 'inline', '<nav.footer>', 'linking', 'b', { delay: 68 }));
        return [
          { lanes: { a: ftA, b: ftB, c: [] }, offsets: { a: 0, b: 65, c: 0 } }
        ];
      }
    }

    return [];
  }

  function collectAllSectionSpecs(sectionId) {
    var waves = collectSectionWaves(sectionId);
    var flat = [];
    for (var w = 0; w < waves.length; w++) {
      for (var i = 0; i < AGENT_IDS.length; i++) {
        var list = waves[w].lanes[AGENT_IDS[i]] || [];
        for (var k = 0; k < list.length; k++) {
          flat.push(list[k]);
        }
      }
    }
    return flat;
  }

  function prepareSectionPending(sectionId) {
    var specs = collectAllSectionSpecs(sectionId);
    for (var i = 0; i < specs.length; i++) {
      var spec = specs[i];
      spec.el.setAttribute('data-ab-node', '1');
      spec.el.setAttribute('data-ab-kind', spec.kind);
      spec.el.setAttribute('data-ab-agent', spec.agent);
      if (spec.stream) spec.el.setAttribute('data-ab-stream', '1');
      else spec.el.removeAttribute('data-ab-stream');
      spec.el.setAttribute('data-ab-state', 'pending');
    }

    if (sectionId === 'overview') {
      var fc = document.getElementById('focus-evolution-chart');
      if (fc) fc.classList.remove('ab-chart-built');
    } else if (sectionId === 'trajectory') {
      var gc = document.getElementById('roles-gantt-chart');
      var ec = document.getElementById('ecosystem-graph');
      if (gc) gc.classList.remove('ab-chart-built');
      if (ec) ec.classList.remove('ab-chart-built');
    }
    prepareChartBars();
  }

  function revealSectionInstantly(sectionId, flashPatch) {
    var specs = collectAllSectionSpecs(sectionId);
    for (var i = 0; i < specs.length; i++) {
      var spec = specs[i];
      if (spec.el.hasAttribute('data-ab-streaming')) {
        var full = spec.el.getAttribute('data-ab-fulltext');
        if (full) spec.el.textContent = full;
        spec.el.removeAttribute('data-ab-streaming');
        spec.el.removeAttribute('data-ab-fulltext');
        spec.el.style.minHeight = '';
      }
      spec.el.setAttribute('data-ab-node', '1');
      spec.el.setAttribute('data-ab-kind', spec.kind);
      spec.el.setAttribute('data-ab-agent', spec.agent);
      spec.el.setAttribute('data-ab-state', flashPatch ? 'patched' : 'built');
      if (flashPatch) {
        (function (node) {
          scheduleTimer(function () {
            if (node.getAttribute('data-ab-state') === 'patched') {
              node.setAttribute('data-ab-state', 'built');
            }
          }, 420);
        })(spec.el);
      }
      if (spec.chart) setChartInstant(spec.chart);
    }
    state.sectionsState[sectionId] = 'built';
  }

  /* =========================================================================
     CONCURRENT MULTI-AGENT SUMMONING ENGINE
     ========================================================================= */
  async function summonItem(spec, token) {
    if (!spec || !spec.el) return;
    if (token !== state.runToken || state.instantMode) {
      return;
    }

    var el = spec.el;
    var agent = spec.agent || 'a';
    var visible = isElementInViewport(el);

    // Phase 1: Agent cursor glides in & snaps its own color-coded selection frame
    if (visible) {
      moveAgentToElement(agent, el, spec.verb);
      if (spec.showBox) {
        focusAgentSelection(agent, el, spec.tag + ' · ' + spec.verb);
      }
    }

    el.setAttribute('data-ab-state', 'selecting');

    if (visible) {
      var selectHold = spec.kind === 'panel' ? 235 : 175;
      if (!(await wait(selectHold, token))) return;
      pulseAgentClick(agent);
    }

    if (token !== state.runToken || state.instantMode) return;

    // Phase 2: Summon / Materialize
    if (spec.stream && visible) {
      var streamDur = spec.tag === '<h1.hero-title>' ? 620 : 310;
      var streamPromise = streamHeadingText(el, streamDur, token, agent);
      el.setAttribute('data-ab-state', 'building');
      await streamPromise;
      if (token !== state.runToken) return;
    } else {
      el.setAttribute('data-ab-state', 'building');
    }

    if (spec.countUp) {
      animateKpiNumber(el, token);
    }

    if (spec.chart) {
      triggerChartBuild(spec.chart);
    }

    // Settle element into clean native state after materialization pulse
    scheduleTimer(function () {
      if (token === state.runToken && el.getAttribute('data-ab-state') === 'building') {
        el.setAttribute('data-ab-state', 'built');
      }
    }, 420);
  }

  async function runAgentLane(agentId, items, startOffsetMs, sectionId, secEl, token) {
    if (!items || !items.length) return;
    if (startOffsetMs > 0) {
      if (!(await wait(startOffsetMs, token))) return;
    }

    var secLabel = sectionId === 'footer' ? 'footer' : '#' + sectionId;

    for (var i = 0; i < items.length; i++) {
      if (token !== state.runToken || state.instantMode) return;

      var spec = items[i];
      await summonItem(spec, token);
      if (token !== state.runToken) return;

      var activeN = Math.max(1, countActiveAgents());
      var prefix = activeN > 1 ? activeN + ' agents · ' : 'agent · ';
      updateHud(prefix + 'building ' + secLabel, true);

      var stillVisible = isElementInViewport(secEl);
      var stepWait = stillVisible ? Math.round(spec.delay * 1.45) : 14;
      if (!(await wait(stepWait, token))) return;
    }

    if (token !== state.runToken) return;

    var lastTargetEl = items[items.length - 1] && items[items.length - 1].el;
    scheduleTimer(function () {
      if (token === state.runToken && motion[agentId].sel.targetEl === lastTargetEl) {
        hideAgentSelection(agentId);
      }
    }, 180);
    scheduleTimer(function () {
      if (token === state.runToken && !motion[agentId].sel.visible) {
        hideAgentCursor(agentId);
      }
    }, 480);
  }

  async function runSectionBuild(sectionId, token) {
    if (token !== state.runToken) return;
    if (state.sectionsState[sectionId] === 'built') return;

    state.sectionsState[sectionId] = 'building';
    var waves = collectSectionWaves(sectionId);
    var allSpecs = collectAllSectionSpecs(sectionId);
    if (!allSpecs.length) {
      state.sectionsState[sectionId] = 'built';
      updateHud('agentic-build · synced', false);
      return;
    }

    for (var s = 0; s < allSpecs.length; s++) {
      var spec = allSpecs[s];
      if (!spec.el.hasAttribute('data-ab-node')) {
        spec.el.setAttribute('data-ab-node', '1');
        spec.el.setAttribute('data-ab-kind', spec.kind);
        spec.el.setAttribute('data-ab-agent', spec.agent);
        if (spec.stream) spec.el.setAttribute('data-ab-stream', '1');
        spec.el.setAttribute('data-ab-state', 'pending');
      }
    }

    var secEl = getSectionElement(sectionId);
    var secLabel = sectionId === 'footer' ? 'footer' : '#' + sectionId;

    for (var wIdx = 0; wIdx < waves.length; wIdx++) {
      if (token !== state.runToken || state.instantMode) return;

      var wave = waves[wIdx];
      var lanePromises = AGENT_IDS.map(function (id) {
        var laneItems = wave.lanes[id] || [];
        var offset = (wave.offsets && wave.offsets[id]) || 0;
        return runAgentLane(id, laneItems, offset, sectionId, secEl, token);
      });

      await Promise.all(lanePromises);
      if (token !== state.runToken) return;
    }

    // Guarantee every node settles to built
    for (var k = 0; k < allSpecs.length; k++) {
      (function (node) {
        if (node.getAttribute('data-ab-state') !== 'built') {
          scheduleTimer(function () {
            if (token === state.runToken) {
              node.setAttribute('data-ab-state', 'built');
            }
          }, 260);
        }
      })(allSpecs[k].el);
    }

    state.sectionsState[sectionId] = 'built';
    var allDone = SECTION_ORDER.every(function (sid) {
      return state.sectionsState[sid] === 'built';
    });
    updateHud(
      allDone ? 'agentic-build · synced' : 'mounted ' + secLabel,
      !allDone && state.activeQueue.length > 0
    );
  }

  /* =========================================================================
     SCROLL OBSERVER & TOKEN-SAFE PRIORITY QUEUE
     ========================================================================= */
  function enqueueSection(sectionId) {
    if (!state.enabled || state.instantMode) {
      revealSectionInstantly(sectionId, false);
      return;
    }
    if (state.sectionsState[sectionId] === 'built' || state.sectionsState[sectionId] === 'building') {
      return;
    }
    if (state.activeQueue.indexOf(sectionId) === -1) {
      state.activeQueue.push(sectionId);
    }
    processQueue();
  }

  async function processQueue() {
    var token = state.runToken;
    // Prevent duplicate loops for the SAME runToken, while allowing a fresh runToken to take over cleanly
    if (state.activeQueueToken === token) return;
    state.activeQueueToken = token;
    clearTimeout(state.idleTimer);

    try {
      while (state.activeQueue.length > 0) {
        if (token !== state.runToken || state.instantMode) return;

        state.activeQueue.sort(function (a, b) {
          var elA = getSectionElement(a);
          var elB = getSectionElement(b);
          var cy = window.innerHeight * 0.42;
          var dA = elA ? Math.abs(elA.getBoundingClientRect().top - cy) : 99999;
          var dB = elB ? Math.abs(elB.getBoundingClientRect().top - cy) : 99999;
          return dA - dB;
        });

        var nextId = state.activeQueue.shift();
        if (state.sectionsState[nextId] === 'built') continue;

        await runSectionBuild(nextId, token);
      }
    } finally {
      // CRITICAL: Only the current runToken may release the lock or schedule idle park!
      if (token === state.runToken) {
        state.activeQueueToken = 0;
        scheduleIdlePark(token);
      }
    }
  }

  function sweepViewportSections() {
    if (!state.enabled || state.instantMode || state.replayingToTop) return;

    var vh = window.innerHeight || 800;
    var atBottom =
      window.scrollY + vh >= document.documentElement.scrollHeight - 56;
    var busy = isQueueBusy();

    for (var i = 0; i < SECTION_ORDER.length; i++) {
      var sid = SECTION_ORDER[i];
      var st = state.sectionsState[sid];
      if (st === 'built') continue;
      // Watchdog: recover any orphaned 'building' section if queue is idle
      if (st === 'building' && !busy) {
        state.sectionsState[sid] = 'pending';
      }
      var el = getSectionElement(sid);
      if (!el) continue;
      var r = getStageBox(el);
      if (!r) continue;
      var in3D = document.body.classList.contains('fly3d-engaged');

      if (r.viewBottom < (in3D ? -140 : 40)) {
        revealSectionInstantly(sid, false);
        updateHud(null, isQueueBusy());
        continue;
      }

      var enterLine = sid === 'footer' || atBottom ? vh + 40 : (in3D ? vh * 1.05 : vh * 0.78);
      if (r.viewTop < enterLine && r.viewBottom > (in3D ? -140 : 24)) {
        enqueueSection(sid);
      }
    }
  }

  var scrollTickPending = false;
  function onScroll() {
    if (scrollTickPending) return;
    scrollTickPending = true;
    requestAnimationFrame(function () {
      scrollTickPending = false;
      sweepViewportSections();
    });
  }

  function setupObserver() {
    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(
        function (entries) {
          if (state.replayingToTop) return;
          for (var i = 0; i < entries.length; i++) {
            if (!entries[i].isIntersecting) continue;
            var sid = entries[i].target.getAttribute('id');
            if (sid) enqueueSection(sid);
          }
        },
        { rootMargin: '0px 0px -18% 0px', threshold: 0.02 }
      );

      var footerObs = new IntersectionObserver(
        function (entries) {
          if (state.replayingToTop) return;
          for (var i = 0; i < entries.length; i++) {
            if (entries[i].isIntersecting) enqueueSection('footer');
          }
        },
        { rootMargin: '0px', threshold: 0.01 }
      );

      for (var s = 0; s < SECTION_ORDER.length; s++) {
        var sid = SECTION_ORDER[s];
        var el = getSectionElement(sid);
        if (!el) continue;
        if (sid === 'footer') footerObs.observe(el);
        else obs.observe(el);
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  /* =========================================================================
     PUBLIC ACTIONS: COMPLETE ALL, REPLAY, REFRESH ON DYNAMIC RE-RENDER
     ========================================================================= */
  function completeAllInstantly() {
    state.instantMode = true;
    state.replayingToTop = false;
    state.runToken += 1;
    state.activeQueueToken = 0;
    cancelAllPending();
    state.activeQueue = [];

    for (var i = 0; i < SECTION_ORDER.length; i++) {
      revealSectionInstantly(SECTION_ORDER[i], false);
    }

    hideAllAgents();
    updateHud('agentic-build · synced', false);
  }

  function replayBuild() {
    if (prefersReducedMotion) return;

    state.instantMode = false;
    state.replayingToTop = true;
    state.runToken += 1;
    state.activeQueueToken = 0;
    cancelAllPending();
    state.activeQueue = [];
    hideAllAgents();

    // Jump straight to top without triggering intermediate sections during scroll
    if (window.scrollY > 0) {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      } catch (e) {
        var prevScrollBehavior = document.documentElement.style.scrollBehavior;
        document.documentElement.style.scrollBehavior = 'auto';
        window.scrollTo(0, 0);
        requestAnimationFrame(function () {
          document.documentElement.style.scrollBehavior = prevScrollBehavior;
        });
      }
    }

    for (var i = 0; i < SECTION_ORDER.length; i++) {
      var sid = SECTION_ORDER[i];
      state.sectionsState[sid] = 'pending';
      prepareSectionPending(sid);
    }

    updateHud('3 agents · restarting', true);

    var token = state.runToken;
    var waited = 0;
    function startOnceAtTop() {
      if (token !== state.runToken) return;
      if (window.scrollY > 12 && waited < 1200) {
        waited += 50;
        scheduleTimer(startOnceAtTop, 50);
        return;
      }
      for (var k = 0; k < SECTION_ORDER.length; k++) {
        var s = SECTION_ORDER[k];
        state.sectionsState[s] = 'pending';
        prepareSectionPending(s);
      }
      state.replayingToTop = false;
      enqueueSection('overview');
    }

    scheduleTimer(startOnceAtTop, 80);
  }

  function refreshSection(sectionId, opts) {
    if (!state.initialized || !state.enabled) return;
    var flash = Boolean(opts && opts.flash);
    var st = state.sectionsState[sectionId];

    if (st === 'built' || state.instantMode) {
      revealSectionInstantly(sectionId, flash);
      if (flash) {
        var el = getSectionElement(sectionId);
        if (el && isElementInViewport(el)) {
          moveAgentToElement('b', el, 'hot-reload');
          pulseAgentClick('b');
          updateHud('patched #' + sectionId, true);
          clearTimeout(state.hudResetTimer);
          state.hudResetTimer = setTimeout(function () {
            hideAgentCursor('b');
            var allDone = state.builtSectionsCount >= SECTION_ORDER.length;
            updateHud(allDone ? 'agentic-build · synced' : 'agentic-build · ready', false);
          }, 680);
        }
      }
    } else if (st === 'pending') {
      prepareSectionPending(sectionId);
    } else if (st === 'building') {
      cancelAllStreams();
      revealSectionInstantly(sectionId, true);
    }
  }

  function refreshAll(opts) {
    cancelAllStreams();
    for (var i = 0; i < SECTION_ORDER.length; i++) {
      refreshSection(SECTION_ORDER[i], opts);
    }
  }

  function focusSection(sectionId) {
    if (!state.initialized || !state.enabled || state.instantMode) return;
    var cleanId = String(sectionId || '').replace(/^#/, '');
    var idx = SECTION_ORDER.indexOf(cleanId);
    if (idx === -1) return;

    for (var i = 0; i < idx; i++) {
      if (state.sectionsState[SECTION_ORDER[i]] !== 'built') {
        revealSectionInstantly(SECTION_ORDER[i], false);
      }
    }
    var token = state.runToken;
    scheduleTimer(function () {
      if (token !== state.runToken) return;
      enqueueSection(cleanId);
      sweepViewportSections();
    }, 220);
  }

  /* =========================================================================
     BOOTSTRAP
     ========================================================================= */
  function init() {
    if (state.initialized) return;
    state.initialized = true;
    state.runToken = 1;

    document.documentElement.classList.remove('ab-preinit');

    if (prefersReducedMotion) {
      state.enabled = false;
      return;
    }

    document.documentElement.classList.add('ab-enabled');
    buildOverlayDom();

    for (var i = 0; i < SECTION_ORDER.length; i++) {
      var sid = SECTION_ORDER[i];
      state.sectionsState[sid] = 'pending';
      prepareSectionPending(sid);
    }

    document.querySelectorAll('a[href^="#"]').forEach(function (link) {
      link.addEventListener('click', function () {
        var href = link.getAttribute('href');
        if (href && href.length > 1) {
          focusSection(href.slice(1));
        }
      });
    });

    setupObserver();
    updateHud('3 agents · booting', true);

    var token = state.runToken;
    scheduleTimer(function () {
      if (token !== state.runToken) return;
      if (window.scrollY < 160) {
        enqueueSection('overview');
      }
      sweepViewportSections();
    }, 90);
  }

  window.AgenticBuild = {
    init: init,
    attachToStage: attachToStage,
    replay: replayBuild,
    completeAll: completeAllInstantly,
    refreshSection: refreshSection,
    refreshAll: refreshAll,
    focusSection: focusSection
  };
})();
