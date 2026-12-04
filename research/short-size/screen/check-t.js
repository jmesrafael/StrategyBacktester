#!/usr/bin/env node
// Post-hoc checks of the one screen survivor (T-CORE shorts x0.5): neighbours and year by year. Labelled post-hoc; counts as extra variants.
'use strict';
process.argv[2] = 'validate'; // reuse nothing from screen.js main; re-implement minimal pieces below
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..');
const W = { bbcore: 0.5, icore: 0.25, tcore: 0.25 }, PCT = 0.025, CAP = 500;
const sec = (s) => Math.floor(Date.parse(s.replace(' ', 'T') + 'Z') / 1000);
const L = fs.readFileSync(path.join(ROOT, 'bot-tester/out/winloss-2020/trades.csv'), 'utf8').trim().split('\n'), H = L[0].split(',');
const T = L.slice(1).map((l) => { const a = l.split(','), o = {}; H.forEach((k, i) => (o[k] = a[i])); return { bot: o.bot, dir: +o.dir, t: sec(o.t), tx: sec(o.tExit), R: +o.R, risk: +o.riskUsd, fees: +o.fees, usd: +o.usd }; });
T.forEach((x) => { x.R2 = x.R + 1.4 * x.fees / x.risk; });
{ const ev = []; T.forEach((x, i) => { ev.push([x.t, 1, i]); ev.push([x.tx, 0, i]); }); ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let E = 1000;
  for (const [, ty, i] of ev) { const x = T[i]; if (ty) x.q = Math.max(0.2, Math.min(2, x.risk / Math.min(CAP, PCT * W[x.bot] * E))); else E += x.usd; } }
function sim(tr, mult, k = 1, c2 = false) {
  const ev = []; tr.forEach((x, i) => { ev.push([x.t, 1, i]); ev.push([x.tx, 0, i]); }); ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let E = 1000, pk = 1000, dd = 0; const r = [];
  for (const [, ty, i] of ev) { const x = tr[i]; if (ty) { r[i] = x.q * Math.min(CAP, PCT * W[x.bot] * E) * mult(x) * k; continue; } E += (c2 ? x.R2 : x.R) * r[i]; pk = Math.max(pk, E); dd = Math.max(dd, 1 - E / pk); }
  return { end: E, dd };
}
function excess(p, mult, c2) {
  const tr = T.filter((x) => x.t >= p[0] && x.t < p[1]), y = (p[1] - p[0]) / (365.25 * 86400), v = sim(tr, mult, 1, c2);
  let lo = 0.01, hi = 4; for (let j = 0; j < 50; j++) { const m = (lo + hi) / 2; if (sim(tr, () => 1, m, c2).dd < v.dd) lo = m; else hi = m; }
  const c = sim(tr, () => 1, (lo + hi) / 2, c2), g = (e) => Math.pow(e.end / 1000, 1 / y) - 1;
  return { v: g(v), c: g(c), ex: g(v) - g(c), dd: v.dd };
}
const P = { A: ['2020-01-01 00:00', '2023-01-01 00:00'], B: ['2023-01-01 00:00', '2026-11-30 20:01'] };
const Y = [2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => [String(y), [`${y}-01-01 00:00`, y === 2026 ? '2026-11-30 20:01' : `${y + 1}-01-01 00:00`]]);
const f = (x) => (x >= 0 ? '+' : '') + (x * 100).toFixed(1);
const V = {};
for (const m of [0.75, 0.5, 0.25, 0]) V[`T short x${m}`] = (x) => (x.dir === -1 && x.bot === 'tcore' ? m : 1);
for (const m of [0.75, 0.5]) V[`I short x${m}`] = (x) => (x.dir === -1 && x.bot === 'icore' ? m : 1);
V['I+T short x0.5'] = (x) => (x.dir === -1 && x.bot !== 'bbcore' ? 0.5 : 1);
console.log('| Variant | A 1x | A 2x | B 1x | B 2x | ' + Y.map((y) => y[0]).join(' | ') + ' |');
console.log('|---|---|---|---|---|' + Y.map(() => '---|').join(''));
for (const [n, m] of Object.entries(V)) {
  const cells = [['A', 0], ['A', 1], ['B', 0], ['B', 1]].map(([p, c]) => f(excess(P[p].map(sec), m, !!c).ex));
  const yc = Y.map(([, p]) => f(excess(p.map(sec), m, false).ex));
  console.log(`| ${n} | ${cells.join(' | ')} | ${yc.join(' | ')} |`);
}
// T-CORE R by side and year (weighted context)
const by = {}; for (const x of T) if (x.bot === 'tcore') { const y = new Date(x.t * 1000).getUTCFullYear(), k = y + (x.dir === 1 ? 'L' : 'S'); by[k] = by[k] || [0, 0]; by[k][0] += x.R; by[k][1]++; }
console.log('\nT-CORE R (count) by year, long / short:'); for (const y of [2020, 2021, 2022, 2023, 2024, 2025, 2026]) console.log(y, (by[y + 'L'] || [0, 0]).map((v) => v.toFixed(0)).join(' ('), ') /', (by[y + 'S'] || [0, 0]).map((v) => v.toFixed(0)).join(' ('), ')');
