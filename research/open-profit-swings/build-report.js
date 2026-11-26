// Visual report from data.json (written by swings.js) into the ledger admin Reports tab. Static HTML + inline SVG, no libraries.
// Run from StrategyBacktester: node research/open-profit-swings/swings.js && node research/open-profit-swings/build-report.js
'use strict';
const path = require('path'), fs = require('fs');
const D = require('./data.json');
const OUT = path.join(__dirname, '..', '..', '..', 'ledger', 'reports', 'big-swings.html');
const BLUE = '#338ced', RED = '#eb6263', LIVE_FALL = -0.17;
const MON = D.cal.map((c) => c.name);
const pc = (x) => (x > 0.0049 ? '+' : x < -0.0049 ? '−' : '') + Math.abs(x * 100).toFixed(0) + '%';
const med = (a) => { const s = [...a].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const nice = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const years = sum([1], () => (Date.parse(D.end) - Date.UTC(2020, 3, 1)) / 864e5 / 365.25);
const deepest = Math.max(...D.dds.map((x) => x.depth)), longest = Math.max(...D.dds.map((x) => x.len));
const svg = (w, h, body, label) => `<div class="scroll"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${body}</svg></div>`;
const text = (x, y, s, cls = 'ax', anchor = 'middle') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${cls}" text-anchor="${anchor}">${esc(s)}</text>`;
// bar with a 4px rounded data end, square at the baseline
const col = (x, base, w, h, fill, tip) => { if (!h) return ''; const r = Math.min(4, Math.abs(h), w / 2), up = h > 0, e = base - h, s = up ? 1 : -1;
  return `<path d="M${x} ${base}V${e + s * r}Q${x} ${e} ${x + r} ${e}H${x + w - r}Q${x + w} ${e} ${x + w} ${e + s * r}V${base}Z" fill="${fill}" data-tip="${esc(tip)}"/>`; };
const row = (x, y, w, h, fill, tip) => { const r = Math.min(4, w, h / 2); return `<path d="M${x} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x}Z" fill="${fill}" data-tip="${esc(tip)}"/>`; };
const table = (head, rows, total) => `<div class="tw"><table><thead><tr>${head.map((h, i) => `<th${i ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="r"' : ''}>${c}</td>`).join('')}</tr>`).join('')}${total ? `<tr class="tot">${total.map((c, i) => `<td${i ? ' class="r"' : ''}>${c}</td>`).join('')}</tr>` : ''}</tbody></table></div>`;
const fold = (name, t) => `<details><summary>${name}</summary>${t}</details>`;
const legend = (items) => `<div class="legend">${items.map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>`;

// ---- 1. fall from the account high, every day
function underwater() {
  const W = 920, H = 300, L = 44, R = 12, T = 10, B = 28, n = D.under.length, min = -0.6;
  const x = (i) => L + (i / (n - 1)) * (W - L - R), y = (v) => T + (v / min) * (H - T - B);
  let b = '';
  for (const v of [0, -0.1, -0.2, -0.3, -0.4, -0.5, -0.6]) b += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'grid' : 'base'}"/>` + text(L - 7, y(v) + 4, pc(v), 'ax', 'end');
  D.under.forEach(([d], i) => { if (d.endsWith('-01-01')) b += text(x(i), H - 8, d.slice(0, 4)); });
  const line = D.under.map(([, v], i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  b += `<path d="${line}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="${RED}" opacity=".18"/><path d="${line}" fill="none" stroke="${RED}" stroke-width="1.4" stroke-linejoin="round"/>`;
  b += `<line x1="${L}" x2="${W - R}" y1="${y(LIVE_FALL)}" y2="${y(LIVE_FALL)}" class="ref"/>` + text(W - R - 4, y(LIVE_FALL) - 5, 'live fall since Nov 21: −17%', 'lbl', 'end');
  const wi = D.under.reduce((a, p, i) => (p[1] < D.under[a][1] ? i : a), 0);
  b += `<circle cx="${x(wi)}" cy="${y(D.under[wi][1])}" r="4" fill="${RED}" class="ring"/>` + text(x(wi), y(D.under[wi][1]) + 17, `deepest ${pc(D.under[wi][1])}`, 'lbl');
  b += `<line id="cross" y1="${T}" y2="${H - B}" class="cross" style="display:none"/><rect id="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>`;
  return svg(W, H, b, 'Fall of the backtest account from its highest point, April 2020 to today');
}

// ---- 2. month by year heatmap (diverging: blue up, red down, gray at zero; colour stops at +/-50%, numbers are always printed)
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const heat = (r) => mix('#2a324a', r >= 0 ? '#1b64be' : '#b23a3b', Math.min(1, Math.abs(r) / 0.5));
function heatmap() {
  const get = (y, m) => D.months.find((z) => z.y === y && z.m === m);
  const yearRet = (y) => D.months.filter((z) => z.y === y).reduce((a, z) => a * (1 + z.r), 1) - 1;
  return `<div class="tw"><table class="heat"><thead><tr><th>Month</th>${D.years.map((y) => `<th>${y}</th>`).join('')}</tr></thead><tbody>${MON.map((name, m) => `<tr><td>${name}</td>${D.years.map((y) => { const z = get(y, m); return z ? `<td style="background:${heat(z.r)}" data-tip="${name} ${y}: ${pc(z.r)}${z.partial ? ' (month not finished)' : ''}">${pc(z.r)}${z.partial ? '*' : ''}</td>` : '<td class="na">—</td>'; }).join('')}</tr>`).join('')}<tr class="tot"><td>Total (year)</td>${D.years.map((y) => `<td>${pc(yearRet(y))}</td>`).join('')}</tr></tbody></table></div>`;
}

// ---- 3. two-series columns (sharp falls / sharp rises) for months or years
function pairs(items, label) {
  const W = 920, H = 230, L = 30, R = 8, T = 18, B = 26, top = Math.ceil(Math.max(...items.flatMap((i) => [i.falls, i.rises])) / 2) * 2;
  const slot = (W - L - R) / items.length, bw = Math.min(24, slot * 0.34), base = H - B, k = (base - T) / top;
  let b = '';
  for (let v = 0; v <= top; v += top > 8 ? 3 : 2) b += `<line x1="${L}" x2="${W - R}" y1="${base - v * k}" y2="${base - v * k}" class="${v ? 'grid' : 'base'}"/>` + text(L - 7, base - v * k + 4, String(v), 'ax', 'end');
  items.forEach((it, i) => {
    const c = L + slot * (i + 0.5);
    b += col(c - bw - 1, base, bw, it.falls * k, RED, `${it.name}: ${it.falls} sharp falls`) + col(c + 1, base, bw, it.rises * k, BLUE, `${it.name}: ${it.rises} sharp rises`);
    b += text(c - bw / 2 - 1, base - it.falls * k - 5, String(it.falls), 'val') + text(c + bw / 2 + 1, base - it.rises * k - 5, String(it.rises), 'val') + text(c, H - 8, it.name);
  });
  return legend([[RED, 'Sharp fall (15% or more within 7 days)'], [BLUE, 'Sharp rise (20% or more within 7 days)']]) + svg(W, H, b, label);
}

// ---- 4. falls by depth: one measure per chart
const BUCKETS = [['10 to 15%', .10, .15], ['15 to 20%', .15, .20], ['20 to 30%', .20, .30], ['30% or more', .30, 9]].map(([name, a, z]) => {
  const d = D.dds.filter((x) => x.depth >= a && x.depth < z), done = d.filter((x) => x.toHigh != null);
  return { name, n: d.length, toLow: med(d.map((x) => x.toLow)), toHigh: med(done.map((x) => x.toHigh)), long: Math.max(...d.map((x) => x.len)) };
});
function hbars(key, unit, label) {
  const W = 440, rh = 40, L = 96, R = 62, H = BUCKETS.length * rh + 6, max = Math.max(...BUCKETS.map((x) => x[key]));
  let b = `<line x1="${L}" x2="${L}" y1="0" y2="${H}" class="base"/>`;
  BUCKETS.forEach((x, i) => { const w = (x[key] / max) * (W - L - R), y = 8 + i * rh; b += text(L - 8, y + 16, x.name, 'ax', 'end') + row(L, y, w, 22, BLUE, `${x.name}: ${Math.round(x[key])} ${unit}`) + text(L + w + 7, y + 16, `${Math.round(x[key])} ${unit}`, 'val', 'start'); });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${b}</svg>`;
}

// ---- single-series line (value or price), with an end label and per-day hover
function line(points, fmt, label) {
  const W = 920, H = 190, L = 52, R = 58, T = 14, B = 24, v = points.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.08;
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].find((s) => (hi - lo) / s <= 5);
  const x = (i) => L + (i / (points.length - 1)) * (W - L - R), y = (q) => T + ((hi + pad - q) / (hi - lo + 2 * pad)) * (H - T - B), end = points.length - 1;
  let b = '';
  for (let q = Math.ceil((lo - pad) / step) * step; q <= hi + pad; q += step) b += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(q) + '" y2="' + y(q) + '" class="grid"/>' + text(L - 7, y(q) + 4, fmt(q), 'ax', 'end');
  points.forEach(([d], i) => { if (d.endsWith('-01')) b += text(x(i), H - 7, MON[+d.slice(5, 7) - 1]); });
  b += '<path d="' + points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('') + '" fill="none" stroke="' + BLUE + '" stroke-width="2" stroke-linejoin="round"/>';
  b += '<circle cx="' + x(end) + '" cy="' + y(v[end]) + '" r="4" fill="' + BLUE + '" class="ring"/>' + text(x(end) + 8, y(v[end]) + 4, fmt(v[end]), 'lbl', 'start');
  const w = (W - L - R) / end;
  points.forEach(([d, q], i) => { b += '<rect x="' + (x(i) - w / 2).toFixed(1) + '" y="' + T + '" width="' + w.toFixed(2) + '" height="' + (H - T - B) + '" fill="transparent" data-tip="' + esc(nice(d) + ': ' + fmt(q)) + '"/>'; });
  return svg(W, H, b, label);
}

// ---- monthly change of one year, same scale in every year
function monthBars(y) {
  const W = 920, H = 210, L = 44, R = 8, T = 16, B = 24, lo = -0.5, hi = 1.6, slot = (W - L - R) / 12, bw = 24;
  const yy = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B), base = yy(0);
  let b = '';
  for (const v of [-0.5, 0, 0.5, 1, 1.5]) b += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy(v) + '" y2="' + yy(v) + '" class="' + (v ? 'grid' : 'base') + '"/>' + text(L - 7, yy(v) + 4, pc(v), 'ax', 'end');
  MON.forEach((name, m) => {
    const c = L + slot * (m + 0.5), z = D.months.find((q) => q.y === y && q.m === m);
    b += text(c, H - 7, name);
    if (!z) return;
    b += col(c - bw / 2, base, bw, base - yy(z.r), z.r >= 0 ? BLUE : RED, name + ' ' + y + ': ' + pc(z.r)) + text(c, z.r >= 0 ? yy(z.r) - 5 : yy(z.r) + 13, pc(z.r) + (z.partial ? '*' : ''), 'val');
  });
  return svg(W, H, b, 'Monthly change of the backtest account in ' + y);
}
const sg = (x) => (x > 0.05 ? '+' : x < -0.05 ? '−' : '') + Math.abs(x).toFixed(1) + 'R';
const tone = (x, s) => '<span class="' + (x > 0.0049 ? 'up' : x < -0.0049 ? 'down' : '') + '">' + s + '</span>';
const grow = (a, f) => a.reduce((q, z) => q * (1 + f(z)), 1) - 1;
const share = (w, n) => (n ? Math.round(100 * w / n) + '%' : '—');
function yearBlock(y) {
  const ms = D.months.filter((z) => z.y === y), ret = grow(ms, (z) => z.r), best = ms.reduce((a, z) => (z.r > a.r ? z : a)), worst = ms.reduce((a, z) => (z.r < a.r ? z : a)), up = ms.filter((z) => z.r > 0).length;
  const rows = ms.map((z) => [MON[z.m] + (z.partial ? '*' : ''), tone(z.r, pc(z.r)), pc(z.dip), pc(z.run), z.falls, z.rises, z.n, share(z.wins, z.n), tone(z.R, sg(z.R)), pc(z.btc)]);
  const n = sum(ms, (z) => z.n);
  const total = ['Total', pc(ret), pc(Math.min(...ms.map((z) => z.dip))), pc(Math.max(...ms.map((z) => z.run))), sum(ms, (z) => z.falls), sum(ms, (z) => z.rises), n, share(sum(ms, (z) => z.wins), n), sg(sum(ms, (z) => z.R)), pc(grow(ms, (z) => z.btc))];
  const note = y === 2020 ? ' (from April)' : y === D.years[D.years.length - 1] ? ' (so far)' : '';
  return '<details class="card year"' + (y === D.years[D.years.length - 1] ? ' open' : '') + '><summary><b>' + y + note + '</b> · ' + pc(ret) + ' · ' + up + ' of ' + ms.length + ' months up · best ' + MON[best.m] + ' ' + pc(best.r) + ' · worst ' + MON[worst.m] + ' ' + pc(worst.r) + '</summary>'
    + monthBars(y) + table(['Month', 'Account change', 'Biggest drop inside', 'Biggest run inside', 'Sharp falls', 'Sharp rises', 'Trades closed', 'Winners', 'Closed result', 'Bitcoin'], rows, total) + '</details>';
}

// ---- 2026 close up
const LIVE = require('./live-closed.json'), BOTNAME = { bbcore: 'BB-CORE', icore: 'I-CORE', tcore: 'T-CORE' };
function section2026() {
  const ms = D.months.filter((z) => z.y === 2026), ret = grow(ms, (z) => z.r), dd = D.under.filter(([d]) => d.startsWith('2026')).reduce((a, p) => (p[1] < a[1] ? p : a));
  const events = [...D.falls.map((f) => ({ ...f, kind: 'Sharp fall' })), ...D.riseList.map((f) => ({ ...f, kind: 'Sharp rise' }))].filter((f) => f.date.startsWith('2026')).sort((a, b) => b.date.localeCompare(a.date));
  const live = D.btLive.map((b) => { const l = LIVE.trades.filter((t) => t[0] === b.bot); return { ...b, ln: l.length, lw: l.filter((t) => t[2] > 0).length, lR: sum(l, (t) => t[2]) }; });
  const weekRows = D.weeks26.map((w) => [nice(w.from) + (w.partial ? '*' : ''), tone(w.r, pc(w.r)), pc(w.btc), w.n, tone(w.R, sg(w.R))]);
  const weekTotal = ['Total', pc(grow(D.weeks26, (w) => w.r)), pc(grow(D.weeks26, (w) => w.btc)), sum(D.weeks26, (w) => w.n), sg(sum(D.weeks26, (w) => w.R))];
  const liveRows = live.map((b) => [BOTNAME[b.bot], b.ln, share(b.lw, b.ln), tone(b.lR, sg(b.lR)), b.n, share(b.wins, b.n), tone(b.R, sg(b.R))]);
  const liveTotal = ['Total', sum(live, (b) => b.ln), share(sum(live, (b) => b.lw), sum(live, (b) => b.ln)), sg(sum(live, (b) => b.lR)), sum(live, (b) => b.n), share(sum(live, (b) => b.wins), sum(live, (b) => b.n)), sg(sum(live, (b) => b.R))];
  return '<h2 id="y2026">2026 so far</h2><p class="d">January 1 to ' + nice(D.end) + '. Everything here is backtest except the live columns in the last comparison. The backtest also holds trades opened before the bots went live, so its recent months are not the live account’s results.</p>'
    + '<div class="grid4">' + kpi('Account change', pc(ret), 'backtest, open trades included') + kpi('Months up', ms.filter((z) => z.r > 0).length + ' of ' + ms.length, 'the current month is not finished') + kpi('Deepest fall', pc(dd[1]), 'from the account high, low on ' + nice(dd[0])) + kpi('Sharp moves', events.filter((e) => e.kind === 'Sharp fall').length + ' / ' + events.filter((e) => e.kind === 'Sharp rise').length, 'falls / rises') + '</div>'
    + '<div class="card gap"><b>Account value, January 1 = 100</b>' + line(D.daily26.map((p) => [p[0], p[1]]), (v) => Math.round(v).toLocaleString('en-US'), 'Backtest account value in 2026') + '<b>Bitcoin price, same days</b>' + line(D.daily26.map((p) => [p[0], p[2]]), (v) => '$' + (v / 1000).toFixed(0) + 'K', 'Bitcoin price in 2026') + '</div>'
    + '<div class="card gap"><b>The last six weeks</b>' + table(['Week from Monday', 'Account change', 'Bitcoin', 'Trades closed', 'Closed result'], weekRows, weekTotal) + '<p class="d">* week not finished.</p></div>'
    + '<div class="card gap"><b>Live bots against the backtest: finished trades opened since each bot went live</b><p class="d">R = the amount risked on one trade. Both sides count only trades opened after the bot went live (BB-CORE and I-CORE Oct 24, T-CORE Nov 7) and already closed; the live record was read on Nov 26. Some live trades were refused, held longer or closed by hand, and open trades are not counted, so the two sides should not match exactly.</p>' + table(['Bot', 'Live trades', 'Live winners', 'Live result', 'Backtest trades', 'Backtest winners', 'Backtest result'], liveRows, liveTotal) + '</div>'
    + '<div class="card gap">' + fold('Table: every sharp move in 2026, newest first', table(['Reached on', 'Kind', 'Largest size'], events.map((e) => [nice(e.date), e.kind, pc(e.move)]))) + '</div>';
}

// ---- 5. what came after each sharp fall
function afterChart(key, days) {
  const W = 920, H = 230, L = 44, R = 8, T = 10, B = 24, lo = -0.5, hi = 2.6, n = D.falls.length, slot = (W - L - R) / n, bw = Math.max(4, slot - 3);
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B), base = y(0);
  let b = '';
  for (const v of [-0.5, 0, 0.5, 1, 1.5, 2, 2.5]) b += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'grid' : 'base'}"/>` + text(L - 7, y(v) + 4, pc(v), 'ax', 'end');
  let prevY = '';
  D.falls.forEach((f, i) => {
    const x = L + slot * i + 1.5, v = f[key], yy = f.date.slice(0, 4);
    if (yy !== prevY) { b += text(x, H - 7, yy, 'ax', 'start'); prevY = yy; }
    if (v != null) b += col(x, base, bw, base - y(v), v >= 0 ? BLUE : RED, `Fall of ${pc(f.move)} reached ${nice(f.date)}. ${days} days later: ${pc(v)}`);
  });
  return svg(W, H, b, `Account change ${days} days after each sharp fall`);
}
const tally = (key) => { const v = D.falls.map((f) => f[key]).filter((x) => x != null); return { up: v.filter((x) => x > 0).length, n: v.length, med: med(v) }; };
const a30 = tally('a30'), a90 = tally('a90');
const totalUp = sum(D.cal, (c) => c.up), totalN = sum(D.cal, (c) => c.n);
const kpi = (k, v, s, cls = '') => `<div class="card kpi"><div class="k">${k}</div><div class="v ${cls}">${v}</div><div class="s">${s}</div></div>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>Big Swings · Lucid'io</title>
<style>
:root{--bg:#070b16;--panel:#0f1629;--line:#212c4d;--grid:#1c2644;--text:#e8ecf6;--muted:#8d9ac0;--blue:${BLUE};--red:${RED}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;color-scheme:dark}
.wrap{max-width:980px;margin:0 auto;padding:40px 16px 64px}
.eyebrow{font:700 11px/1 ui-monospace,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--blue)}
h1{font-size:clamp(27px,5vw,40px);line-height:1.12;margin:10px 0}
h2{font-size:21px;margin:36px 0 2px}
.lead,.d{color:var(--muted);margin:0 0 14px;max-width:780px}.d{font-size:13.5px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px;min-width:0}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.kpi .k{font-size:12px;color:var(--muted)}.kpi .v{font-size:30px;font-weight:700;line-height:1.25}.kpi .s{font-size:12px;color:var(--muted);line-height:1.45}
ul{margin:6px 0 0;padding-left:20px}li{margin-bottom:5px}
.scroll,.tw{overflow-x:auto}.scroll svg{display:block;width:100%;min-width:640px}.grid2 svg{display:block;width:100%}
svg .grid{stroke:var(--grid);stroke-width:1}svg .base{stroke:#47547c;stroke-width:1}
svg .ref{stroke:var(--text);stroke-width:1;stroke-dasharray:4 4;opacity:.7}svg .cross{stroke:var(--muted);stroke-width:1}
svg .ring{stroke:var(--panel);stroke-width:2}
svg text{font-family:inherit}svg .ax{font-size:11.5px;fill:var(--muted);font-variant-numeric:tabular-nums}svg .val{font-size:11px;fill:var(--text)}svg .lbl{font-size:12px;fill:var(--text);font-weight:600;paint-order:stroke;stroke:var(--panel);stroke-width:5px;stroke-linejoin:round}
svg path[data-tip]:hover{filter:brightness(1.25)}
.legend{display:flex;flex-wrap:wrap;gap:16px;font-size:12.5px;color:var(--muted);margin-bottom:8px}.legend i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px;vertical-align:-1px}
table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
th{font-size:11.5px;color:var(--muted);font-weight:600;text-align:left;padding:7px 8px;border-bottom:1px solid var(--line)}
td{padding:6px 8px;border-bottom:1px solid #1a2442}.r{text-align:right;white-space:nowrap}td:first-child{white-space:nowrap}
tr.tot td{font-weight:700;border-top:1px solid #47547c;border-bottom:0}
table.heat{border-collapse:separate;border-spacing:2px;min-width:620px}table.heat th,table.heat td{text-align:center;border:0;border-radius:4px;padding:6px 4px}
table.heat td:first-child,table.heat th:first-child{text-align:left}table.heat td.na{color:var(--muted)}
.gap{margin-top:12px}.up{color:#6aabf1}.down{color:#f08a8b}.nav{display:flex;gap:16px;flex-wrap:wrap;font-size:13.5px}.nav a{color:var(--blue)}details.year{margin-bottom:10px}details.year>summary{color:var(--text);font-size:14px}details.year[open]>summary{margin-bottom:10px}details{margin-top:10px}summary{cursor:pointer;color:var(--blue);font-size:13px}
#tip{position:fixed;display:none;pointer-events:none;background:#1b2543;border:1px solid #47547c;border-radius:8px;padding:6px 10px;font-size:12.5px;max-width:260px;z-index:9}
@media(max-width:760px){.grid4{grid-template-columns:repeat(2,minmax(0,1fr))}.grid2{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
<div class="eyebrow">Research · backtest, not a promise</div>
<h1>Big swings: how often they happen, and in which months</h1>
<p class="lead">The three bots (BB-CORE, I-CORE, T-CORE) replayed from April 2020 to ${nice(D.end)}, shared 50 / 25 / 25, risking 2.5% per trade, with open trades counted every 4 hours. This page describes the past. It tests no rule and changes no bot.</p>
<p class="nav"><a href="#y2026">2026 so far</a><a href="#years">Each year, month by month</a></p>
<div class="grid4">
${kpi('Sharp falls', (D.falls.length / years).toFixed(0) + ' a year', `${D.falls.length} times: 15% or more within 7 days`)}
${kpi('Sharp rises', (D.rises / years).toFixed(0) + ' a year', `${D.rises} times: 20% or more within 7 days`)}
${kpi('Deepest fall', pc(-deepest), 'from the account high, open trades included')}
${kpi('Longest wait', longest.toFixed(0) + ' days', 'from a high to the next new high')}
</div>
<div class="card" style="margin-top:12px"><b>In short</b><ul>
<li>A fall like the current one is ordinary for these bots.</li>
<li>No calendar month is reliably worse. Gaps this large between months appear by chance in ${(D.shuffle * 100).toFixed(0)}% of random shuffles.</li>
<li>After a sharp fall the account was higher 30 days later ${a30.up} of ${a30.n} times (${Math.round(100 * a30.up / a30.n)}%), against ${Math.round(100 * D.any30.up)}% after any ordinary day. Treat that gap as noise, not as a buy signal.</li>
<li>Check against live: since the Nov 21 high the backtest is ${pc(D.live.simFall)} and the live account is about −17%.</li></ul></div>

${section2026()}

<h2>Fall from the account high</h2>
<p class="d">0% means a new high. Each day shows its lowest 4-hour mark. The dashed line is the live account’s fall since Nov 21. Move over the chart to read a date.</p>
<div class="card">${underwater()}</div>

<h2>By depth: how often, and how long to recover</h2>
<p class="d">Each fall of 10% or more, counted from a high until the next new high.</p>
<div class="grid2"><div class="card"><b>Number of falls</b>${hbars('n', 'times', 'Number of falls by depth')}</div><div class="card"><b>Typical days back to a new high</b>${hbars('toHigh', 'days', 'Typical days to a new high by depth')}</div></div>
<div class="card" style="margin-top:12px">${table(['Depth', 'Times', 'Typical days high to low', 'Typical days to new high', 'Longest, days'],
  BUCKETS.map((b) => [b.name, b.n, Math.round(b.toLow), Math.round(b.toHigh), Math.round(b.long)]),
  ['Total', D.dds.length, Math.round(med(D.dds.map((x) => x.toLow))), Math.round(med(D.dds.filter((x) => x.toHigh != null).map((x) => x.toHigh))), Math.round(longest)])}</div>

<h2>Every month, every year</h2>
<p class="d">Change of the whole account in each month. Blue is up, red is down, and colour stops deepening at 50%. These backtest figures use today's coins, picked with hindsight, so do not read them as expected returns. * = month not finished.</p>
<div class="card">${heatmap()}</div>

<h2>Which months have the sharp moves</h2>
<p class="d">All years added together, counted by the month in which the move first reached its size. April to November have seven years of data (November includes this one so far); December to March have six.</p>
<div class="card">${pairs(D.cal, 'Sharp falls and rises by calendar month')}
${fold('Table: calendar months', table(['Month', 'Ended up', 'Typical month', 'Worst', 'Best', 'Sharp falls', 'Sharp rises'],
  D.cal.map((c) => [c.name, `${c.up} of ${c.n}`, pc(c.med), pc(c.worst), pc(c.best), c.falls, c.rises]),
  ['Total', `${totalUp} of ${totalN}`, pc(med(D.months.filter((x) => !x.partial).map((x) => x.r))), pc(Math.min(...D.cal.map((c) => c.worst))), pc(Math.max(...D.cal.map((c) => c.best))), D.falls.length, D.rises]))}</div>

<h2>Year by year</h2>
<p class="d">2020 starts in April and 2026 is not finished.</p>
<div class="card">${pairs(D.perYear.map((p) => ({ ...p, name: String(p.y) })), 'Sharp falls and rises by year')}
${fold('Table: years', table(['Year', 'Sharp falls', 'Sharp rises', 'Deepest fall started that year'], D.perYear.map((p) => [p.y, p.falls, p.rises, pc(-p.deepest)]), ['Total', D.falls.length, D.rises, pc(-deepest)]))}</div>

<h2 id="years">Each year, month by month</h2>
<p class="d">Tap a year to open it. "Biggest drop inside" and "biggest run inside" are measured within that month only. Closed result adds up finished trades in R across the three bots, without the 50 / 25 / 25 sharing and without open trades, so it can differ in sign from the account change. The chart scale is the same for every year. * = month not finished.</p>
${D.years.slice().reverse().map(yearBlock).join('\n')}

<h2>What came after each sharp fall</h2>
<p class="d">One bar per fall, oldest on the left, measured from the moment it first reached 15%. A gap on the right means that much time has not passed yet. Neighbouring falls overlap, so these are not separate chances.</p>
<div class="card">${legend([[BLUE, 'Account higher'], [RED, 'Account lower']])}<b>30 days later</b> <span class="d">higher ${a30.up} of ${a30.n}, typical ${pc(a30.med)} (any day: ${Math.round(100 * D.any30.up)}% higher, typical ${pc(D.any30.med)})</span>${afterChart('a30', 30)}
<b>90 days later</b> <span class="d">higher ${a90.up} of ${a90.n}, typical ${pc(a90.med)} (any day: ${Math.round(100 * D.any90.up)}% higher, typical ${pc(D.any90.med)})</span>${afterChart('a90', 90)}
${fold('Table: every sharp fall', table(['Reached 15% on', 'Deepest', '30 days later', '90 days later'], D.falls.map((f) => [nice(f.date), pc(f.move), f.a30 == null ? 'not yet' : pc(f.a30), f.a90 == null ? 'not yet' : pc(f.a90)]),
  [`Total (${D.falls.length}), typical`, pc(med(D.falls.map((f) => f.move))), `${a30.up} of ${a30.n} higher, ${pc(a30.med)}`, `${a90.up} of ${a90.n} higher, ${pc(a90.med)}`]))}</div>

<h2>How to read this</h2>
<div class="card"><ul>
<li>${D.trades.toLocaleString('en-US')} backtest trades (${D.sides.long.toLocaleString('en-US')} long, ${D.sides.short.toLocaleString('en-US')} short), current v3 rules, live coins, fees, slippage and funding included.</li>
<li>Risk is a fixed 2.5% per trade. The live bots lower risk as a wallet grows, which would soften both falls and rises.</li>
<li>Coins were chosen knowing how they performed, so live results will probably be weaker. A worse fall than ${pc(-deepest)} is possible.</li>
<li>4-hour marks miss moves in between. Price data: Binance futures. Source: research/open-profit-swings.</li></ul></div>
</div><div id="tip"></div>
<script>
(function(){
var tip=document.getElementById('tip');
function show(e,s){tip.textContent=s;tip.style.display='block';var x=e.clientX+14,y=e.clientY+14;if(x+tip.offsetWidth>innerWidth-8)x=e.clientX-tip.offsetWidth-14;if(y+tip.offsetHeight>innerHeight-8)y=e.clientY-tip.offsetHeight-14;tip.style.left=Math.max(8,x)+'px';tip.style.top=y+'px';}
var U=${JSON.stringify(D.under.map(([d, v]) => [d, Math.round(v * 1000) / 10]))};
var hit=document.getElementById('hit'),cross=document.getElementById('cross');
document.addEventListener('pointermove',function(e){
 if(e.target===hit){var r=hit.getBoundingClientRect(),f=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),i=Math.round(f*(U.length-1)),x=+hit.getAttribute('x')+f*+hit.getAttribute('width');
  cross.setAttribute('x1',x);cross.setAttribute('x2',x);cross.style.display='';show(e,U[i][0]+': '+(U[i][1]<0?'−':'')+Math.abs(U[i][1])+'% from the high');return;}
 cross.style.display='none';var t=e.target.closest&&e.target.closest('[data-tip]');if(t)show(e,t.getAttribute('data-tip'));else tip.style.display='none';
});
addEventListener('scroll',function(){tip.style.display='none';},true);
})();
</script></body></html>
`;
fs.writeFileSync(OUT, html);

// list it in the admin Reports tab (newest first)
const IDX = path.join(path.dirname(OUT), 'index.json');
const entry = { slug: 'big-swings', title: 'Big Swings: How Often They Happen and in Which Months', summary: `Visual report on the three bots' backtest, April 2020 to ${nice(D.end)}, open trades counted every 4 hours: falls of 15% or more within a week happened ${D.falls.length} times and rises of 20% or more ${D.rises} times; the deepest fall was ${pc(-deepest)}; no calendar month is reliably worse. Charts of every fall, a month-by-year map, recovery times and what came after each sharp fall. A test on past prices, not a promise; no bot changed.`, updated: 'Nov 26, 2026', kind: 'Research', file: 'big-swings.html' };
let raw = fs.readFileSync(IDX, 'utf8');
if (!JSON.parse(raw).some((r) => r.slug === entry.slug)) {
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const block = JSON.stringify(entry, null, 2).split('\n').map((l) => '  ' + l).join(eol);
  raw = raw.replace('[', () => '[' + eol + block + ',');
  JSON.parse(raw);
  fs.writeFileSync(IDX, raw);
}
console.log('written', OUT, (html.length / 1024).toFixed(0) + ' KB');
