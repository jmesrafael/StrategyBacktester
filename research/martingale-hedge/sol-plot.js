// sol-plot.js: draws out/sol-rsi.html (inline SVG) from out/sol-rsi.json: example baskets + cumulative USDT
'use strict';
process.env.TF = 'h1';
const fs = require('fs'), L = require('./lib.js');
const BASE = 100, ctx = L.load('SOL'), m = ctx.m15, res = JSON.parse(fs.readFileSync('out/sol-rsi.json'));
const R = res.find((r) => r.z === 2 && r.N === 5), W = 1100, H = 460, ml = 60, mr = 150, mt = 14, mb = 28;
const day = (t) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');
const BLUE = '#2a78d6', RED = '#e34948';
const text = (x, y, s, extra = '') => `<text x="${x}" y="${y}" ${extra}>${s}</text>`;
function basketSvg(b) {
  const i0 = Math.max(0, ctx.g15.length && m.T.findIndex((t) => t + 3600 > b.t0) - 30);
  let i1 = m.T.findIndex((t) => t + 3600 > b.t1); i1 = Math.min(m.n - 1, i1 + 10);
  const Z = b.U - b.D, tpUp = b.U + b.T, tpDn = b.D - b.T;
  let lo = tpDn, hi = tpUp; for (let i = i0; i <= i1; i++) { lo = Math.min(lo, m.L[i]); hi = Math.max(hi, m.H[i]); }
  const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
  const X = (t) => ml + ((t - m.T[i0]) / (m.T[i1] + 3600 - m.T[i0])) * (W - ml - mr), Y = (p) => mt + ((hi - p) / (hi - lo)) * (H - mt - mb);
  let s = `<svg viewBox="0 0 ${W} ${H}"><rect x="${ml}" y="${Y(b.U)}" width="${W - ml - mr}" height="${Y(b.D) - Y(b.U)}" fill="#eda100" opacity="0.16"/>`;
  const bw = Math.max(1, ((W - ml - mr) / (i1 - i0 + 1)) * 0.6);
  for (let i = i0; i <= i1; i++) { const x = X(m.T[i] + 1800), up = m.C[i] >= m.O[i]; s += `<line x1="${x}" x2="${x}" y1="${Y(m.H[i])}" y2="${Y(m.L[i])}" stroke="#8a8983"/><rect x="${x - bw / 2}" y="${Y(Math.max(m.O[i], m.C[i]))}" width="${bw}" height="${Math.max(1, Math.abs(Y(m.O[i]) - Y(m.C[i])))}" fill="${up ? '#fcfcfb' : '#8a8983'}" stroke="#8a8983"/>`; }
  const line = (p, c, dash, label) => `<line x1="${ml}" x2="${W - mr}" y1="${Y(p)}" y2="${Y(p)}" stroke="${c}" stroke-width="2" stroke-dasharray="${dash}"/>` + text(W - mr + 8, Y(p) + 4, `${label} ${p.toFixed(2)}`);
  s += line(tpUp, '#52514e', '', 'TP long 4Z') + line(b.U, BLUE, '6 4', 'LONG level') + line(b.D, RED, '6 4', 'SHORT level') + line(tpDn, '#52514e', '', 'TP short 4Z');
  b.log.forEach((g, k) => { const x = X(g.t), y = Y(g.px), c = g.dir > 0 ? BLUE : RED; s += `<circle cx="${x}" cy="${y}" r="10" fill="${c}" stroke="#fcfcfb" stroke-width="2"><title>leg ${k + 1} ${g.dir > 0 ? 'LONG' : 'SHORT'} ${(BASE * g.q * b.entry).toFixed(0)} USDT at ${g.px.toFixed(2)} ${day(g.t)} UTC</title></circle>` + text(x, y + 4, k + 1, 'text-anchor="middle" style="fill:#fff;font-weight:600"'); });
  s += `<rect x="${X(b.t1) - 6}" y="${Y(b.exitP) - 6}" width="12" height="12" fill="#0b0b0b" stroke="#fcfcfb" stroke-width="2"/>` + text(X(b.t1), Y(b.exitP) - 10, `exit ${b.exitP.toFixed(2)}`, 'text-anchor="middle"');
  s += text(ml, H - 8, day(m.T[i0])) + text(W - mr, H - 8, day(m.T[i1]), 'text-anchor="end"') + text(4, Y(hi - pad) + 4, (hi - pad).toFixed(2)) + text(4, Y(lo + pad), (lo + pad).toFixed(2));
  return s + '</svg>';
}
const legsTable = (b) => `<table><tr><th>leg</th><th>side</th><th>size USDT</th><th>price</th><th>time (UTC)</th></tr>${b.log.map((g, k) => `<tr><td>${k + 1}</td><td>${g.dir > 0 ? 'LONG' : 'SHORT'}</td><td>${(BASE * g.q * b.entry).toFixed(0)}</td><td>${g.px.toFixed(3)}</td><td>${day(g.t)}</td></tr>`).join('')}</table><p>Basket result: <b>${(b.pnl * BASE).toFixed(2)} USDT</b> (${b.why === 'tp' ? 'take profit' : 'basket stop'}), closed ${day(b.t1)} UTC.</p>`;
const recent = R.baskets.slice().reverse();
const win = recent.find((b) => b.why === 'tp' && b.log.length === 3 && b.t1 - b.t0 < 10 * 86400) || recent.find((b) => b.why === 'tp' && b.log.length >= 3);
const loss = recent.find((b) => b.why === 'stop' && b.t1 - b.t0 < 14 * 86400) || recent.find((b) => b.why === 'stop');
function equity() {
  const series = [[1, '#2a78d6', '1 leg (no martingale)'], [5, '#eb6834', '5 legs'], [8, '#1baf7a', '8 legs']].map(([N, c, name]) => { let e = 0; return { c, name, pts: res.find((r) => r.z === 2 && r.N === N).baskets.map((b) => [b.t1, (e += b.pnl * BASE)]) }; });
  const all = series.flatMap((s) => s.pts), t0 = Math.min(...all.map((p) => p[0])), t1 = Math.max(...all.map((p) => p[0]));
  const lo = Math.min(0, ...all.map((p) => p[1])), hi = Math.max(0, ...all.map((p) => p[1]));
  const X = (t) => ml + ((t - t0) / (t1 - t0)) * (W - ml - mr), Y = (v) => mt + ((hi - v) / (hi - lo)) * (H - mt - mb);
  let s = `<svg viewBox="0 0 ${W} ${H}"><line x1="${ml}" x2="${W - mr}" y1="${Y(0)}" y2="${Y(0)}" stroke="#8a8983"/>` + text(4, Y(0) + 4, '0') + text(4, Y(hi) + 8, hi.toFixed(0)) + text(4, Y(lo), lo.toFixed(0));
  const ends = [];
  for (const q of series) { s += `<polyline fill="none" stroke="${q.c}" stroke-width="2" points="${q.pts.map((p) => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}"/>`; const v = q.pts.at(-1)[1]; let y = Y(v); while (ends.some((e) => Math.abs(e - y) < 14)) y += 14; ends.push(y); s += `<circle cx="${W - mr + 8}" cy="${y}" r="4" fill="${q.c}"/>` + text(W - mr + 16, y + 4, `${q.name}: ${v.toFixed(0)}`); }
  for (let y = 2021; y <= 2026; y++) { const x = X(Date.parse(y + '-01-01') / 1000); s += text(x, H - 8, y, 'text-anchor="middle"'); }
  return s + '</svg>';
}
fs.writeFileSync('out/sol-rsi.html', `<!doctype html><meta charset="utf-8"><title>SOL 1h RSI oversold martingale, 4R TP</title><style>body{font:14px system-ui,sans-serif;color:#0b0b0b;background:#fcfcfb;max-width:1120px;margin:20px auto}svg{width:100%;height:auto}svg text{font-size:12px;fill:#52514e}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:3px 10px;text-align:right}</style>
<h2>SOL 1h: RSI oversold (&le;30) opens LONG, x2 ladder 100 / 200 / 400 / 800 / 1600 USDT, zone 2 ATR, TP 4 x zone</h2>
<p>Shaded band = martingale zone. Circles = legs (blue LONG, red SHORT), square = basket exit. The basket closes when its net profit reaches what leg 1 would make at 4 x zone, so a larger later leg can close it before the grey TP line.</p>
<h3>Example winner that needed hedging</h3>${basketSvg(win)}${legsTable(win)}<h3>Example full-ladder loss</h3>${basketSvg(loss)}${legsTable(loss)}
<h3>Cumulative net USDT, zone 2 ATR, first leg 100 USDT (costs included)</h3>${equity()}`);
console.log('win', day(win.t0), (win.pnl * BASE).toFixed(2), win.log.length, 'loss', day(loss.t0), (loss.pnl * BASE).toFixed(2));
