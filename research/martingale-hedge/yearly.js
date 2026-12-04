// yearly.js: this study's strategies on the bots' 8 coins, 1,000 PHP: fresh each year and compounded. 1% of equity at each basket's
// planned worst case (1R). One shared account; stake fixed at entry; no exchange minimum order sizes (optimistic for 1,000 PHP).
'use strict';
const fs = require('fs'), { execFileSync } = require('child_process');
const V = require('../../bot-tester/vps.json').bots, COINS = [...new Set(Object.values(V).flatMap((b) => b.config.coins))];
const S = {
  bo: ['h4', 'bo', 'none', true, { zMode: 'atr', z: 2, tr: 4, sizing: 1, N: 1 }, 0, '4h breakout 4R (no martingale)'],
  ex: ['h1', 'rsi', 'none', false, { zMode: 'atr', z: 2, tr: 4, sizing: 2, N: 5 }, 1, 'Martingale: 1h RSI oversold long, x2, 5 legs, 4R'],
  ea: ['m15', 'rsix', 'squeeze', true, { zMode: 'atr', z: 3, tr: 1, sizing: 'calc', N: 8 }, 0, 'Martingale: highest win rate (EA default), 15m, 8 legs'],
  is: ['m15', 'rsix', 'incloud4h', true, { zMode: 'atr', z: 3, tr: 2, sizing: 'calc', N: 8 }, 0, 'Martingale: best 2020-23 config, 15m, 8 legs'],
};
const END = Date.parse('2026-11-30') / 1000, Y = [2020, 2021, 2022, 2023, 2024, 2025, 2026], at = (y) => Date.parse(y + '-01-01') / 1000;
if (process.argv[2]) { // child: one strategy (TF is fixed per process)
  const k = process.argv[2], [tf, e, f, v, cfg, longOnly] = S[k]; process.env.TF = tf; const L = require('./lib.js'), out = [];
  for (const c of COINS) { const x = L.load(c); let sig = L.signal(x, e, f, v); if (longOnly) sig = sig.map((d) => (d > 0 ? d : 0)); for (const b of L.simCoin(x, sig, cfg, 0, END)) out.push([b.t0, b.t1, b.r]); }
  fs.writeFileSync(`out/yr-${k}.json`, JSON.stringify(out));
} else {
  let md = `# 1,000 PHP on the bots' 8 coins: this study's strategies\n\n`;
  for (const k of Object.keys(S)) {
    execFileSync(process.execPath, ['--max-old-space-size=4000', __filename, k]);
    const all = JSON.parse(fs.readFileSync(`out/yr-${k}.json`));
    const run = (a, b) => { const tr = all.filter((t) => t[0] >= a && t[0] < b), ev = []; tr.forEach((t, i) => ev.push([t[0], 0, i], [t[1], 1, i])); ev.sort((p, q) => p[0] - q[0] || p[1] - q[1]); let eq = 1000, pk = 1000, dd = 0; const st = [], marks = {}; for (const [t, type, i] of ev) { if (!type) st[i] = eq * 0.01; else { eq = Math.max(0, eq + st[i] * tr[i][2]); pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); marks[new Date(t * 1000).getUTCFullYear()] = eq; } } return { eq, dd, n: tr.length, win: tr.filter((t) => t[2] > 0).length / (tr.length || 1), marks }; };
    md += `## ${S[k][6]}\n| year | fresh 1,000 -> PHP | return | worst fall | trades | wins | compounded end of year PHP |\n|---|---|---|---|---|---|---|\n`;
    const c = run(0, Infinity); let last = 1000;
    for (const y of Y) { const r = run(at(y), at(y + 1)); last = c.marks[y] ?? last; md += `| ${y} | ${r.eq.toFixed(0)} | ${((r.eq / 1000 - 1) * 100).toFixed(1)}% | ${(r.dd * 100).toFixed(1)}% | ${r.n} | ${(r.win * 100).toFixed(1)}% | ${last.toFixed(0)} |\n`; }
    md += `| all, compounded | ${c.eq.toFixed(0)} | ${((c.eq / 1000 - 1) * 100).toFixed(1)}% | ${(c.dd * 100).toFixed(1)}% | ${c.n} | ${(c.win * 100).toFixed(1)}% | |\n\n`;
  }
  fs.writeFileSync('out/yearly.md', md); console.log(md);
}
