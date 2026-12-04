// account.js: what the R results mean for a $10,000 account (8 selection coins, one basket per coin at a time,
// each basket sized so its planned worst case = risk% of current equity; compounding). Also the gross leverage needed.
'use strict';
const fs = require('fs'), L = require('./lib.js');
const cases = [
  ['Your example: RSI 30/70, no filter, zone 1 ATR, TP 3x zone, x2, 5 legs', { entry: 'rsi', filter: 'none', vol: false, zMode: 'atr', z: 1, tr: 3, sizing: 2, N: 5 }],
  ['Image-style zone recovery: zone 1 ATR, TP 1x zone, calc sizing, 8 legs', { entry: 'rsi', filter: 'none', vol: false, zMode: 'atr', z: 1, tr: 1, sizing: 'calc', N: 8 }],
  ['Best IS config (rsix incloud4h+vol, zone 3 ATR, TP 2x, calc, 8 legs)', { entry: 'rsix', filter: 'incloud4h', vol: true, zMode: 'atr', z: 3, tr: 2, sizing: 'calc', N: 8 }],
  ['Highest win rate (rsix squeeze+vol, zone 3 ATR, TP 1x, calc, 8 legs)', { entry: 'rsix', filter: 'squeeze', vol: true, zMode: 'atr', z: 3, tr: 1, sizing: 'calc', N: 8 }],
];
const f = (x, d = 1) => (+x).toFixed(d);
let md = `# Account illustration ($10,000, 8 selection coins, compounding)\n\n| setup | period | baskets | win | risk per basket (planned worst case) | gross leverage at peak | final equity | max drawdown | worst single basket |\n|---|---|---|---|---|---|---|---|---|\n`;
for (const [name, cfg] of cases) for (const [pl, a, b] of [['IS 2020-23', 0, L.OOS_FROM], ['OOS 2024-26', L.OOS_FROM, Infinity]]) {
  const bs = []; for (const c of L.SEL) { const ctx = L.load(c); bs.push(...L.simCoin(ctx, L.signal(ctx, cfg.entry, cfg.filter, cfg.vol), cfg, a, b)); }
  bs.sort((x, y) => x.t1 - y.t1);
  const zs = bs.map((x) => x.Zp).sort((x, y) => x - y), zp = zs[zs.length >> 1]; // median zone width as a fraction of price
  const p = L.plan(1, 1, 1 - zp, cfg.tr * zp, cfg.N, cfg.sizing, 1), levPerRisk = p.peakNotional / p.R; // gross notional per 1 unit of worst-case loss
  const win = bs.filter((x) => x.r > 0).length / bs.length;
  for (const risk of [0.01, 0.05, 0.2]) {
    let eq = 10000, pk = eq, dd = 0, worst = 0;
    for (const x of bs) { const d = eq * risk * x.r; worst = Math.min(worst, d / eq); eq += d; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); if (eq <= 0) { eq = 0; break; } }
    md += `| ${name} | ${pl} | ${bs.length} | ${f(win * 100)}% | ${risk * 100}% | ${f(levPerRisk * risk, 1)}x per coin (zone ${f(zp * 100, 2)}%) | $${Math.round(eq).toLocaleString('en-US')} | ${f(dd * 100)}% | ${f(worst * 100, 2)}% |\n`;
  }
}
fs.writeFileSync('out/account.md', md); console.log(md);
