// longterm-risk25.js: TRI-CORE on the spliced long-term coins with the LIVE bot risk: every bot risks 2.5% of its OWN balance per trade, compounded.
// TRI = three sub-accounts per coin: BB-CORE 500, I-CORE 250, T-CORE 250 (of 1,000 pesos), each compounding on its own. Real fees/slippage/funding, trades open across the splice dropped.
// Live also tiers the risk by USD balance (2.5% < 500, 2% < 1000, 1.5% above) and caps it at 500 USD: not applied here (pesos, no cap), so big-balance results are higher than live would be.
// Usage: node longterm-risk25.js [riskPct=2.5]  ->  LONGTERM-RISK25.md
'use strict';
const fs = require('fs'), path = require('path');
const RISK = (+process.argv[2] || 2.5) / 100;
const H = path.join(__dirname, '../strat-hunt-nov6'), CD = path.join(__dirname, '../../candles'), C = require(path.join(CD, 'candles.js'));
const { run, COST } = require(path.join(H, 'engine.js')), { S, makeCtx, exitOf } = require(path.join(H, 'strategies.js'));
const BOTS = { 'BB-CORE': 'BBX', 'I-CORE': 'P7', 'T-CORE': 'P14' }, W = { 'BB-CORE': 0.5, 'I-CORE': 0.25, 'T-CORE': 0.25 };
const by = id => S.find(s => s.id === id), yr = t => new Date(t * 1e3).getUTCFullYear();
const mf = require(path.join(CD, 'binance-spliced/MANIFEST.json')).coins;
const f = (v, d = 0) => (v >= 0 ? '+' : '') + v.toFixed(d), n0 = v => Math.round(v).toLocaleString('en-US');
const YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const rows = [];
for (const c of C.longTerm()) {
  const B = C.loadLong(c, '4h').map(r => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] })), F = C.funding(c);
  const spl = Date.parse(mf[c]['4h'].splice.replace(' ', 'T') + ':00Z') / 1000;
  const x = makeCtx(B, '4h'), bbc = by('bb-core').build(x), built = { BBX: bbc, P7: by('i-core').build(x), P14: { ...bbc, stopL: null, stopS: null } };
  const acct = {}, evs = [];                                    // one balance per bot sub-account
  for (const [bot, p] of Object.entries(BOTS)) {
    acct[bot] = 1000 * W[bot];
    run(B, x.atr14, built[p], exitOf(p, x), F.length ? F : null, 14400, COST).trades
      .filter(t => !(t.t < spl && t.tExit > spl)).forEach(t => evs.push({ x: t.tExit, R: t.R, bot }));
  }
  evs.sort((a, b) => a.x - b.x);
  const tot = () => acct['BB-CORE'] + acct['I-CORE'] + acct['T-CORE'];
  let pk = 1000, dd = 0, R = 0; const ye = {}, ys = [];
  for (const e of evs) {
    const y = yr(e.x); if (!ys.includes(y)) ys.push(y);
    acct[e.bot] *= 1 + RISK * e.R; R += e.R * W[e.bot];
    ye[y] = tot(); pk = Math.max(pk, tot()); dd = Math.max(dd, 1 - tot() / pk);
  }
  ys.sort(); const pct = {}; let prev = 1000, pos = 0;
  for (const y of ys) { pct[y] = (ye[y] / prev - 1) * 100; if (ye[y] > prev) pos++; prev = ye[y]; }
  rows.push({ coin: c, first: new Date(B[0].time * 1e3).toISOString().slice(0, 7), n: evs.length, R, final: tot(), growth: (tot() / 1000 - 1) * 100, dd: dd * 100, pct, pos, yrs: ys.length });
}
fs.writeFileSync(path.join(__dirname, 'longterm-risk25.json'), JSON.stringify(rows));
rows.sort((a, b) => b.final - a.final);
const N = rows.length, T = rows.reduce((a, r) => ({ n: a.n + r.n, R: a.R + r.R, final: a.final + r.final, pos: a.pos + r.pos, yrs: a.yrs + r.yrs, dd: Math.max(a.dd, r.dd) }), { n: 0, R: 0, final: 0, pos: 0, yrs: 0, dd: 0 });
const o = [`# TRI-CORE on the long-term coins at the live risk (${(RISK * 100).toFixed(1)}% per trade per bot, compounded)\n`,
  `Each coin = 1,000 pesos split like the live TRI-CORE: BB-CORE 500, I-CORE 250, T-CORE 250, each sub-account risks ${(RISK * 100).toFixed(1)}% of its own balance per trade and compounds. 4h, real fees 0.05% x2, slippage 0.02%, real funding (none before the perp), spot before the perp listing. Trades open across the splice dropped. Flat ${(RISK * 100).toFixed(1)}% in pesos: the live USD tiers (2% above 500, 1.5% above 1000) and the 500 USD cap are NOT applied, so large balances are better here than they would be live. Data to 2026-11-30.\n`,
  '## Table 1: each coin, start until today\n', '| # | Coin | Starts | Years + | Trades | Total R | Max DD | Final pesos (from 1,000) | Growth |', '|---|---|---|---|---|---|---|---|---|'];
rows.forEach((r, i) => o.push(`| ${i + 1} | ${r.coin} | ${r.first} | ${r.pos}/${r.yrs} | ${r.n} | ${f(r.R, 0)} | ${r.dd.toFixed(0)}% | **${n0(r.final)}** | **${f(r.growth)}%** |`));
o.push(`| | **TOTAL (${N} coins)** | | **${T.pos}/${T.yrs}** | **${n0(T.n)}** | **${f(T.R, 0)}** | **worst ${T.dd.toFixed(0)}%** | **${n0(T.final)}** (from ${n0(N * 1000)}) | **${f((T.final / (N * 1000) - 1) * 100)}%** |`);
o.push(`\n(Total row: trades, R, pesos are sums over all coins, each started with its own 1,000; DD is the worst single coin; growth is the combined result. R is the mix-weighted R, same as before.)\n`);
o.push('## Table 2: % change of the capital per year\n', `| Coin | ${YEARS.join(' | ')} | Years + |`, `|---|${YEARS.map(() => '---').join('|')}|---|`);
rows.forEach(r => o.push(`| ${r.coin} | ${YEARS.map(y => y in r.pct ? f(r.pct[y]) + '%' : '').join(' | ')} | ${r.pos}/${r.yrs} |`));
const col = YEARS.map(y => { const v = rows.filter(r => y in r.pct); return v.length ? `**${f(v.reduce((a, r) => a + r.pct[y], 0) / v.length)}%** / ${v.filter(r => r.pct[y] > 0).length} of ${v.length}` : ''; });
o.push(`| **TOTAL (average % / coins positive)** | ${col.join(' | ')} | **${T.pos}/${T.yrs}** |`);
fs.writeFileSync(path.join(__dirname, 'LONGTERM-RISK25.md'), o.join('\n')); console.log(o.join('\n'));
