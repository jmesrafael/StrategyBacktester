'use strict';
const fs = require('fs');
const all = ['m15', 'h1', 'h4'].flatMap((t) => JSON.parse(fs.readFileSync(`out/sol4r-${t}.json`)));
const p = (x) => (x * 100).toFixed(1) + '%', f = (x) => x.toFixed(3), tfn = { m15: '15m', h1: '1h', h4: '4h' };
const lab = (r) => `${tfn[r.tf]} ${r.entry} ${r.filter}${r.vol ? '+vol' : ''} Z=${r.zMode}${r.z} N=${r.N}${r.N > 1 ? ' x' + r.sizing : ''}`;
const H = '| config | IS trades | IS TP hit | IS avg R | OOS trades | OOS TP hit | OOS avg R | OOS total R | OOS max DD R |\n|---|---|---|---|---|---|---|---|---|\n';
const row = (r) => `| ${lab(r)} | ${r.is.n} | ${p(r.is.hit)} | ${f(r.is.avgR)} | ${r.oos.n} | ${p(r.oos.hit)} | ${f(r.oos.avgR)} | ${r.oos.sumR.toFixed(1)} | ${r.oos.dd.toFixed(1)} |`;
const ok = all.filter((r) => r.is.n >= 50 && r.oos.n >= 20), one = ok.filter((r) => r.N === 1);
const top = (a, k) => a.slice().sort((x, y) => y.is[k] - x.is[k]).slice(0, 10).map(row).join('\n');
let md = `# SOL only, take profit = 4 x zone\n\n${all.length} configs; ${ok.length} have enough trades (IS >= 50, OOS >= 20).\n`;
md += `Positive in both IS and OOS: ${ok.filter((r) => r.is.avgR > 0 && r.oos.avgR > 0).length} (of which N=1: ${one.filter((r) => r.is.avgR > 0 && r.oos.avgR > 0).length} of ${one.length}).\n\n## Averages per timeframe and legs (all configs)\n| TF | N | IS TP hit | IS avg R | OOS TP hit | OOS avg R |\n|---|---|---|---|---|---|\n`;
for (const t of ['m15', 'h1', 'h4']) for (const N of [1, 2, 3, 4, 6, 8]) { const a = ok.filter((r) => r.tf === t && r.N === N), m = (k, q) => a.reduce((s, r) => s + r[k][q], 0) / a.length; if (a.length) md += `| ${tfn[t]} | ${N} | ${p(m('is', 'hit'))} | ${f(m('is', 'avgR'))} | ${p(m('oos', 'hit'))} | ${f(m('oos', 'avgR'))} |\n`; }
md += `\n## True 4R (no martingale): highest IS hit rate\n${H}${top(one, 'hit')}\n\n## True 4R (no martingale): best IS avg R\n${H}${top(one, 'avgR')}\n\n## With ladder: highest IS hit rate\n${H}${top(ok.filter((r) => r.N > 1), 'hit')}\n\n## With ladder: best IS avg R\n${H}${top(ok.filter((r) => r.N > 1), 'avgR')}\n`;
fs.writeFileSync('out/sol4r.md', md); console.log(md);
