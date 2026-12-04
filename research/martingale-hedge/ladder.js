// ladder.js [coins] [cm]: signal-free test of the ladder itself (added after the first IS look: deep ladders showed
// zero stops in-sample, so their expectancy cannot be read from the grid). Baskets start at random 15m bars, back to back,
// on every coin and the full history, so each ladder shape gets tens of thousands of baskets.
// For each shape: stop frequency (with a 95% upper bound) vs the break-even stop frequency the shape can afford.
'use strict';
const fs = require('fs'), L = require('./lib.js');
const coins = (process.argv[2] || [...L.SEL, ...L.HOLD].join(',')).split(','), cm = +(process.argv[3] || 1);
const shapes = [];
for (const z of [1, 2, 3, 5]) for (const tr of [0.5, 1, 2, 3]) for (const sizing of [1.5, 2, 'calc']) for (const N of [1, 2, 3, 4, 5, 6, 8, 10]) {
  if (N === 1 && sizing !== 2) continue; shapes.push({ zMode: 'atr', z, tr, sizing: N === 1 ? 1 : sizing, N });
}
const acc = shapes.map(() => ({ n: 0, stops: 0, s: 0, winR: 0, lossR: 0, wins: 0, years: {}, legs: 0, fund: 0, perCoin: {} }));
for (const c of coins) {
  const ctx = L.load(c), sig = L.randomSignal(ctx, ctx.m15.n / 2, 12345 + c.charCodeAt(0));
  shapes.forEach((P, k) => {
    const bs = L.simCoin(ctx, sig, { ...P, cm }), a = acc[k];
    let cs = 0;
    for (const b of bs) { a.n++; a.s += b.r; cs += b.r; a.legs += b.legs; if (b.why === 'stop') a.stops++; if (b.r > 0) { a.wins++; a.winR += b.r; } else a.lossR -= b.r; const y = L.yearOf(b.t1); a.years[y] = (a.years[y] || 0) + b.r; a.fund += b.fund / b.R; }
    a.perCoin[c] = +cs.toFixed(2);
  });
  console.error('done', c);
  L.load(c).memo.clear();
}
const f = (x, d = 3) => (+x).toFixed(d);
const rows = shapes.map((P, k) => {
  const a = acc[k], p = a.stops / a.n, avgWin = a.wins ? a.winR / a.wins : 0;
  const ub = p + 1.96 * Math.sqrt(Math.max(p * (1 - p), 1 / a.n) / a.n); // ~95% upper bound
  const be = avgWin / (avgWin + 1); // stop frequency at which avg win == avg 1R loss
  return { ...P, n: a.n, avgR: a.s / a.n, sumR: a.s, stopRate: p, stopUB: ub, breakEven: be, avgWin, legs: a.legs / a.n, years: a.years, perCoin: a.perCoin, coinsPos: Object.values(a.perCoin).filter((x) => x > 0).length, fundR: a.fund / a.n };
});
fs.writeFileSync(`out/ladder${cm !== 1 ? '-x' + cm : ''}.json`, JSON.stringify(rows));
let md = `# Ladder test: random back-to-back entries, ${coins.length} coins, 2020 .. Dec 2026, costs x${cm}\n\n| Z (ATR15) | T/Z | sizing | N | baskets | avg R | stop rate | stop 95% UB | break-even stop rate | avg win R | avg legs | coins + | R by year 2020..2026 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
for (const r of rows) md += `| ${r.z} | ${r.tr} | ${r.sizing} | ${r.N} | ${r.n} | ${f(r.avgR, 4)} | ${f(r.stopRate * 100, 3)}% | ${f(r.stopUB * 100, 3)}% | ${f(r.breakEven * 100, 3)}% | ${f(r.avgWin, 4)} | ${f(r.legs, 2)} | ${r.coinsPos}/${coins.length} | ${[2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => f(r.years[y] || 0, 1)).join(' / ')} |\n`;
md += `\nPositive avg R: ${rows.filter((r) => r.avgR > 0).length} of ${rows.length} shapes.\n`;
fs.writeFileSync(`out/ladder${cm !== 1 ? '-x' + cm : ''}.md`, md);
console.log(`positive shapes ${rows.filter((r) => r.avgR > 0).length}/${rows.length}`);
