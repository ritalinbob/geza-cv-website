/**
 * Bklit-Inspired Zero-Dependency SVG Visualization Module
 * - Focus Evolution stacked bar/telemetry chart (2015–2026)
 * - Roles by Year interactive Gantt timeline with range filtering & diagonal SVG hatch
 * - Verified Ecosystem Capability Coverage horizontal bar chart
 * - Shared viewport-clamped popover tooltip (desktop hover + touch tap)
 */

(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var CURRENT_YEAR = 2026.92;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        el.setAttribute(k, String(attrs[k]));
      });
    }
    return el;
  }

  function getTooltipEl() {
    return document.getElementById('chart-tooltip');
  }

  function positionTooltip(evt) {
    var tt = getTooltipEl();
    if (!tt || tt.hidden) return;
    var pad = 14;
    var rect = tt.getBoundingClientRect();
    var x = (evt.clientX || 0) + 14;
    var y = (evt.clientY || 0) - rect.height - 12;

    if (x + rect.width + pad > window.innerWidth) {
      x = Math.max(pad, (evt.clientX || 0) - rect.width - 14);
    }
    if (y < pad) {
      y = Math.min(window.innerHeight - rect.height - pad, (evt.clientY || 0) + 16);
    }
    tt.style.left = Math.round(x) + 'px';
    tt.style.top = Math.round(y) + 'px';
  }

  function showTooltip(evt, html) {
    var tt = getTooltipEl();
    if (!tt) return;
    tt.innerHTML = html;
    tt.hidden = false;
    positionTooltip(evt);
  }

  function hideTooltip() {
    var tt = getTooltipEl();
    if (tt) tt.hidden = true;
  }

  // Dismiss tooltip when tapping outside charts on touch devices
  document.addEventListener('pointerdown', function (e) {
    if (!e.target.closest('.chart-stage')) {
      hideTooltip();
    }
  });

  function addHatchDefs(svg, prefix) {
    var defs = svgEl('defs');

    var pNeutral = svgEl('pattern', {
      id: prefix + '-hatch-neutral',
      width: 6,
      height: 6,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)'
    });
    pNeutral.appendChild(svgEl('rect', {
      width: 6,
      height: 6,
      fill: 'var(--accent-neutral-soft)'
    }));
    pNeutral.appendChild(svgEl('line', {
      x1: 0, y1: 0, x2: 0, y2: 6,
      stroke: 'var(--chart-hatch)',
      'stroke-width': 2
    }));
    defs.appendChild(pNeutral);

    var pTrack = svgEl('pattern', {
      id: prefix + '-hatch-track',
      width: 6,
      height: 6,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)'
    });
    pTrack.appendChild(svgEl('line', {
      x1: 0, y1: 0, x2: 0, y2: 6,
      stroke: 'var(--chart-grid)',
      'stroke-width': 1.5
    }));
    defs.appendChild(pTrack);

    svg.appendChild(defs);
  }

  /* =========================================================================
     CHART 1: HERO KPI TELEMETRY BREAKDOWN (SEGMENTED PROPORTIONAL BARS)
     Directly visualizes the 4 KPI cards above with interactive cross-highlight
     ========================================================================= */
  function renderKpiTelemetry(container, legendEl, data, lang) {
    if (!container || !data || !data.rows) return;
    container.innerHTML = '';

    var rows = data.rows;
    var maxUnits = data.maxUnits || 10;

    if (legendEl) {
      var lblPlatform = lang === 'de' ? 'Plattform & Auto' : (lang === 'hu' ? 'Platform & Auto' : 'Platform & Auto');
      var lblInt = lang === 'de' ? 'Integrationen' : (lang === 'hu' ? 'Integrációk' : 'Integrations');
      var lblMcp = lang === 'de' ? 'Live MCP' : (lang === 'hu' ? 'Élő MCP' : 'Live MCP');
      legendEl.innerHTML =
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--accent-primary)"></span><span>' + escapeHtml(lblPlatform) + '</span></span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--accent-secondary)"></span><span>' + escapeHtml(lblInt) + '</span></span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--status-live)"></span><span>' + escapeHtml(lblMcp) + '</span></span>';
    }

    var W = 480;
    var padL = 112;
    var padR = 66;
    var padT = 8;
    var padB = 10;
    var rowH = 30;
    var plotW = W - padL - padR;
    var H = padT + rows.length * rowH + padB;

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      class: 'kpi-telemetry-svg',
      role: 'img',
      'aria-label': 'Interactive KPI telemetry breakdown chart'
    });

    // Subtle vertical architectural guide gridlines
    [0, 2, 4, 6, 8, 10].forEach(function (tick) {
      var x = padL + (tick / maxUnits) * plotW;
      svg.appendChild(svgEl('line', {
        x1: x.toFixed(1),
        y1: padT - 2,
        x2: x.toFixed(1),
        y2: H - padB,
        stroke: 'var(--chart-grid)',
        'stroke-width': 1,
        'stroke-dasharray': tick === 0 ? 'none' : '2.5 3'
      }));
    });

    var rowGroups = {};

    function setKpiHighlight(kpiId, active) {
      var kpiCells = document.querySelectorAll('#hero-kpi-grid .kpi-cell');
      kpiCells.forEach(function (cell) {
        var matches = active && cell.getAttribute('data-kpi-id') === kpiId;
        cell.classList.toggle('is-kpi-active', matches);
      });
      Object.keys(rowGroups).forEach(function (id) {
        rowGroups[id].classList.toggle('is-row-active', active && id === kpiId);
        rowGroups[id].classList.toggle('is-row-dimmed', active && id !== kpiId);
      });
    }

    rows.forEach(function (row, rIdx) {
      var cy = padT + rIdx * rowH + rowH / 2;
      var barH = 14;
      var rowLabel = (row.label && (row.label[lang] || row.label.en)) || '';

      var g = svgEl('g', {
        class: 'kpi-chart-row',
        'data-kpi-row': row.kpiId
      });
      rowGroups[row.kpiId] = g;

      // Full-row invisible hover zone
      var rowHit = svgEl('rect', {
        x: 0,
        y: (padT + rIdx * rowH).toFixed(1),
        width: W,
        height: rowH,
        fill: 'transparent',
        style: 'cursor: pointer;'
      });
      g.appendChild(rowHit);

      // Left row label
      var lbl = svgEl('text', {
        x: 0,
        y: (cy + 3.8).toFixed(1),
        class: 'svg-kpi-row-label'
      });
      lbl.textContent = rowLabel;
      g.appendChild(lbl);

      // Recessed background track
      g.appendChild(svgEl('rect', {
        x: padL,
        y: (cy - barH / 2).toFixed(1),
        width: plotW,
        height: barH,
        rx: 4,
        fill: 'var(--bg-elevated)',
        opacity: 0.7
      }));

      // Build concrete named segments proportional to real units
      var segs = row.segments || [];
      var segGap = 2.5;
      var cursorX = padL;

      function buildRowTipHtml(activeSeg) {
        var dotColor = 'var(' + row.colorVar + ')';
        var header =
          '<div class="tt-head">' +
            '<span class="tt-label"><span class="tt-dot" style="background:' + dotColor + '"></span>' +
            escapeHtml(rowLabel) + '</span> · ' + escapeHtml(row.badge) +
          '</div>';

        if (activeSeg) {
          var detailStr = activeSeg.detail
            ? (typeof activeSeg.detail === 'string' ? activeSeg.detail : (activeSeg.detail[lang] || activeSeg.detail.en))
            : '';
          var activeHtml =
            '<div class="tt-row">' +
              '<span class="tt-val">' + escapeHtml(activeSeg.name) + '</span>' +
              (row.kpiId === 'kpi-years' && activeSeg.span ? '<span class="tt-label">~' + activeSeg.span + 'y</span>' : '') +
            '</div>' +
            (detailStr ? '<div class="tt-row"><span class="tt-label">' + escapeHtml(detailStr) + '</span></div>' : '');
          var allNames = segs.map(function (s) { return s.name; }).join(' · ');
          return header + activeHtml + '<div class="tt-note">' + escapeHtml(allNames) + '</div>';
        }

        var listHtml = segs.slice(0, 6).map(function (s) {
          return (
            '<div class="tt-row">' +
              '<span class="tt-val">' + escapeHtml(s.name) + '</span>' +
              (row.kpiId === 'kpi-years' && s.span ? '<span class="tt-label">~' + s.span + 'y</span>' : '') +
            '</div>'
          );
        }).join('');
        var extra = segs.length > 6
          ? '<div class="tt-note">' + escapeHtml(segs.map(function (s) { return s.name; }).join(' · ')) + '</div>'
          : '';
        return header + (segs.length > 6 ? '<div class="tt-note" style="border:none;margin:0;padding:0;">' + escapeHtml(segs.map(function (s) { return s.name; }).join(' · ')) + '</div>' : listHtml + extra);
      }

      segs.forEach(function (seg, sIdx) {
        var spanUnits = seg.span || 1;
        var rawW = (spanUnits / maxUnits) * plotW;
        var segW = Math.max(6, rawW - segGap);

        var rect = svgEl('rect', {
          x: cursorX.toFixed(1),
          y: (cy - barH / 2).toFixed(1),
          width: segW.toFixed(1),
          height: barH,
          rx: 3,
          fill: 'var(' + row.colorVar + ')',
          opacity: row.softTone ? '0.76' : '0.94',
          class: 'kpi-seg-bar',
          'data-ab-bar': '1',
          style: 'transition-delay:' + (rIdx * 65 + sIdx * 26) + 'ms; cursor: pointer;'
        });

        rect.addEventListener('pointerenter', function (evt) {
          setKpiHighlight(row.kpiId, true);
          rect.setAttribute('opacity', '1');
          showTooltip(evt, buildRowTipHtml(seg));
        });
        rect.addEventListener('pointermove', positionTooltip);
        rect.addEventListener('pointerleave', function () {
          rect.setAttribute('opacity', row.softTone ? '0.76' : '0.94');
          setKpiHighlight(null, false);
          hideTooltip();
        });
        rect.addEventListener('click', function (evt) {
          evt.stopPropagation();
          showTooltip(evt, buildRowTipHtml(seg));
        });

        g.appendChild(rect);
        cursorX += rawW;
      });

      // Right value badge
      var valTxt = svgEl('text', {
        x: (W - 2).toFixed(1),
        y: (cy + 3.8).toFixed(1),
        'text-anchor': 'end',
        class: 'svg-kpi-val-label'
      });
      valTxt.textContent = row.badge;
      g.appendChild(valTxt);

      rowHit.addEventListener('pointerenter', function (evt) {
        setKpiHighlight(row.kpiId, true);
        showTooltip(evt, buildRowTipHtml(null));
      });
      rowHit.addEventListener('pointermove', positionTooltip);
      rowHit.addEventListener('pointerleave', function () {
        setKpiHighlight(null, false);
        hideTooltip();
      });
      rowHit.addEventListener('click', function (evt) {
        evt.stopPropagation();
        showTooltip(evt, buildRowTipHtml(null));
      });

      svg.appendChild(g);
    });

    container.appendChild(svg);

    // Wire KPI cards above to cross-highlight corresponding graph row below
    var kpiCells = document.querySelectorAll('#hero-kpi-grid .kpi-cell');
    kpiCells.forEach(function (cell) {
      var kpiId = cell.getAttribute('data-kpi-id');
      if (!kpiId || !rowGroups[kpiId]) return;
      cell.onpointerenter = function () { setKpiHighlight(kpiId, true); };
      cell.onpointerleave = function () { setKpiHighlight(null, false); };
    });
  }

  /* =========================================================================
     CHART 2: ROLES BY YEAR (INTERACTIVE SVG GANTT TIMELINE)
     ========================================================================= */
  function renderRolesGantt(container, legendEl, roles, rangeVal, lang, ui) {
    if (!container || !roles) return;
    container.innerHTML = '';

    if (legendEl) {
      legendEl.innerHTML =
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--accent-primary)"></span><span>' + escapeHtml(ui.legendCore) + '</span></span>' +
        '<span class="legend-item"><span class="legend-swatch hatched"></span><span>' + escapeHtml(ui.legendEarly) + '</span></span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--ink-primary);width:2px;height:10px;border-radius:0;"></span><span>' + escapeHtml(ui.legendNow) + '</span></span>';
    }

    var minYear = 2015;
    if (rangeVal === '3') minYear = 2023;
    else if (rangeVal === '5') minYear = 2021;
    else if (rangeVal === '8') minYear = 2018;

    var maxYear = 2027.2;
    var span = maxYear - minYear;

    var visibleRoles = roles.filter(function (r) {
      return r.endYear > minYear;
    });

    var W = 960;
    var rowH = 36;
    var padL = 176;
    var padR = 32;
    var padT = 18;
    var padB = 30;
    var plotW = W - padL - padR;
    var H = padT + visibleRoles.length * rowH + padB;

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      role: 'img',
      'aria-label': 'Career roles timeline Gantt chart'
    });
    addHatchDefs(svg, 'gantt');

    function xFor(year) {
      var clamped = Math.max(minYear, Math.min(maxYear, year));
      return padL + ((clamped - minYear) / span) * plotW;
    }

    // Vertical year dashed gridlines
    var startTick = Math.ceil(minYear);
    var endTick = 2027;
    var tickStep = span > 8 ? 2 : 1;
    for (var yr = startTick; yr <= endTick; yr += tickStep) {
      var gx = xFor(yr);
      svg.appendChild(svgEl('line', {
        x1: gx.toFixed(1),
        y1: padT - 4,
        x2: gx.toFixed(1),
        y2: H - padB,
        stroke: 'var(--chart-grid)',
        'stroke-width': 1,
        'stroke-dasharray': '3 3'
      }));
      var tLbl = svgEl('text', {
        x: gx.toFixed(1),
        y: H - 8,
        'text-anchor': 'middle',
        class: 'svg-axis-label'
      });
      tLbl.textContent = String(yr);
      svg.appendChild(tLbl);
    }

    // Baseline
    svg.appendChild(svgEl('line', {
      x1: padL,
      y1: H - padB,
      x2: W - padR,
      y2: H - padB,
      stroke: 'var(--border-hairline)',
      'stroke-width': 1
    }));

    // Role bars
    visibleRoles.forEach(function (r, idx) {
      var cy = padT + idx * rowH + rowH / 2;
      var barH = 18;
      var x1 = xFor(r.startYear);
      var x2 = xFor(r.present ? CURRENT_YEAR : r.endYear);
      var bw = Math.max(10, x2 - x1);

      // Subtle row divider
      if (idx > 0) {
        svg.appendChild(svgEl('line', {
          x1: 0, y1: padT + idx * rowH, x2: W - padR, y2: padT + idx * rowH,
          stroke: 'var(--border-hairline)',
          'stroke-width': 0.75,
          opacity: 0.65
        }));
      }

      // Company label
      var labelText = r.company.length > 22 ? r.company.slice(0, 21) + '…' : r.company;
      var lbl = svgEl('text', {
        x: 0,
        y: cy + 4,
        class: 'svg-row-label'
      });
      lbl.textContent = labelText;
      svg.appendChild(lbl);

      // Background subtle track
      svg.appendChild(svgEl('rect', {
        x: padL,
        y: (cy - barH / 2).toFixed(1),
        width: plotW,
        height: barH,
        rx: 4,
        fill: 'var(--bg-elevated)',
        opacity: 0.5
      }));

      // Active role bar
      var isEarly = r.track === 'early';
      var fillVal = isEarly
        ? 'url(#gantt-hatch-neutral)'
        : (r.present ? 'var(--accent-primary)' : 'var(--accent-secondary)');

      var bar = svgEl('rect', {
        x: x1.toFixed(1),
        y: (cy - barH / 2).toFixed(1),
        width: bw.toFixed(1),
        height: barH,
        rx: 4,
        fill: fillVal,
        stroke: isEarly ? 'var(--accent-neutral)' : 'none',
        'stroke-width': isEarly ? 1 : 0,
        class: 'svg-interactive-bar',
        tabindex: '0',
        role: 'button',
        'aria-label': r.company + ', ' + (r.period[lang] || r.period.en)
      });

      var tenureYears = ((r.present ? CURRENT_YEAR : r.endYear) - r.startYear).toFixed(1);
      var buildTip = function () {
        return (
          '<div class="tt-head">' + escapeHtml(r.period[lang] || r.period.en) + ' · ~' + tenureYears + 'y</div>' +
          '<div class="tt-row"><span class="tt-val">' + escapeHtml(r.role[lang] || r.role.en) + '</span></div>' +
          '<div class="tt-row"><span class="tt-label">' + escapeHtml(r.company) + ' · ' + escapeHtml(r.location[lang] || r.location.en) + '</span></div>' +
          '<div class="tt-note">' + escapeHtml((r.technologies || []).slice(0, 4).join(' · ')) + '</div>'
        );
      };

      bar.addEventListener('pointerenter', function (evt) { showTooltip(evt, buildTip()); });
      bar.addEventListener('pointermove', positionTooltip);
      bar.addEventListener('pointerleave', hideTooltip);
      bar.addEventListener('click', function (evt) {
        evt.stopPropagation();
        showTooltip(evt, buildTip());
      });

      svg.appendChild(bar);

      // Duration micro-label on bar right if space allows
      if (x2 + 34 < W) {
        var dur = svgEl('text', {
          x: (x2 + 7).toFixed(1),
          y: cy + 4,
          class: 'svg-axis-label'
        });
        dur.textContent = tenureYears + 'y';
        svg.appendChild(dur);
      }
    });

    // NOW marker line
    var nowX = xFor(CURRENT_YEAR);
    svg.appendChild(svgEl('line', {
      x1: nowX.toFixed(1),
      y1: padT - 8,
      x2: nowX.toFixed(1),
      y2: H - padB,
      stroke: 'var(--ink-primary)',
      'stroke-width': 1.25
    }));
    var nowPill = svgEl('rect', {
      x: (nowX - 18).toFixed(1),
      y: 0,
      width: 36,
      height: 15,
      rx: 3,
      fill: 'var(--ink-primary)'
    });
    svg.appendChild(nowPill);
    var nowTxt = svgEl('text', {
      x: nowX.toFixed(1),
      y: 10.5,
      'text-anchor': 'middle',
      style: 'font-family:var(--font-mono);font-size:9px;font-weight:700;fill:var(--bg-surface);'
    });
    nowTxt.textContent = (ui.legendNow || 'NOW').toUpperCase().slice(0, 5);
    svg.appendChild(nowTxt);

    container.appendChild(svg);
  }

  /* =========================================================================
     CHART 3: INTERACTIVE PHYSICS-DRIVEN ECOSYSTEM GRAPH (NO METRICS)
     Floating non-overlapping buzzword nodes with gentle drift, elastic
     collisions, faint cluster edges, domain filtering, and pointer dragging.
     ========================================================================= */
  var activeGraphCleanup = null;

  function renderEcosystemGraph(container, capabilities, lang) {
    if (!container || !capabilities) return;
    if (typeof activeGraphCleanup === 'function') {
      activeGraphCleanup();
      activeGraphCleanup = null;
    }
    container.innerHTML = '';

    // Filter bar for cluster highlighting
    var activeFilter = 'all';
    var allLabel = lang === 'de' ? 'Alle' : (lang === 'hu' ? 'Összes' : 'All');
    var filterBar = document.createElement('div');
    filterBar.className = 'graph-filter-bar';

    var filterDefs = [{ id: 'all', label: allLabel, colorVar: null }].concat(
      capabilities.map(function (c) {
        return { id: c.id, label: c.title[lang] || c.title.en, colorVar: c.colorVar };
      })
    );

    filterDefs.forEach(function (fd) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = fd.id === 'all' ? 'graph-filter-btn active' : 'graph-filter-btn';
      btn.setAttribute('data-cluster', fd.id);
      if (fd.colorVar) {
        btn.innerHTML = '<span class="graph-filter-dot" style="background:var(' + fd.colorVar + ')"></span>' + escapeHtml(fd.label);
      } else {
        btn.textContent = fd.label;
      }
      btn.addEventListener('click', function () {
        activeFilter = fd.id;
        filterBar.querySelectorAll('.graph-filter-btn').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-cluster') === activeFilter);
        });
        applyHighlight();
      });
      filterBar.appendChild(btn);
    });
    container.appendChild(filterBar);

    // Graph stage viewport
    var stage = document.createElement('div');
    stage.className = 'graph-canvas-wrap';
    container.appendChild(stage);

    var W = 640;
    var H = 390;

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      class: 'ecosystem-graph-svg',
      role: 'img',
      'aria-label': 'Interactive ecosystem buzzword graph'
    });
    stage.appendChild(svg);

    var edgeLayer = svgEl('g', { class: 'graph-edges' });
    var nodeLayer = svgEl('g', { class: 'graph-nodes' });
    svg.appendChild(edgeLayer);
    svg.appendChild(nodeLayer);

    // Measure text width accurately using a scratch canvas
    var measureCanvas = document.createElement('canvas');
    var measureCtx = measureCanvas.getContext('2d');
    if (measureCtx) {
      measureCtx.font = '500 11px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    }
    function textWidth(str) {
      if (measureCtx) return Math.ceil(measureCtx.measureText(str).width);
      return str.length * 6.5;
    }

    // Soft cluster anchor targets in 2x2 quadrants
    var anchors = [
      { x: W * 0.27, y: H * 0.28 },
      { x: W * 0.73, y: H * 0.28 },
      { x: W * 0.27, y: H * 0.72 },
      { x: W * 0.73, y: H * 0.72 }
    ];

    // Build nodes
    var nodes = [];
    var edges = [];
    var padX = 10;
    var nodeH = 24;
    var gap = 6; // Guaranteed breathing space so buzzwords never touch

    capabilities.forEach(function (cap, cIdx) {
      var anchor = anchors[cIdx % anchors.length];
      var clusterNodes = [];
      cap.items.forEach(function (label, iIdx) {
        var tw = textWidth(label);
        var w = Math.max(54, tw + padX * 2 + 10);
        var angle = (iIdx / Math.max(1, cap.items.length)) * Math.PI * 2 + cIdx * 0.8;
        var spread = 42 + (iIdx % 3) * 20;
        var nx = Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, anchor.x + Math.cos(angle) * spread));
        var ny = Math.max(nodeH / 2 + 12, Math.min(H - nodeH / 2 - 12, anchor.y + Math.sin(angle) * spread));

        var node = {
          id: cap.id + '-' + iIdx,
          label: label,
          cluster: cap.id,
          colorVar: cap.colorVar,
          x: nx,
          y: ny,
          vx: (Math.cos(angle * 1.7 + cIdx) * 14),
          vy: (Math.sin(angle * 1.3 + iIdx) * 14),
          w: w,
          h: nodeH,
          hx: w / 2 + gap,
          hy: nodeH / 2 + gap,
          anchorX: anchor.x,
          anchorY: anchor.y,
          phase: cIdx * 2.1 + iIdx * 1.37
        };
        nodes.push(node);
        clusterNodes.push(node);
      });

      // Connect nodes within cluster in a clean sparse ring + hub link
      for (var k = 0; k < clusterNodes.length; k++) {
        var next = clusterNodes[(k + 1) % clusterNodes.length];
        edges.push({ a: clusterNodes[k], b: next, cluster: cap.id, colorVar: cap.colorVar });
        if (k > 1 && k % 2 === 0) {
          edges.push({ a: clusterNodes[0], b: clusterNodes[k], cluster: cap.id, colorVar: cap.colorVar });
        }
      }
    });

    // Subtle cross-cluster bridge edges (graph-view connectivity)
    if (capabilities.length >= 4) {
      var firstOf = function (cid) {
        for (var j = 0; j < nodes.length; j++) if (nodes[j].cluster === cid) return nodes[j];
        return null;
      };
      var n0 = firstOf(capabilities[0].id);
      var n1 = firstOf(capabilities[1].id);
      var n2 = firstOf(capabilities[2].id);
      var n3 = firstOf(capabilities[3].id);
      if (n0 && n1) edges.push({ a: n0, b: n1, cluster: 'bridge', colorVar: '--border-strong' });
      if (n1 && n2) edges.push({ a: n1, b: n2, cluster: 'bridge', colorVar: '--border-strong' });
      if (n2 && n3) edges.push({ a: n2, b: n3, cluster: 'bridge', colorVar: '--border-strong' });
      if (n3 && n0) edges.push({ a: n3, b: n0, cluster: 'bridge', colorVar: '--border-strong' });
    }

    // Create SVG edge elements
    edges.forEach(function (edge) {
      edge.el = svgEl('line', {
        class: 'graph-edge',
        stroke: edge.cluster === 'bridge' ? 'var(--border-strong)' : 'var(' + edge.colorVar + ')'
      });
      edgeLayer.appendChild(edge.el);
    });

    // Hover & Drag state
    var hoveredNode = null;
    var draggedNode = null;
    var dragOffsetX = 0;
    var dragOffsetY = 0;
    var lastPointerX = 0;
    var lastPointerY = 0;

    function clientToSvg(evt) {
      var rect = svg.getBoundingClientRect();
      return {
        x: ((evt.clientX - rect.left) / rect.width) * W,
        y: ((evt.clientY - rect.top) / rect.height) * H
      };
    }

    function applyHighlight() {
      nodes.forEach(function (n) {
        var dimmed = false;
        var emphasized = false;
        if (hoveredNode) {
          var isSame = n === hoveredNode;
          var isNeighbor = edges.some(function (e) {
            return (e.a === hoveredNode && e.b === n) || (e.b === hoveredNode && e.a === n);
          });
          emphasized = isSame || isNeighbor;
          dimmed = !emphasized;
        } else if (activeFilter !== 'all') {
          emphasized = n.cluster === activeFilter;
          dimmed = !emphasized;
        }
        n.el.classList.toggle('is-dimmed', dimmed);
        n.el.classList.toggle('is-active', emphasized);
      });

      edges.forEach(function (e) {
        var active = false;
        var dimmed = false;
        if (hoveredNode) {
          active = (e.a === hoveredNode || e.b === hoveredNode);
          dimmed = !active;
        } else if (activeFilter !== 'all') {
          active = e.cluster === activeFilter;
          dimmed = !active;
        }
        e.el.classList.toggle('is-active', active);
        e.el.classList.toggle('is-dimmed', dimmed);
      });
    }

    // Create SVG node elements
    nodes.forEach(function (n) {
      var g = svgEl('g', { class: 'graph-node' });
      var rect = svgEl('rect', {
        x: (-n.w / 2).toFixed(1),
        y: (-n.h / 2).toFixed(1),
        width: n.w.toFixed(1),
        height: n.h.toFixed(1),
        rx: 12,
        class: 'graph-pill'
      });
      var dot = svgEl('circle', {
        cx: (-n.w / 2 + 10).toFixed(1),
        cy: 0,
        r: 2.8,
        fill: 'var(' + n.colorVar + ')'
      });
      var txt = svgEl('text', {
        x: (-n.w / 2 + 17.5).toFixed(1),
        y: 3.6,
        class: 'graph-label'
      });
      txt.textContent = n.label;

      g.appendChild(rect);
      g.appendChild(dot);
      g.appendChild(txt);
      nodeLayer.appendChild(g);
      n.el = g;

      g.addEventListener('pointerenter', function () {
        if (!draggedNode) {
          hoveredNode = n;
          applyHighlight();
        }
      });
      g.addEventListener('pointerleave', function () {
        if (!draggedNode && hoveredNode === n) {
          hoveredNode = null;
          applyHighlight();
        }
      });
      g.addEventListener('pointerdown', function (evt) {
        evt.preventDefault();
        var pt = clientToSvg(evt);
        draggedNode = n;
        hoveredNode = n;
        dragOffsetX = n.x - pt.x;
        dragOffsetY = n.y - pt.y;
        lastPointerX = pt.x;
        lastPointerY = pt.y;
        g.classList.add('is-dragging');
        if (g.setPointerCapture) {
          try { g.setPointerCapture(evt.pointerId); } catch (e) {}
        }
        applyHighlight();
      });
    });

    function onPointerMove(evt) {
      if (!draggedNode) return;
      var pt = clientToSvg(evt);
      var vx = (pt.x - lastPointerX) * 28;
      var vy = (pt.y - lastPointerY) * 28;
      draggedNode.x = Math.max(draggedNode.hx + 4, Math.min(W - draggedNode.hx - 4, pt.x + dragOffsetX));
      draggedNode.y = Math.max(draggedNode.hy + 4, Math.min(H - draggedNode.hy - 4, pt.y + dragOffsetY));
      draggedNode.vx = Math.max(-160, Math.min(160, vx));
      draggedNode.vy = Math.max(-160, Math.min(160, vy));
      lastPointerX = pt.x;
      lastPointerY = pt.y;
    }

    function onPointerUp() {
      if (!draggedNode) return;
      draggedNode.el.classList.remove('is-dragging');
      draggedNode = null;
      hoveredNode = null;
      applyHighlight();
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Physics solver step: gentle drift + soft cluster attraction + exact pill collision separation
    function resolveCollisions(iterations) {
      var margin = 6;
      for (var iter = 0; iter < iterations; iter++) {
        for (var i = 0; i < nodes.length; i++) {
          var a = nodes[i];
          for (var j = i + 1; j < nodes.length; j++) {
            var b = nodes[j];
            var dx = b.x - a.x;
            var dy = b.y - a.y;
            var overlapX = (a.hx + b.hx) - Math.abs(dx);
            var overlapY = (a.hy + b.hy) - Math.abs(dy);

            if (overlapX > 0 && overlapY > 0) {
              // Separate along minimum penetration axis & bounce velocities gently
              if (overlapX < overlapY) {
                var sx = dx >= 0 ? 1 : -1;
                var pushX = overlapX * 0.52;
                if (a !== draggedNode) a.x -= sx * pushX;
                if (b !== draggedNode) b.x += sx * pushX;
                var rvx = b.vx - a.vx;
                if (rvx * sx < 0) {
                  var impX = -(1 + 0.45) * rvx * 0.5;
                  if (a !== draggedNode) a.vx -= impX;
                  if (b !== draggedNode) b.vx += impX;
                }
              } else {
                var sy = dy >= 0 ? 1 : -1;
                var pushY = overlapY * 0.52;
                if (a !== draggedNode) a.y -= sy * pushY;
                if (b !== draggedNode) b.y += sy * pushY;
                var rvy = b.vy - a.vy;
                if (rvy * sy < 0) {
                  var impY = -(1 + 0.45) * rvy * 0.5;
                  if (a !== draggedNode) a.vy -= impY;
                  if (b !== draggedNode) b.vy += impY;
                }
              }
            }
          }

          // Keep strictly inside bounds with soft wall bounce
          if (a !== draggedNode) {
            if (a.x < a.hx + margin) {
              a.x = a.hx + margin;
              a.vx = Math.abs(a.vx) * 0.65;
            } else if (a.x > W - a.hx - margin) {
              a.x = W - a.hx - margin;
              a.vx = -Math.abs(a.vx) * 0.65;
            }
            if (a.y < a.hy + margin) {
              a.y = a.hy + margin;
              a.vy = Math.abs(a.vy) * 0.65;
            } else if (a.y > H - a.hy - margin) {
              a.y = H - a.hy - margin;
              a.vy = -Math.abs(a.vy) * 0.65;
            }
          }
        }
      }
    }

    function drawFrame() {
      for (var i = 0; i < edges.length; i++) {
        var e = edges[i];
        e.el.setAttribute('x1', e.a.x.toFixed(1));
        e.el.setAttribute('y1', e.a.y.toFixed(1));
        e.el.setAttribute('x2', e.b.x.toFixed(1));
        e.el.setAttribute('y2', e.b.y.toFixed(1));
      }
      for (var j = 0; j < nodes.length; j++) {
        var n = nodes[j];
        n.el.setAttribute('transform', 'translate(' + n.x.toFixed(1) + ',' + n.y.toFixed(1) + ')');
      }
    }

    // Pre-settle initial layout so frame 0 has zero overlap
    resolveCollisions(28);
    drawFrame();

    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var rafId = null;
    var isVisible = true;
    var lastTime = performance.now();

    function tick(now) {
      if (!isVisible) {
        rafId = null;
        return;
      }
      var dt = Math.min(0.032, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;
      var tSec = now * 0.0007;

      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n === draggedNode) continue;

        // Gentle organic ambient drift + very soft pull toward quadrant anchor
        var driftX = Math.cos(tSec + n.phase) * 7.5;
        var driftY = Math.sin(tSec * 0.85 + n.phase * 1.3) * 7.5;
        var pullX = (n.anchorX - n.x) * 0.14;
        var pullY = (n.anchorY - n.y) * 0.14;

        n.vx = (n.vx + (driftX + pullX) * dt) * 0.985;
        n.vy = (n.vy + (driftY + pullY) * dt) * 0.985;

        // Cap idle speed for calm, refined floating motion
        var speed = Math.hypot(n.vx, n.vy);
        var maxV = 34;
        if (speed > maxV) {
          n.vx = (n.vx / speed) * maxV;
          n.vy = (n.vy / speed) * maxV;
        }

        n.x += n.vx * dt;
        n.y += n.vy * dt;
      }

      resolveCollisions(3);
      drawFrame();
      rafId = requestAnimationFrame(tick);
    }

    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    // Pause physics when scrolled out of viewport
    var visObserver = null;
    if ('IntersectionObserver' in window && !reducedMotion) {
      visObserver = new IntersectionObserver(function (entries) {
        isVisible = entries[0] && entries[0].isIntersecting;
        if (isVisible && !rafId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      }, { threshold: 0.05 });
      visObserver.observe(stage);
    }

    activeGraphCleanup = function () {
      if (rafId) cancelAnimationFrame(rafId);
      if (visObserver) visObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  window.LandingCharts = {
    renderKpiTelemetry: renderKpiTelemetry,
    renderFocusEvolution: renderKpiTelemetry,
    renderRolesGantt: renderRolesGantt,
    renderEcosystemGraph: renderEcosystemGraph,
    hideTooltip: hideTooltip
  };
})();
