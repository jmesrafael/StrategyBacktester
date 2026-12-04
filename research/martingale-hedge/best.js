// best.js: checks for the best SOL config (picked on SOL IS): 4h swing breakout + volume, stop 2 ATR, TP 8 ATR, no martingale
'use strict';
process.env.TF = 'h4';
const fs = require('fs'), L = require('./lib.js');
const cfg = { zMode: 'atr', z: 2, tr: 4, sizing: 1, N: 1 }, OTHERS = [...L.SEL, ...L.HOLD].filter((c) => c !== 'SOL');
const run = (coins, a, b, x = {}) => { const all = []; for (const c of coins) { const ctx = L.load(c); all.push(...L.simCoin(ctx, L.signal(ctx, 'bo', 'none', true), { ...cfg, ...x }, a, b)); } return all; };
const row = (name, bs) => { const s = L.stats(bs); return `| ${name} | ${s.n} | ${(s.win * 100).toFixed(1)}% | ${s.avgR.toFixed(3)} | ${s.pf.toFixed(2)} | ${s.sumR.toFixed(1)} | ${s.dd.toFixed(1)} | ${s.ex3.toFixed(1)} | ${Object.entries(s.years).map(([y, v]) => y.slice(2) + ':' + v.toFixed(0)).join(' ')} |`; };
let md = `# 4h breakout + volume, stop 2 ATR, TP 8 ATR (1R = stop)\n\n| test | trades | win | avg R | PF | total R | max DD R | ex-best-3 R | R by year |\n|---|---|---|---|---|---|---|---|---|\n`;
const O = L.OOS_FROM;
md += [row('SOL 2020-23 (picking period)', run(['SOL'], 0, O)), row('SOL 2024-26', run(['SOL'], O, Infinity)), row('SOL 2024-26, 2x costs', run(['SOL'], O, Infinity, { cm: 2 })), row('SOL 2024-26, adverse fills', run(['SOL'], O, Infinity, { order: 'adverse' })), row('SOL 2024-26, 1 bar late', run(['SOL'], O, Infinity, { delay: 1 })),
  row('11 other coins, all years', run(OTHERS, 0, Infinity)), row('11 other coins, 2024-26', run(OTHERS, O, Infinity)), row('11 other coins, 2024-26, 2x costs', run(OTHERS, O, Infinity, { cm: 2 }))].join('\n') + '\n\n## Per coin, all years\n| coin | trades | win | avg R | PF | total R | max DD R | ex-best-3 R | R by year |\n|---|---|---|---|---|---|---|---|---|\n' + ['SOL', ...OTHERS].map((c) => row(c, run([c], 0, Infinity))).join('\n') + '\n';
fs.writeFileSync('out/best.md', md); console.log(md);
