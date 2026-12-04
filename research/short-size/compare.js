// Reads out/<variant>_<period>_<cost>x/ and prints the comparison and the frozen pass rule (see run.js). node research/short-size/compare.js
'use strict';
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'out');
const NAMES = { base: 'Current TRI-CORE', S75: 'Shorts x0.75', S50: 'Shorts x0.5', S25: 'Shorts x0.25', S0: 'No shorts', TS50: 'T-CORE shorts x0.5', L50: 'Longs x0.5 (check)', A75: 'All trades x0.75 (control)', A50: 'All trades x0.5 (control)' };
const csv = (f) => { const [h, ...r] = fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => l.split(',')); return r.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };

function stats(id) {
  const d = path.join(OUT, id);
  if (!fs.existsSync(path.join(d, 'equity.csv'))) return null;
  const E = csv(path.join(d, 'equity.csv')).map((r) => [Date.parse(r.time.replace(' ', 'T') + 'Z'), +r.total]);
  const T = csv(path.join(d, 'trades.csv')), md = fs.readFileSync(path.join(d, 'report.md'), 'utf8');
  let pk = 0, pkT = E[0][0], dd = 0, under = 0, prev = E[0][1], yStart = prev;
  const years = {};
  E.forEach(([t, v], i) => {
    if (v >= pk) { pk = v; pkT = t; }
    dd = Math.max(dd, 1 - v / pk); under = Math.max(under, t - pkT);
    if (!i) return;
    const y = new Date(t - 1).getUTCFullYear(), nextY = i + 1 < E.length ? new Date(E[i + 1][0] - 1).getUTCFullYear() : null;
    if (y !== nextY) { years[y] = v / yStart - 1; yStart = v; }
  });
  const row = (label) => +((md.match(new RegExp(`\\| ${label} \\|.*\\| (\\d+) \\|`)) || [])[1] || 0);
  const usd = T.map((t) => +t.usd).sort((a, b) => b - a);
  const start = E[0][1], end = E.at(-1)[1], cagr = (end / start) ** (365.25 * 864e5 / (E.at(-1)[0] - E[0][0])) - 1;
  return { end, cagr, dd, ratio: cagr / dd, under: Math.round(under / 864e5), trades: T.length, closed: usd.reduce((a, b) => a + b, 0), noTop3: usd.slice(3).reduce((a, b) => a + b, 0), small: row('one contract risks too much'), halted: row('halted \\(drawdown limit\\)'), years };
}

const pc = (v, d = 1) => (v * 100).toFixed(d) + '%';
const money = (v) => (v < 0 ? '-$' : '$') + Math.round(Math.abs(v)).toLocaleString('en-US');
// growth of "all trades scaled down" at the same worst drop; null when the drop is outside the controls' range
function control(S, dd) {
  const p = [S.base, S.A75, S.A50].filter(Boolean).map((s) => [s.dd, s.cagr]).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < p.length; i++) if (dd >= p[i - 1][0] && dd <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (dd - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1);
  return null;
}

const all = {};
for (const p of ['A', 'B']) for (const c of [1, 2]) {
  const S = {}; for (const v of Object.keys(NAMES)) { const s = stats(`${v}_${p}_${c}x`); if (s) S[v] = s; }
  all[p + c] = S;
  if (!Object.keys(S).length) continue;
  console.log(`\n## ${p === 'A' ? '2020-2022' : '2023 to Nov 2026'}, costs ${c}x ($1,000 start)\n`);
  console.log('| Scenario | End | Growth/yr | Worst drop | Growth/drop | vs same-drop control | Longest under peak (days) | Trades | Too-small skips | Halted | Closed P&L without best 3 | ' + Object.keys(Object.values(S)[0].years).join(' | ') + ' |');
  console.log('|' + '---|'.repeat(11 + Object.keys(Object.values(S)[0].years).length));
  for (const [v, s] of Object.entries(S)) {
    const k = control(S, s.dd), ex = /^(S|TS|L)/.test(v) && k != null ? ((s.cagr - k) * 100).toFixed(1) + ' pts' : '-';
    console.log(`| ${NAMES[v]} | ${money(s.end)} | ${pc(s.cagr)} | -${pc(s.dd)} | ${s.ratio.toFixed(2)} | ${ex} | ${s.under} | ${s.trades} | ${s.small} | ${s.halted} | ${money(s.noTop3)} | ${Object.values(s.years).map((y) => pc(y, 0)).join(' | ')} |`);
  }
}
console.log('\n## Pass rule\n');
for (const v of ['S75', 'S50', 'S25', 'S0', 'TS50']) {
  const r = Object.entries(all).map(([key, S]) => {
    if (!S[v] || !S.base || !S.A75 || !S.A50) return `${key} pending`;
    const k = control(S, S[v].dd), a = S[v].ratio > S.base.ratio, b = k == null ? null : S[v].cagr > k;
    return `${key} ratio ${a ? 'yes' : 'NO'}, control ${b == null ? 'out of range' : b ? 'yes' : 'NO'}`;
  });
  const verdict = r.some((x) => /NO/.test(x)) ? 'FAILS' : r.some((x) => /pending|out of range/.test(x)) ? 'not decided' : 'PASSES';
  console.log(`${NAMES[v]}: ${verdict} (${r.join('; ')})`);
}
