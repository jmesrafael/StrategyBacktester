// rank.js [period] [costTag] [coins]: merge out/grid-<period>-<COIN>.json, rank configs by the frozen rule, write out/rank-<period>.md/json
// Frozen selection rule (PLAN.md + written before any grid result was seen):
//   eligible = n >= 300, every year of the period positive, >= 6 of 8 coins positive; rank by t-stat of R per basket;
//   pick = best eligible config whose one-step neighbours (z, tr, N, sizing) also average > 0 R per basket.
'use strict';
const fs = require('fs'), L = require('./lib.js'), { configs } = require('./grid.js');
const per = process.argv[2] || 'is', tag = process.argv[3] || '', coins = (process.argv[4] || L.SEL.join(',')).split(',');
const cf = configs(), files = coins.map((c) => JSON.parse(fs.readFileSync(`out/grid-${per}${tag}-${c}.json`)));
const yearsOf = per === 'is' ? [2020, 2021, 2022, 2023] : [2024, 2025, 2026];
const rows = cf.map((c, i) => {
  let n = 0, s = 0, s2 = 0, gp = 0, gl = 0, w = 0, legs = 0, stops = 0, worst = 0, cp = 0; const top = [], m = {}, coinR = {};
  files.forEach((F, ci) => { const x = F[i]; n += x.n; s += x.s; s2 += x.s2; gp += x.gp; gl += x.gl; w += x.w; legs += x.legs; stops += x.stops; worst = Math.min(worst, x.worst); top.push(...x.top); if (x.s > 0) cp++; coinR[coins[ci]] = x.s; for (const k in x.m) m[k] = (m[k] || 0) + x.m[k]; });
  const avg = n ? s / n : 0, sd = n ? Math.sqrt(Math.max(s2 / n - avg * avg, 0)) : 0;
  let eq = 0, pk = 0, dd = 0; const yr = {};
  for (const k of Object.keys(m).map(Number).sort((a, b) => a - b)) { eq += m[k]; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); const y = 2020 + Math.floor(k / 12); yr[y] = (yr[y] || 0) + m[k]; }
  top.sort((a, b) => b - a);
  return { i, ...c, n, avgR: avg, sumR: s, t: sd ? (avg / sd) * Math.sqrt(n) : 0, pf: gl ? gp / gl : 0, win: n ? w / n : 0, legs: n ? legs / n : 0, stops: n ? stops / n : 0, worst, ex3: s - top.slice(0, 3).reduce((a, b) => a + b, 0), dd, yr, coinsPos: cp, coinR };
});
const sig = (r) => `${r.entry}|${r.filter}|${r.vol}`;
const nb = (a, b) => sig(a) === sig(b) && a !== b && ['zMode', 'z', 'tr', 'N', 'sizing'].filter((k) => a[k] !== b[k]).length === 1;
const bySig = {}; for (const r of rows) (bySig[sig(r)] = bySig[sig(r)] || []).push(r);
for (const r of rows) { const ns = bySig[sig(r)].filter((x) => nb(r, x)); r.nbAvg = ns.length ? ns.reduce((a, x) => a + x.avgR, 0) / ns.length : 0; }
const yrsPos = (r) => yearsOf.filter((y) => (r.yr[y] || 0) > 0).length;
const elig = rows.filter((r) => r.n >= 300 && yrsPos(r) === yearsOf.length && r.coinsPos >= Math.ceil(coins.length * 0.75)).sort((a, b) => b.t - a.t);
const pick = elig.find((r) => r.nbAvg > 0) || null;
const f = (x, d = 3) => (x === undefined ? '' : (+x).toFixed(d));
const lab = (r) => `${r.entry} ${r.filter}${r.vol ? '+vol' : ''} Z=${r.zMode}${r.z} T=${r.tr}Z N=${r.N}${r.N > 1 ? ' x' + r.sizing : ''}`;
const line = (r) => `| ${lab(r)} | ${r.n} | ${f(r.avgR)} | ${f(r.t, 2)} | ${f(r.pf, 2)} | ${f(r.win * 100, 1)}% | ${f(r.legs, 2)} | ${f(r.stops * 100, 1)}% | ${f(r.dd, 1)} | ${f(r.ex3, 1)} | ${yearsOf.map((y) => f(r.yr[y] || 0, 1)).join(' / ')} | ${r.coinsPos}/${coins.length} | ${f(r.nbAvg)} |`;
const H = `| config | baskets | avg R | t | PF | win | legs | stop% | DD R | ex-best-3 R | R by year (${yearsOf.join('/')}) | coins + | neighbours avg R |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|`;
const marg = (key) => { const g = {}; for (const r of rows) { if (!r.n) continue; const k = String(r[key]); (g[k] = g[k] || []).push(r); } return Object.entries(g).map(([k, a]) => `| ${key}=${k} | ${a.length} | ${f(a.reduce((x, r) => x + r.avgR, 0) / a.length)} | ${f((a.filter((r) => r.avgR > 0).length / a.length) * 100, 1)}% | ${f(Math.max(...a.map((r) => r.avgR)))} |`).join('\n'); };
let md = `# Grid ${per}${tag} on ${coins.join(' ')} (${rows.length} configs = trials)\n\n`;
md += `Positive avg R: ${rows.filter((r) => r.n && r.avgR > 0).length} of ${rows.filter((r) => r.n).length} configs. Eligible under the frozen rule: ${elig.length}.\n\n`;
md += `## Marginal effect of each factor (mean of avg R per basket over all configs with that value)\n| factor | configs | mean avg R | share of configs > 0 | best avg R |\n|---|---|---|---|---|\n`;
for (const k of ['entry', 'filter', 'vol', 'zMode', 'z', 'tr', 'N', 'sizing']) md += marg(k) + '\n';
md += `\n## Pick (frozen rule)\n${pick ? H + '\n' + line(pick) : 'NONE: no config meets the rule.'}\n\n## Top 25 eligible by t\n${H}\n${elig.slice(0, 25).map(line).join('\n')}\n`;
md += `\n## Top 25 by t, any (no eligibility rule)\n${H}\n${rows.filter((r) => r.n >= 100).sort((a, b) => b.t - a.t).slice(0, 25).map(line).join('\n')}\n`;
md += `\n## Best N=1 (no martingale) per entry, by t\n${H}\n${L.ENTRIES.map((e) => rows.filter((r) => r.entry === e && r.N === 1 && r.n >= 100).sort((a, b) => b.t - a.t)[0]).filter(Boolean).map(line).join('\n')}\n`;
fs.writeFileSync(`out/rank-${per}${tag}.md`, md);
fs.writeFileSync(`out/rank-${per}${tag}.json`, JSON.stringify({ pick, top: elig.slice(0, 50), anyTop: rows.filter((r) => r.n >= 100).sort((a, b) => b.t - a.t).slice(0, 50) }));
console.log(md.split('\n').slice(0, 60).join('\n'));
