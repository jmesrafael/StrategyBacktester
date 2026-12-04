// Trade chart for the win/loss report: candles + each trade as a position box (entry to exit), its stop, numbered badges,
// a title, a key and a numbered trade list under the chart. Self-contained SVG, so the same file works as a snapshot.
'use strict';
const C = { win: '#1fb0a0', loss: '#e8624f', panel: '#0f1629', grid: '#1c2644', muted: '#8d9ac0', text: '#e8ecf6', up: '#9aa5c6', down: '#4c5880', band: '#18213c', badge: '#e8ecf6' };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const F = 'font-family="Segoe UI,system-ui,Arial,sans-serif"';
const d = (t, y) => { const x = new Date(t * 1000); return `${x.getUTCDate()} ${MON[x.getUTCMonth()]}${y ? ' ' + x.getUTCFullYear() : ''}`; };
const px = (v) => (v >= 1000 ? v.toFixed(0) : v >= 100 ? v.toFixed(1) : v >= 10 ? v.toFixed(2) : v >= 1 ? v.toFixed(3) : v.toPrecision(4));
const sR = (x, k = 1) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(k) + 'R';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/\n/g, '&#10;');
const WHY = { stop: 'hit stop', trail: 'trailing stop', time: 'time limit', target: 'target', tp: 'target', manual: 'closed' };
const txt = (x, y, s, o = {}) => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" fill="${o.fill || C.text}" font-size="${o.size || 12}"${o.bold ? ' font-weight="700"' : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''} ${F}>${s}</text>`;
const tag = (x, y, s, col, o = {}) => { const w = s.length * 6.4 + 12, x0 = o.anchor === 'end' ? x - w : o.anchor === 'middle' ? x - w / 2 : x;
  return `<rect x="${x0.toFixed(1)}" y="${(y - 13).toFixed(1)}" width="${w.toFixed(1)}" height="18" rx="5" fill="${col}"/>${txt(x0 + w / 2, y, s, { size: 11.5, bold: true, anchor: 'middle', fill: o.ink || C.panel })}`; };

// ch = { coin, hours, c: [[time, open, high, low, close]], marks: [trade] }
// o = { title, sub, band: [from, to], single: true for one-trade charts }
function chart(ch, o = {}) {
  const w = 920, L = 14, Rm = 72, n = ch.c.length, slot = (w - L - Rm) / n, sec = ch.hours * 3600;
  const marks = [...ch.marks].sort((a, b) => a.t - b.t);
  const T = 74, PH = o.single ? 300 : 270, B = T + PH, AX = B + 22;            // plot area
  const cols = 1, rowsN = o.single ? 0 : Math.ceil(marks.length / cols), LIST = o.single ? 0 : 34 + rowsN * 20;
  const h = AX + 14 + LIST;
  const vals = [...ch.c.flatMap((c) => [c[2], c[3]]), ...marks.flatMap((m) => [m.entry, m.exit, m.stop])];
  const sp0 = Math.log(Math.max(...vals)) - Math.log(Math.min(...vals)), pad = o.single ? 0.1 * sp0 + 0.02 : 0.03;
  const lo = Math.log(Math.min(...vals)) - pad, hi = Math.log(Math.max(...vals)) + pad + 0.02;
  const y = (v) => T + PH * (1 - (Math.log(v) - lo) / (hi - lo));
  const x = (t) => L + ((t - ch.c[0][0]) / sec + 0.5) * slot;
  const clampX = (v) => Math.max(L, Math.min(w - Rm, v));
  let g = `<rect width="${w}" height="${h}" rx="10" fill="${C.panel}"/>`;
  // title, subtitle, key
  g += txt(L + 2, 24, esc(o.title || ch.coin), { size: 16, bold: true });
  if (o.sub) g += txt(L + 2, 44, esc(o.sub), { size: 12.5, fill: C.muted });
  const key = [[`<rect x="0" y="-9" width="16" height="10" rx="2" fill="${C.win}" fill-opacity=".35" stroke="${C.win}"/>`, 'trade in profit'], [`<rect x="0" y="-9" width="16" height="10" rx="2" fill="${C.loss}" fill-opacity=".35" stroke="${C.loss}"/>`, 'trade in loss'],
    [`<line x1="0" x2="16" y1="-4" y2="-4" stroke="${C.loss}" stroke-dasharray="4 3" stroke-width="1.5"/>`, 'first stop'], [`<path d="M2 0L14 0L8 -10Z" fill="${C.badge}"/>`, 'long (buy)'], [`<path d="M2 -10L14 -10L8 0Z" fill="${C.badge}"/>`, 'short (sell)']];
  let kx = L + 2; for (const [sym, lab] of key) { g += `<g transform="translate(${kx},62)">${sym}</g>` + txt(kx + 21, 62, lab, { size: 11.5, fill: C.muted }); kx += 21 + lab.length * 6.3 + 18; }
  // window band
  if (o.band) { const a = clampX(x(o.band[0])), b = clampX(x(o.band[1])); g += `<rect x="${a.toFixed(1)}" y="${T}" width="${(b - a).toFixed(1)}" height="${PH}" fill="${C.band}"/>` + txt((a + b) / 2, T + 15, 'THE TWO WEEKS', { size: 10.5, bold: true, fill: C.muted, anchor: 'middle' }); }
  // grid + price axis
  for (let k = 0; k <= 4; k++) { const v = Math.exp(lo + 0.03 + (hi - lo - 0.08) * k / 4), yy = y(v);
    g += `<line x1="${L}" x2="${w - Rm + 4}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="${C.grid}"/>` + txt(w - Rm + 9, yy + 4, px(v), { size: 11.5, fill: C.muted }); }
  for (let k = 0; k < 6; k++) { const i = Math.round((n - 1) * (k + 0.5) / 6); g += txt(x(ch.c[i][0]), AX, d(ch.c[i][0], k === 0), { size: 11.5, fill: C.muted, anchor: 'middle' }); }
  // candles
  const bw = Math.max(1.2, slot * 0.6);
  for (const c of ch.c) { const up = c[4] >= c[1], cx = x(c[0]), col = up ? C.up : C.down, top = y(Math.max(c[1], c[4])), bot = y(Math.min(c[1], c[4]));
    g += `<line x1="${cx.toFixed(1)}" x2="${cx.toFixed(1)}" y1="${y(c[2]).toFixed(1)}" y2="${y(c[3]).toFixed(1)}" stroke="${col}"/><rect x="${(cx - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, bot - top).toFixed(1)}" fill="${col}"/>`; }
  // trades: boxes first, then markers and badges on top
  const badges = [];
  marks.forEach((m, k) => {
    const win = m.R > 0, col = win ? C.win : C.loss, x0 = clampX(x(m.t)), x1 = Math.max(x0 + 4, clampX(x(m.tExit))), ye = y(m.entry), yx = y(m.exit), ys = y(m.stop);
    const tip = `#${k + 1} ${ch.coin} ${m.dir === 1 ? 'long' : 'short'} · ${m.bot}\nIn ${d(m.t, true)} at ${px(m.entry)}\nStop ${px(m.stop)}\nOut ${d(m.tExit, true)} at ${px(m.exit)} (${WHY[m.why] || m.why})\nResult ${sR(m.R, 2)}`;
    let s = `<rect x="${x0.toFixed(1)}" y="${Math.min(ye, yx).toFixed(1)}" width="${(x1 - x0).toFixed(1)}" height="${Math.max(2, Math.abs(yx - ye)).toFixed(1)}" fill="${col}" fill-opacity="${o.single ? 0.16 : 0.28}" stroke="${col}" stroke-width="1.2"/>`;
    s += `<line x1="${x0.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${ys.toFixed(1)}" y2="${ys.toFixed(1)}" stroke="${C.loss}" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    s += `<line x1="${x0.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${ye.toFixed(1)}" y2="${ye.toFixed(1)}" stroke="${C.badge}" stroke-width="1.2" opacity=".75"/>`;
    s += `<circle cx="${x1.toFixed(1)}" cy="${yx.toFixed(1)}" r="4" fill="${col}" stroke="${C.panel}" stroke-width="1.5"/>`;
    const tri = m.dir === 1 ? `M${x0 - 6} ${ye + 10}L${x0 + 6} ${ye + 10}L${x0} ${ye}Z` : `M${x0 - 6} ${ye - 10}L${x0 + 6} ${ye - 10}L${x0} ${ye}Z`;
    s += `<path d="${tri}" fill="${C.badge}" stroke="${C.panel}" stroke-width="1"/>`;
    s += `<rect x="${x0.toFixed(1)}" y="${Math.min(ye, yx, ys).toFixed(1)}" width="${(x1 - x0).toFixed(1)}" height="${Math.max(10, Math.max(ye, yx, ys) - Math.min(ye, yx, ys)).toFixed(1)}" fill="transparent"/>`;
    g += `<g data-tip="${esc(tip)}">${s}</g>`;
    if (!o.single) { // numbered badge above (long) or below (short) the entry, nudged so badges don't overlap
      let by = m.dir === 1 ? Math.min(ye, ys) - 18 : Math.max(ye, ys) + 18; by = Math.max(T + 26, Math.min(B - 8, by));
      for (let tries = 0; tries < 8 && badges.some((b) => Math.abs(b.x - x0) < 18 && Math.abs(b.y - by) < 18); tries++) by += m.dir === 1 ? -18 : 18;
      by = Math.max(T + 10, Math.min(B - 8, by)); badges.push({ x: x0, y: by });
      g += `<circle cx="${x0.toFixed(1)}" cy="${by.toFixed(1)}" r="8.5" fill="${col}" stroke="${C.panel}" stroke-width="1.5"/>` + txt(x0, by + 4, k + 1, { size: 11, bold: true, anchor: 'middle', fill: C.panel });
    }
  });
  if (o.single && marks.length) { // one trade: label everything on the chart
    const m = marks[0], win = m.R > 0, x0 = clampX(x(m.t)), x1 = clampX(x(m.tExit)), ye = y(m.entry), yx = y(m.exit), ys = y(m.stop);
    const days = Math.round((m.tExit - m.t) / 86400);
    g += tag(x0 + 12, m.dir === 1 ? ye - 10 : ye + 22, `${m.dir === 1 ? 'BUY' : 'SELL SHORT'} ${d(m.t)} · ${px(m.entry)}`, C.badge);
    g += tag(x0 + 12, ys + (m.dir === 1 ? 22 : -10), `First stop ${px(m.stop)} (risk 1R)`, C.loss, { ink: C.panel });
    g += tag(x1 - 8, yx - 12, `${m.dir === 1 ? 'SELL' : 'BUY BACK'} ${d(m.tExit)} · ${px(m.exit)} · ${sR(m.R)}`, win ? C.win : C.loss, { anchor: 'end' });
    const ym = (Math.min(ye, yx) + Math.max(ye, yx)) / 2;
    if (x1 - x0 > 160) g += txt((x0 + x1) / 2, Math.max(ye, yx) + 26 < B - 4 ? Math.max(ye, yx) + 26 : ym, `held ${days} days`, { size: 12, fill: C.muted, anchor: 'middle' });
  }
  // numbered trade list
  if (!o.single && marks.length) {
    const top0 = AX + 22; g += `<line x1="${L}" x2="${w - L}" y1="${top0}" y2="${top0}" stroke="${C.grid}"/>` + txt(L + 2, top0 + 20, `${ch.coin} trades in this chart`, { size: 12, bold: true, fill: C.muted });
    const cw = (w - 2 * L) / cols;
    marks.forEach((m, k) => { const cx = L + 2 + Math.floor(k / rowsN) * cw, cy = top0 + 40 + (k % rowsN) * 20, win = m.R > 0;
      g += `<circle cx="${cx + 8}" cy="${cy - 4}" r="8" fill="${win ? C.win : C.loss}"/>` + txt(cx + 8, cy, k + 1, { size: 10.5, bold: true, anchor: 'middle', fill: C.panel });
      g += txt(cx + 22, cy, `${m.dir === 1 ? '▲ Long' : '▼ Short'} · ${m.bot}`, { size: 12 });
      g += txt(cx + 150, cy, `${d(m.t)} ${px(m.entry)} → ${d(m.tExit)} ${px(m.exit)} · ${WHY[m.why] || m.why}`, { size: 12, fill: C.muted });
      g += txt(cx + cw - 16, cy, sR(m.R), { size: 12, bold: true, anchor: 'end', fill: win ? C.win : C.loss }); });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.title || ch.coin)}">${g}</svg>`;
}
module.exports = { chart };
