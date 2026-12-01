// analysis-check.mjs — js/analysis-core.js against the admin reports, on the bots' own data files (no download).
//   node scripts/analysis-check.mjs
// NOTE (Dec 2026): the engines and the page defaults are now the VPS rules (v3, BB-Core v4), so the counts no longer equal these old reports.
// Expected under the OLD rules (ledger/reports/icore-10k-report.html and bbcore-no-target-three-way.html, data to late Oct 2026):
//   I-Core 760 trades, +658R; fresh ₱10,000 2021 = 101 trades +₱109,790; compounding end ₱27,543,569.  BB-Core no target 1331 trades, +601R.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const app = join(dirname(fileURLToPath(import.meta.url)), '..');
globalThis.ICore = require(join(app, '..', 'i-core', 'icore-core.js'));
globalThis.BBCore = require(join(app, '..', 'bb-core', 'lucidio-core.js'));
const A = require(join(app, 'js', 'analysis-core.js'));
const load = (f) => JSON.parse(readFileSync(f)).map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));   // volume: rules v4
const ic = [], nt = [];
for (const c of A.STRATS.matrend.coins) {   // the five coins the bots have data files for
  ic.push(...A.coinTrades('icore', c, load(join(app, '..', 'i-core', 'data', c + '.json')), null, {}, 14400).trades);
  const ff = join(app, '..', 'bb-core', 'data', 'funding', c + '.json');
  nt.push(...A.coinTrades('bbnt', c, load(join(app, '..', 'bb-core', 'data', c + '.json')), existsSync(ff) ? JSON.parse(readFileSync(ff)) : null, {}, 14400).trades);
}
const m = { start: 10000, risk: 0.025, cap: 0 };
const fr = A.analyse(ic, { ...m, mode: 'fresh' }), co = A.analyse(ic, { ...m, mode: 'compound' });
const s = fr.stats, y21 = fr.years.find((y) => y.y === 2021);
console.log(`I-Core   ${s.n} trades, ${s.net.toFixed(1)}R, win ${(s.win * 100).toFixed(1)}%   (report 760, +658R, 32.0%)`);
console.log(`  fresh 2021: ${y21.n} trades, +₱${Math.round(y21.profit).toLocaleString()} (report 101, +₱109,790); compounding end ₱${Math.round(co.curve.pts.at(-1)[1]).toLocaleString()} (report ₱27,543,569)`);
console.log('  per year fresh:', fr.years.map((y) => `${y.y} ${y.n} ${y.R.toFixed(1)}R ₱${Math.round(y.profit)} dd${Math.round(y.dd * 100)}% low${Math.round(y.low)}`).join(' | '));
const n = A.stats(nt);
console.log(`BB-Core NT ${n.n} trades, ${n.net.toFixed(1)}R, win ${(n.win * 100).toFixed(1)}%   (report 1331, +601R, 36.5%)`);

// the "Expectancy, statistics and probability" page of icore-10k-report.html: t 3.4, 95% range +0.43R..+1.41R, without 10 best +0.231R,
// without 20 best +0.040R, Kelly 8.9% (5.1% without the 10 best), longest losing streak 16, at most 5 open at once
{
  const E = A.edge(fr.T, fr, co, { ...m, mode: 'compound' }), f = (v, d = 3) => v.toFixed(d);
  console.log(`edge: t ${f(E.t, 1)}, 95% ${f(E.boot.lo, 2)}..${f(E.boot.hi, 2)}R, w/o 10 best ${f(E.exp10)}R, w/o 20 best ${f(E.exp20)}R, Kelly ${f(E.kelly.opt * 100, 1)}% (w/o 10 best ${f(E.kellyNoTop.opt * 100, 1)}%), streak ${E.s.streak}, max open ${E.open.max}`);
  console.log(`  report: t 3.4, 0.43..1.41R, 0.231R, 0.040R, Kelly 8.9% (5.1%), streak 16, max open 5`);
  const mc = E.mc.find((x) => x.risk === 0.025);
  console.log(`  MC 2.5%: bad case ×${f(mc.all.p5, 1)}, median ×${f(mc.all.p50, 0)}, ends below start ${f(mc.all.below * 100, 1)}%, typical worst drop ${f(mc.all.ddMed * 100, 0)}%, P(−50%) ${f(mc.all.dd50 * 100, 0)}%`);
}
