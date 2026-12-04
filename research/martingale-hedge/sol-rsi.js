// sol-rsi.js: SOL, 1h RSI(14) crosses into <= 30 -> LONG, zone recovery ladder x2, TP = 4 x zone. Amounts in USDT, first leg 100 USDT.
'use strict';
process.env.TF = 'h1';
const fs = require('fs'), L = require('./lib.js');
const BASE = 100, ctx = L.load('SOL'), all = L.signal(ctx, 'rsi', 'none', false), sig = all.map((d) => (d > 0 ? d : 0));
const res = [];
for (const z of [1, 2, 3]) for (const N of [1, 2, 3, 4, 5, 6, 8]) {
  const bs = L.simCoin(ctx, sig, { zMode: 'atr', z, tr: 4, sizing: 2, N, log: true });
  const stat = (a) => { let net = 0, pk = 0, dd = 0, w = 0, gw = 0, gl = 0, worst = 0; for (const b of a) { const u = b.pnl * BASE; net += u; pk = Math.max(pk, net); dd = Math.max(dd, pk - net); if (u > 0) { w++; gw += u; } else gl -= u; worst = Math.min(worst, u); } return { n: a.length, tp: a.filter((b) => b.why === 'tp').length, win: w, net, dd, avgWin: w ? gw / w : 0, avgLoss: a.length - w ? -gl / (a.length - w) : 0, worst }; };
  const years = {}; for (const b of bs) { const y = L.yearOf(b.t1); years[y] = (years[y] || 0) + b.pnl * BASE; }
  const zs = bs.map((b) => b.Zp).sort((a, b) => a - b);
  res.push({ z, N, zonePct: zs[zs.length >> 1] * 100, peakNotional: BASE * (2 ** N - 1), all: stat(bs), is: stat(bs.filter((b) => b.t0 < L.OOS_FROM)), oos: stat(bs.filter((b) => b.t0 >= L.OOS_FROM)), years, baskets: bs });
}
fs.writeFileSync('out/sol-rsi.json', JSON.stringify(res));
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(0);
let md = `# SOL 1h RSI oversold -> LONG, x2 recovery ladder, TP 4 x zone. First leg ${BASE} USDT, fees + slippage + funding included. Sep 2020 .. Dec 2026\n\n| zone | max legs | largest total position USDT | baskets | TP hit | net USDT | net 2020-23 | net 2024-26 | avg win | avg loss | worst basket | max drawdown USDT |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
for (const r of res) md += `| ${r.z} ATR (${r.zonePct.toFixed(1)}%) | ${r.N} | ${r.peakNotional} | ${r.all.n} | ${(100 * r.all.tp / r.all.n).toFixed(1)}% | ${f(r.all.net)} | ${f(r.is.net)} | ${f(r.oos.net)} | ${r.all.avgWin.toFixed(2)} | ${r.all.avgLoss.toFixed(2)} | ${r.all.worst.toFixed(0)} | ${r.all.dd.toFixed(0)} |\n`;
md += `\n## Net USDT by year\n| zone | legs | ${[2020, 2021, 2022, 2023, 2024, 2025, 2026].join(' | ')} |\n|---|---|---|---|---|---|---|---|---|\n`;
for (const r of res) md += `| ${r.z} ATR | ${r.N} | ${[2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => f(r.years[y] || 0)).join(' | ')} |\n`;
fs.writeFileSync('out/sol-rsi.md', md); console.log(md);
