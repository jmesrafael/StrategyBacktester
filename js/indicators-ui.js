// indicators-ui.js — IndicatorManager: registry + dropdown panel + legend + badge
// Math lives in indicators.js (sma / ema / maLineData). This module owns the
// indicator instances, their chart series handles, the Indicators dropdown UI,
// the top-left legend watermark, and sessionStorage persistence.

const IndicatorManager = (() => {
  let chart, button, badgeEl, chartHost, getCandles;
  let panel, legendEl, cfgPopup;
  let instances = [];            // [{id,type,visible,params}]
  const handles = new Map();     // id -> ChartView line handle (ma only)
  let idSeq = 1;
  let lastCandles = [];

  // registry of indicator types (extend here to add more)
  const REGISTRY = {
    ma: {
      name: 'Moving Average',
      label: (p) => `${p.maType} ${p.period}`,
      defaults: (n) => ({ period: 14, maType: 'SMA',
        color: CFG.MA_COLORS[n % CFG.MA_COLORS.length], lineWidth: 1 }),
    },
    rsi: {
      name: 'RSI',
      label: (p) => `RSI ${p.period}`,
      defaults: () => ({ period: 14, color: '#7e57c2', lineWidth: 1,
        overbought: 70, oversold: 30 }),
    },
    bb: {
      name: 'Bollinger Bands',
      label: (p) => `BB ${p.period} ${p.mult}`,
      defaults: () => ({ period: 20, mult: 2, color: '#42a5f5', lineWidth: 1 }),
    },
    volume: { name: 'Volume', label: () => 'Volume', defaults: () => ({}) },
    fvg: {
      name: '⚡ VolHi / FVG',
      label: () => '⚡ VolHi/FVG',
      defaults: () => ({ ...FVGIndicator.getDefaults() }),
    },
    smc: {
      name: '📐 SMC Toolkit (NY · PDH/PDL · FVG · CHoCH)',
      label: (p) => SMCIndicator.label(p),
      defaults: () => ({ ...SMCIndicator.getDefaults() }),
    },
    // The three bot indicators (each runs the VPS bot's own engine). The old generic "BB Breakout 3R" indicator was removed from the list.
    bbn: {
      name: '🎯 BB-CORE (entry · SL · time exit)',
      label: (p) => BBNIndicator.label(p),
      defaults: () => ({ ...BBNIndicator.getDefaults() }),
    },
    icx: {
      name: '🧭 I-CORE (entry · SL · trailing stop)',
      label: (p) => ICXIndicator.label(p),
      defaults: () => ({ ...ICXIndicator.getDefaults() }),
    },
    tcx: {
      name: '🔱 T-CORE (entry · SL · trailing stop)',
      label: (p) => TCXIndicator.label(p),
      defaults: () => ({ ...TCXIndicator.getDefaults() }),
    },
  };
  // the setup indicators (one shared overlay each, a performance calendar each)
  const SETUPS = { bbn: () => BBNIndicator, icx: () => ICXIndicator, tcx: () => TCXIndicator };

  const RSI_PANE = 1;   // stacked sub-pane below the main price/volume pane

  // ---- init ----------------------------------------------------------------
  function init(opts) {
    chart = opts.chart; button = opts.button; badgeEl = opts.badge;
    chartHost = opts.chartHost; getCandles = opts.getVisibleCandles;

    buildPanel();
    buildLegend();

    chart.subscribeCrosshairMove((param) => updateLegend(param));
    document.addEventListener('click', (e) => {
      if (panel.style.display === 'block' &&
          !panel.contains(e.target) && e.target !== button && !button.contains(e.target)) {
        panel.style.display = 'none';
      }
      if (cfgPopup && cfgPopup.style.display === 'block' && !cfgPopup.contains(e.target)) {
        cfgPopup.style.display = 'none';
      }
    });
    button.addEventListener('click', (e) => { e.stopPropagation(); togglePanel(); });

    restore();
  }

  // ---- persistence ---------------------------------------------------------
  // Suppressed during a Watch Replay indicator swap so the strategy's temporary
  // set never overwrites the user's saved indicators locally or in Supabase.
  let suspendPersist = false;
  function persist() {
    if (suspendPersist) return;
    const slim = instances.map(({ id, type, visible, params }) => ({ id, type, visible, params }));
    try { localStorage.setItem(CFG.STORE.indicators, JSON.stringify(slim)); } catch {}
  }
  function restore() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(CFG.STORE.indicators)); } catch {}
    // an indicator saved under the removed "BB Breakout 3R" (bbx) becomes BB-CORE; unknown types are dropped
    if (saved) saved = saved.map((s) => (s.type === 'bbx' ? { ...s, type: 'bbn', params: {} } : s)).filter((s) => REGISTRY[s.type]);
    if (saved && saved.length) {
      saved.forEach((s) => materialize(s.type, s.params, s.visible, s.id));
      idSeq = Math.max(idSeq, ...saved.map((s) => s.id + 1));
    } else {
      // default: Volume only (no SMA indicators)
      add('volume', {});
    }
    renderPanel(); refreshBadge();
  }

  // ---- instance lifecycle --------------------------------------------------
  // a BB-Core / I-Core setups indicator saved before rules v3 keeps its look but takes today's rule settings
  const RULE_KEYS = { bbn: ['rules', 'period', 'mult', 'trendLen', 'maxBars', 'v4'], icx: ['rules', 'kInit', 'kTrail', 'trendLen'], tcx: ['rules', 'kInit', 'kTrail', 'trendLen'] };
  const currentRules = (type, p) => { if (!RULE_KEYS[type] || !p || p.rules === 'v3') return p; const out = { ...p }; RULE_KEYS[type].forEach((k) => delete out[k]); return out; };
  function materialize(type, params, visible, id) {
    const inst = { id: id != null ? id : idSeq++, type, visible: visible !== false,
      params: { ...REGISTRY[type].defaults(instances.length), ...currentRules(type, params) } };
    if (type === 'ma') {
      const h = ChartView.addLineIndicator({ color: inst.params.color, lineWidth: inst.params.lineWidth });
      h.setVisible(inst.visible);
      handles.set(inst.id, h);
    } else if (type === 'rsi') {
      const h = ChartView.addPaneSeries({ color: inst.params.color, lineWidth: inst.params.lineWidth }, RSI_PANE);
      h.setVisible(inst.visible);
      addRsiLevelLines(h, inst.params);
      handles.set(inst.id, h);
      ChartView.setPaneHeight(RSI_PANE, 120);
    } else if (type === 'bb') {
      const h = makeBandHandle(inst.params);
      h.setVisible(inst.visible);
      handles.set(inst.id, h);
    } else if (type === 'volume') {
      ChartView.toggleVolume(inst.visible);
    } else if (type === 'fvg') {
      FVGIndicator.setActive(inst.visible);
    } else if (type === 'smc') {
      SMCIndicator.updateParams(inst.params);
      SMCIndicator.setActive(inst.visible);
    } else if (SETUPS[type]) {
      SETUPS[type]().updateParams(inst.params);
      SETUPS[type]().setActive(inst.visible);
    }
    instances.push(inst);
    return inst;
  }

  // Bollinger Bands: three main-pane lines (upper / dotted basis / lower) behind one handle
  function makeBandHandle(p) {
    const parts = [0, 1, 2].map(() => ChartView.addLineIndicator({ color: p.color, lineWidth: p.lineWidth }));
    parts[1].applyOptions({ lineStyle: LightweightCharts.LineStyle.Dotted });
    return {
      parts, series: parts[1].series,
      setData: ([up, mid, lo]) => { parts[0].setData(up); parts[1].setData(mid); parts[2].setData(lo); },
      applyOptions: (o) => parts.forEach((h) => h.applyOptions(o)),
      setVisible: (v) => parts.forEach((h) => h.setVisible(v)),
      remove: () => parts.forEach((h) => h.remove()),
    };
  }
  function bandData(candles, p) {
    const b = bollinger(candles.map((c) => c.close), p.period, p.mult), out = [[], [], []];
    for (let i = 0; i < candles.length; i++) {
      if (b.middle[i] == null) continue;
      const t = candles[i].time;
      out[0].push({ time: t, value: b.upper[i] }); out[1].push({ time: t, value: b.middle[i] }); out[2].push({ time: t, value: b.lower[i] });
    }
    return out;
  }

  // overbought / oversold dashed reference lines on an RSI pane series
  function addRsiLevelLines(h, params) {
    const dashed = LightweightCharts.LineStyle.Dashed;
    h.obLine = h.series.createPriceLine({ price: params.overbought, color: '#ef5350',
      lineWidth: 1, lineStyle: dashed, axisLabelVisible: true, title: 'OB' });
    h.osLine = h.series.createPriceLine({ price: params.oversold, color: '#26a69a',
      lineWidth: 1, lineStyle: dashed, axisLabelVisible: true, title: 'OS' });
  }
  function removeRsiLevelLines(h) {
    if (h.obLine) { h.series.removePriceLine(h.obLine); h.obLine = null; }
    if (h.osLine) { h.series.removePriceLine(h.osLine); h.osLine = null; }
  }

  function add(type, params) {
    // single-instance types (they own one shared overlay)
    if (['volume', 'fvg', 'smc', 'bbn', 'icx', 'tcx'].includes(type) && instances.some((i) => i.type === type)) return;
    materialize(type, params || {});
    recompute(lastCandles);
    renderPanel(); refreshBadge(); persist();
  }

  function remove(id) {
    const inst = instances.find((i) => i.id === id); if (!inst) return;
    if (inst.type === 'ma' || inst.type === 'bb') { handles.get(id).remove(); handles.delete(id); }
    else if (inst.type === 'rsi') {
      const h = handles.get(id); removeRsiLevelLines(h); h.remove(); handles.delete(id);
    } else if (inst.type === 'volume') {
      ChartView.toggleVolume(false);
    } else if (inst.type === 'fvg') {
      FVGIndicator.setActive(false);
    } else if (inst.type === 'smc') {
      SMCIndicator.setActive(false);
    } else if (SETUPS[inst.type]) {
      SETUPS[inst.type]().setActive(false);
    }
    instances = instances.filter((i) => i.id !== id);
    renderPanel(); refreshBadge(); updateLegend(null); persist();
  }

  // remove every active indicator (right-click → Remove All Indicators)
  function removeAll() {
    instances.slice().forEach((i) => remove(i.id));
  }

  // ---- snapshot / restore (used by Strategy Watch Replay) ------------------
  // snapshot() captures the current active set; restoreSet(list) replaces the
  // active set with `list` (each {type, visible, params}). Together they let the
  // strategy temporarily show its own indicators during replay, then put the
  // user's set back on exit.
  function snapshot() {
    return instances.map(({ type, visible, params }) => ({ type, visible, params: { ...params } }));
  }
  function restoreSet(list, opts) {
    const skipPersist = !!(opts && opts.skipPersist);
    if (skipPersist) suspendPersist = true;
    removeAll();
    (list || []).forEach((s) => materialize(s.type, { ...s.params }, s.visible !== false));
    recompute(lastCandles);
    renderPanel(); refreshBadge();
    if (skipPersist) suspendPersist = false; else persist();
  }

  function setVisible(id, v) {
    const inst = instances.find((i) => i.id === id); if (!inst) return;
    inst.visible = v;
    if (inst.type === 'ma' || inst.type === 'rsi' || inst.type === 'bb') handles.get(id).setVisible(v);
    else if (inst.type === 'volume') ChartView.toggleVolume(v);
    else if (inst.type === 'fvg') FVGIndicator.setActive(v);
    else if (inst.type === 'smc') SMCIndicator.setActive(v);
    else if (SETUPS[inst.type]) SETUPS[inst.type]().setActive(v);
    recompute(lastCandles);
    renderPanel(); refreshBadge(); updateLegend(null); persist();
  }

  function updateParams(id, patch) {
    const inst = instances.find((i) => i.id === id); if (!inst) return;
    Object.assign(inst.params, patch);
    if (inst.type === 'ma' || inst.type === 'bb') {
      handles.get(id).applyOptions({ color: inst.params.color, lineWidth: inst.params.lineWidth });
    } else if (inst.type === 'rsi') {
      const h = handles.get(id);
      h.applyOptions({ color: inst.params.color, lineWidth: inst.params.lineWidth });
      removeRsiLevelLines(h); addRsiLevelLines(h, inst.params);
    } else if (inst.type === 'fvg') {
      FVGIndicator.updateParams(inst.params);
    } else if (inst.type === 'smc') {
      SMCIndicator.updateParams(inst.params);
    } else if (SETUPS[inst.type]) {
      SETUPS[inst.type]().updateParams(inst.params);
    }
    recompute(lastCandles);
    if (inst.type !== 'smc' && !SETUPS[inst.type]) renderPanel();   // keep the SMC form (and its focus) open while editing
    persist();
  }

  // ---- recompute (called by replay + on data load) -------------------------
  // Bar interval of a candle array = smallest spacing among its recent bars
  // (weekend / exchange gaps only ever make a spacing larger).
  function inferInterval(c) {
    let best = 0;
    for (let i = Math.max(1, c.length - 30); i < c.length; i++) {
      const d = c[i].time - c[i - 1].time;
      if (d > 0 && (!best || d < best)) best = d;
    }
    return best || null;
  }

  function recompute(candles, ivSecs) {
    lastCandles = candles || [];
    // Replay passes no interval, and a value remembered from before a timeframe
    // switch would be wrong, so derive it from the candles themselves.
    ivSecs = inferInterval(lastCandles) || ivSecs;
    instances.forEach((inst) => {
      if (inst.type === 'ma') {
        const h = handles.get(inst.id);
        h.setData(inst.visible ? maLineData(lastCandles, inst.params.period, inst.params.maType) : []);
      } else if (inst.type === 'rsi') {
        const h = handles.get(inst.id);
        h.setData(inst.visible ? rsiLineData(lastCandles, inst.params.period) : []);
      } else if (inst.type === 'bb') {
        handles.get(inst.id).setData(inst.visible ? bandData(lastCandles, inst.params) : [[], [], []]);
      } else if (inst.type === 'fvg' && inst.visible) {
        FVGIndicator.compute(lastCandles, ivSecs);
      } else if (inst.type === 'smc' && inst.visible) {
        SMCIndicator.compute(lastCandles, ivSecs);
      } else if (SETUPS[inst.type] && inst.visible) {
        SETUPS[inst.type]().compute(lastCandles, ivSecs);
      }
    });
    updateLegend(null);
  }

  // ---- badge ---------------------------------------------------------------
  function refreshBadge() {
    const n = instances.length;
    badgeEl.textContent = n ? `(${n})` : '';
  }

  // ---- legend watermark (top-left of chart pane) — interactive -------------
  // Each row shows the indicator name + live value plus an eye (toggle on the
  // chart) and, for MAs, a gear that opens the settings popup. Like TradingView.
  function buildLegend() {
    legendEl = document.createElement('div');
    legendEl.className = 'chart-legend';
    chartHost.appendChild(legendEl);
    legendEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]'); if (!btn) return;
      e.stopPropagation();
      const id = parseInt(btn.dataset.id);
      const inst = instances.find((i) => i.id === id); if (!inst) return;
      if (btn.dataset.act === 'eye') setVisible(id, !inst.visible);
      else if (btn.dataset.act === 'gear') openConfigPopup(inst, btn);
      else if (btn.dataset.act === 'cal' && SETUPS[inst.type]) SETUPS[inst.type]().openCalendar();
      else if (btn.dataset.act === 'del') remove(id);
    });
  }

  function dec(v) { v = Math.abs(v); return v < 1 ? 5 : v < 100 ? 3 : 2; }

  function updateLegend(param) {
    const rows = instances.map((inst) => {
      let valTxt = '', name, color;
      if (inst.type === 'ma') {
        let val = null;
        if (inst.visible && param && param.seriesData) {
          const d = param.seriesData.get(handles.get(inst.id).series);
          if (d) val = d.value;
        }
        if (val == null && inst.visible) {
          const arr = maLineData(lastCandles, inst.params.period, inst.params.maType);
          if (arr.length) val = arr[arr.length - 1].value;
        }
        if (val != null) valTxt = ' · ' + val.toFixed(dec(val));
        name = REGISTRY.ma.label(inst.params);
        color = inst.params.color;
      } else if (inst.type === 'rsi') {
        let val = null;
        if (inst.visible && param && param.seriesData) {
          const d = param.seriesData.get(handles.get(inst.id).series);
          if (d) val = d.value;
        }
        if (val == null && inst.visible) {
          const arr = rsiLineData(lastCandles, inst.params.period);
          if (arr.length) val = arr[arr.length - 1].value;
        }
        if (val != null) valTxt = ' · ' + val.toFixed(1);
        name = REGISTRY.rsi.label(inst.params);
        color = inst.params.color;
      } else if (inst.type === 'bb') {
        let mid = null;
        if (inst.visible && param && param.seriesData) {
          const d = param.seriesData.get(handles.get(inst.id).series);
          if (d) mid = d.value;
        }
        if (mid == null && inst.visible) {
          const arr = bandData(lastCandles, inst.params)[1];
          if (arr.length) mid = arr[arr.length - 1].value;
        }
        if (mid != null) valTxt = ' · ' + mid.toFixed(dec(mid));
        name = REGISTRY.bb.label(inst.params);
        color = inst.params.color;
      } else if (inst.type === 'fvg' || inst.type === 'smc') {
        name = REGISTRY[inst.type].label(inst.params); color = 'var(--text-dim)';
      } else if (SETUPS[inst.type]) {
        const X = SETUPS[inst.type]();
        name = REGISTRY[inst.type].label(inst.params) + (inst.visible ? X.status() : '');
        color = inst.visible ? X.statusColor() : 'var(--text-dim)';
      } else {
        let v = null;
        if (inst.visible && param && param.seriesData) {
          const d = param.seriesData.get(ChartView.getVolumeSeries());
          if (d) v = d.value;
        }
        if (v != null) valTxt = ' · ' + ChartView.fmtVol(v);
        name = 'Vol'; color = 'var(--text-dim)';
      }
      const gear = (inst.type === 'ma' || inst.type === 'rsi' || inst.type === 'bb' || inst.type === 'fvg' || inst.type === 'smc' || SETUPS[inst.type])
        ? `<button class="lg-ic" data-act="gear" data-id="${inst.id}" title="Settings">⚙</button>` : '';
      const cal = SETUPS[inst.type]
        ? `<button class="lg-ic" data-act="cal" data-id="${inst.id}" title="Performance calendar">📅</button>` : '';
      return `<div class="lg-row${inst.visible ? '' : ' lg-off'}">` +
        `<span class="lg-name" style="color:${color}">${name}${valTxt}</span>` +
        `<span class="lg-ctrls">` +
        `<button class="lg-ic" data-act="eye" data-id="${inst.id}" title="Show/Hide">${inst.visible ? '👁' : '🚫'}</button>` +
        gear + cal +
        `<button class="lg-ic" data-act="del" data-id="${inst.id}" title="Remove">✕</button>` +
        `</span></div>`;
    });
    legendEl.innerHTML = rows.join('');
  }

  // ---- dropdown panel ------------------------------------------------------
  function buildPanel() {
    panel = document.createElement('div');
    panel.className = 'ind-panel';
    panel.style.display = 'none';
    panel.innerHTML =
      `<input class="ind-search" type="text" placeholder="Search indicators…" />` +
      `<div class="ind-add"></div>` +
      `<div class="ind-sep"></div>` +
      `<div class="ind-active"></div>`;
    document.body.appendChild(panel);
    panel.addEventListener('click', (e) => e.stopPropagation());
    panel.querySelector('.ind-search').addEventListener('input', renderPanel);
  }

  function togglePanel() {
    if (panel.style.display === 'block') { panel.style.display = 'none'; return; }
    const r = button.getBoundingClientRect();
    panel.style.left = r.left + 'px';
    panel.style.top = (r.bottom + 4) + 'px';
    panel.style.display = 'block';
    renderPanel();
  }

  function renderPanel() {
    if (!panel || panel.style.display === 'none') { return; }
    const q = panel.querySelector('.ind-search').value.trim().toLowerCase();

    // available types to add
    const addEl = panel.querySelector('.ind-add');
    addEl.innerHTML = '';
    Object.entries(REGISTRY).forEach(([type, def]) => {
      if (q && !def.name.toLowerCase().includes(q)) return;
      const row = document.createElement('div');
      row.className = 'ind-addrow';
      row.innerHTML = `<span>${def.name}</span>`;
      row.style.cursor = 'pointer';
      row.onclick = () => add(type, {});
      addEl.appendChild(row);
    });

    // active instances
    const actEl = panel.querySelector('.ind-active');
    actEl.innerHTML = instances.length ? '' : '<div class="ind-empty">No active indicators</div>';
    instances.forEach((inst) => {
      const def = REGISTRY[inst.type];
      const row = document.createElement('div');
      row.className = 'ind-row';
      const hasColor = inst.type === 'ma' || inst.type === 'rsi' || inst.type === 'bb';
      const hasGear  = hasColor || inst.type === 'fvg' || inst.type === 'smc' || !!SETUPS[inst.type];
      const hasCal   = !!SETUPS[inst.type];
      row.innerHTML =
        `<span class="ind-name" style="${hasColor ? 'color:' + inst.params.color : ''}">${def.label(inst.params)}</span>` +
        `<span class="ind-actions">` +
        (hasGear ? `<button class="ind-ic ind-gear" title="Settings">⚙</button>` : '') +
        (hasCal ? `<button class="ind-ic ind-cal" title="Performance calendar">📅</button>` : '') +
        `<button class="ind-ic ind-eye" title="Toggle">${inst.visible ? '👁' : '🚫'}</button>` +
        `<button class="ind-ic ind-x" title="Remove">✕</button>` +
        `</span>`;
      const gear = row.querySelector('.ind-gear');
      if (gear) gear.onclick = () => toggleConfig(inst, row);
      const cal = row.querySelector('.ind-cal');
      if (cal) cal.onclick = () => SETUPS[inst.type]().openCalendar();
      row.querySelector('.ind-eye').onclick = () => setVisible(inst.id, !inst.visible);
      row.querySelector('.ind-x').onclick = () => remove(inst.id);
      actEl.appendChild(row);
    });
  }

  // builds a wired settings panel for an indicator instance
  function buildConfigEl(inst) {
    if (inst.type === 'rsi') return buildRsiConfigEl(inst);
    if (inst.type === 'bb') return buildBbConfigEl(inst);
    if (inst.type === 'fvg') return buildFvgConfigEl(inst);
    if (inst.type === 'smc') return SMCIndicator.buildConfigEl(inst.params, (patch) => updateParams(inst.id, patch));
    if (SETUPS[inst.type]) return SETUPS[inst.type]().buildConfigEl(inst.params, (patch) => updateParams(inst.id, patch));
    const cfg = document.createElement('div');
    cfg.className = 'ind-config';
    cfg.innerHTML =
      `<label>Period <input type="number" class="cf-period" min="2" max="400" value="${inst.params.period}"></label>` +
      `<label>Type <select class="cf-type">` +
        `<option value="SMA" ${inst.params.maType === 'SMA' ? 'selected' : ''}>SMA</option>` +
        `<option value="EMA" ${inst.params.maType === 'EMA' ? 'selected' : ''}>EMA</option>` +
      `</select></label>` +
      `<label>Color <input type="color" class="cf-color" value="${inst.params.color}"></label>` +
      `<label>Width <input type="number" class="cf-width" min="1" max="5" value="${inst.params.lineWidth}"></label>`;
    cfg.querySelector('.cf-period').onchange = (e) =>
      updateParams(inst.id, { period: Math.max(2, parseInt(e.target.value) || inst.params.period) });
    cfg.querySelector('.cf-type').onchange = (e) => updateParams(inst.id, { maType: e.target.value });
    cfg.querySelector('.cf-color').oninput = (e) => updateParams(inst.id, { color: e.target.value });
    cfg.querySelector('.cf-width').onchange = (e) =>
      updateParams(inst.id, { lineWidth: Math.max(1, parseInt(e.target.value) || 1) });
    return cfg;
  }

  // settings panel for an RSI instance (period / color / overbought / oversold)
  function buildRsiConfigEl(inst) {
    const cfg = document.createElement('div');
    cfg.className = 'ind-config';
    cfg.innerHTML =
      `<label>Period <input type="number" class="cf-period" min="2" max="100" value="${inst.params.period}"></label>` +
      `<label>Color <input type="color" class="cf-color" value="${inst.params.color}"></label>` +
      `<label>Overbought <input type="number" class="cf-ob" min="50" max="100" value="${inst.params.overbought}"></label>` +
      `<label>Oversold <input type="number" class="cf-os" min="0" max="50" value="${inst.params.oversold}"></label>`;
    cfg.querySelector('.cf-period').onchange = (e) =>
      updateParams(inst.id, { period: Math.max(2, parseInt(e.target.value) || inst.params.period) });
    cfg.querySelector('.cf-color').oninput = (e) => updateParams(inst.id, { color: e.target.value });
    cfg.querySelector('.cf-ob').onchange = (e) =>
      updateParams(inst.id, { overbought: parseFloat(e.target.value) || inst.params.overbought });
    cfg.querySelector('.cf-os').onchange = (e) =>
      updateParams(inst.id, { oversold: parseFloat(e.target.value) || inst.params.oversold });
    return cfg;
  }

  // settings panel for a Bollinger Bands instance (period / σ multiplier / color / width)
  function buildBbConfigEl(inst) {
    const cfg = document.createElement('div');
    cfg.className = 'ind-config';
    cfg.innerHTML =
      `<label>Period <input type="number" class="cf-period" min="2" max="400" value="${inst.params.period}"></label>` +
      `<label>σ <input type="number" class="cf-mult" min="0.5" max="5" step="0.1" value="${inst.params.mult}"></label>` +
      `<label>Color <input type="color" class="cf-color" value="${inst.params.color}"></label>` +
      `<label>Width <input type="number" class="cf-width" min="1" max="5" value="${inst.params.lineWidth}"></label>`;
    cfg.querySelector('.cf-period').onchange = (e) =>
      updateParams(inst.id, { period: Math.max(2, parseInt(e.target.value) || inst.params.period) });
    cfg.querySelector('.cf-mult').onchange = (e) =>
      updateParams(inst.id, { mult: Math.max(0.5, parseFloat(e.target.value) || inst.params.mult) });
    cfg.querySelector('.cf-color').oninput = (e) => updateParams(inst.id, { color: e.target.value });
    cfg.querySelector('.cf-width').onchange = (e) =>
      updateParams(inst.id, { lineWidth: Math.max(1, parseInt(e.target.value) || 1) });
    return cfg;
  }

  function buildFvgConfigEl(inst) {
    const p = inst.params;
    const cfg = document.createElement('div');
    cfg.className = 'ind-config';
    cfg.style.gridTemplateColumns = '1fr 1fr';
    cfg.innerHTML =
      `<label>Vol Period <input type="number" class="fvg-vp" min="2" max="200" value="${p.volPeriod}"></label>` +
      `<label>Vol Mult <input type="number" class="fvg-vf" min="0.1" step="0.05" value="${p.volFactor}"></label>` +
      `<label>Max Boxes <input type="number" class="fvg-mb" min="1" max="20" value="${p.maxBoxes}"></label>` +
      `<label>FVG Length <input type="number" class="fvg-fl" min="1" max="500" value="${p.fvgLen}"></label>` +
      `<label>Demand Color <input type="color" class="fvg-cd" value="${p.colorDemand.startsWith('#') ? p.colorDemand : '#26a69a'}"></label>` +
      `<label>Supply Color <input type="color" class="fvg-cs" value="${p.colorSupply.startsWith('#') ? p.colorSupply : '#ef5350'}"></label>` +
      `<label style="grid-column:1/-1">HTF Multiplier (0=off) <input type="number" class="fvg-hm" min="0" max="24" value="${p.htfMult}"></label>` +
      `<label style="grid-column:1/-1" class="st-row"><span>Show Vol Highlight</span><input type="checkbox" class="fvg-sv" ${p.showVolHL ? 'checked' : ''}></label>` +
      `<label style="grid-column:1/-1" class="st-row"><span>Show NY Session Line</span><input type="checkbox" class="fvg-sn" ${p.showNY ? 'checked' : ''}></label>`;
    const up = (patch) => updateParams(inst.id, patch);
    cfg.querySelector('.fvg-vp').onchange = (e) => up({ volPeriod: Math.max(2, +e.target.value || 20) });
    cfg.querySelector('.fvg-vf').onchange = (e) => up({ volFactor: Math.max(0.1, +e.target.value || 1.25) });
    cfg.querySelector('.fvg-mb').onchange = (e) => up({ maxBoxes:  Math.max(1,  +e.target.value || 6) });
    cfg.querySelector('.fvg-fl').onchange = (e) => up({ fvgLen:    Math.max(1,  +e.target.value || 50) });
    cfg.querySelector('.fvg-cd').oninput  = (e) => up({ colorDemand: hexToRgba(e.target.value, 0.22) });
    cfg.querySelector('.fvg-cs').oninput  = (e) => up({ colorSupply: hexToRgba(e.target.value, 0.22) });
    cfg.querySelector('.fvg-hm').onchange = (e) => {
      const v = Math.max(0, +e.target.value || 0);
      up({ htfMult: v, showHTF: v > 0 });
    };
    cfg.querySelector('.fvg-sv').onchange = (e) => up({ showVolHL: e.target.checked });
    cfg.querySelector('.fvg-sn').onchange = (e) => up({ showNY: e.target.checked });
    return cfg;
  }

  function hexToRgba(hex, alpha) {
    const n = parseInt(hex.replace('#',''), 16);
    return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${alpha})`;
  }

  // inline config inside the dropdown panel row
  function toggleConfig(inst, row) {
    const existing = row.nextElementSibling;
    if (existing && existing.classList.contains('ind-config')) { existing.remove(); return; }
    row.after(buildConfigEl(inst));
  }

  // floating config popup anchored to the legend gear
  function openConfigPopup(inst, anchorEl) {
    if (!cfgPopup) {
      cfgPopup = document.createElement('div');
      cfgPopup.className = 'cfg-popup';
      document.body.appendChild(cfgPopup);
      cfgPopup.addEventListener('click', (e) => e.stopPropagation());
    }
    cfgPopup.innerHTML = `<div class="cfg-head">${REGISTRY[inst.type].label(inst.params)}</div>`;
    cfgPopup.appendChild(buildConfigEl(inst));
    const r = anchorEl.getBoundingClientRect();
    cfgPopup.style.display = 'block';
    cfgPopup.style.left = Math.min(r.left, window.innerWidth - 240) + 'px';
    cfgPopup.style.top = (r.bottom + 4) + 'px';
  }

  return { init, recompute, updateLegend, removeAll, snapshot, restoreSet,
    get count() { return instances.length; } };
})();
