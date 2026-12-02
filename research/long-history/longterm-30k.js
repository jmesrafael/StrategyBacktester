// longterm-30k.js: TRI-CORE on the spliced long-term coins, START 30,000 pesos per coin, win rate included.
// Two risk models: (A) flat 2.5% of each bot's balance per trade; (B) the LIVE risk steps from bot config: risk % set by the HIGHEST balance so far of that bot account
// (USD: < 500 -> 2.5%, 500-1000 -> 2%, 1000+ -> 1.5%; a step never goes back up), no USD cap (bot default since Oct 29).
// TRI = three sub-accounts: BB-CORE 50%, I-CORE 25%, T-CORE 25%. Pesos -> USD at PESO_PER_USD (only matters for the steps in B).
// Usage: node longterm-30k.js [start=30000] [pesoPerUsd=58]  ->  LONGTERM-30K.md
'use strict';
const fs = require('fs'), path = require('path');
const START = +process.argv[2] || 30000, PPU = +process.argv[3] || 58;
const H = path.join(__dirname, '../strat-hunt-nov6'), CD = path.join(__dirname, '../../candles'), C = require(path.join(CD, 'candles.js'));
const { run, COST } = require(path.join(H, 'engine.js')), { S, makeCtx, exitOf } = require(path.join(H, 'strategies.js'));
const BOTS = { 'BB-CORE': 'BBX', 'I-CORE': 'P7', 'T-CORE': 'P14' }, W = { 'BB-CORE': 0.5, 'I-CORE': 0.25, 'T-CORE': 0.25 };
const TIERS = [[0, 0.025], [500, 0.02], [1000, 0.015]];
const by = id => S.find(s => s.id === id), yr = t => new Date(t * 1e3).getUTCFullYear();
const mf = require(path.join(CD, 'binance-spliced/MANIFEST.json')).coins;
const f = (v, d = 0) => (v >= 0 ? '+' : '') + v.toFixed(d), n0 = v => Math.round(v).toLocaleString('en-US');
const riskAt = peakUsd => { let r = TIERS[0][1]; for (const [a, p] of TIERS) if (peakUsd >= a) r = p; return r; };
function sim(evs, tiers) {
  const bal = {}, peak = {}; for (const b in W) { bal[b] = START * W[b]; peak[b] = bal[b]; }
  let pk = START, dd = 0; const ye = {}, ys = [];
  const tot = () => bal['BB-CORE'] + bal['I-CORE'] + bal['T-CORE'];
  for (const e of evs) {
    const y = yr(e.x); if (!ys.includes(y)) ys.push(y);
    const r = tiers ? riskAt(peak[e.bot] / PPU) : 0.025;
    bal[e.bot] *= 1 + r * e.R; peak[e.bot] = Math.max(peak[e.bot], bal[e.bot]);
    ye[y] = tot(); pk = Math.max(pk, tot()); dd = Math.max(dd, 1 - tot() / pk);
  }
  ys.sort(); let prev = START, pos = 0; for (const y of ys) { if (ye[y] > prev) pos++; prev = ye[y]; }
  return { final: tot(), growth: (tot() / START - 1) * 100, dd: dd * 100, pos, yrs: ys.length };
}
const rows = [];
for (const c of C.longTerm()) {
  const B = C.loadLong(c, '4h').map(r => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] })), F = C.funding(c);
  const spl = Date.parse(mf[c]['4h'].splice.replace(' ', 'T') + ':00Z') / 1000;
  const x = makeCtx(B, '4h'), bbc = by('bb-core').build(x), built = { BBX: bbc, P7: by('i-core').build(x), P14: { ...bbc, stopL: null, stopS: null } };
  const evs = [];
  for (const [bot, p] of Object.entries(BOTS))
    run(B, x.atr14, built[p], exitOf(p, x), F.length ? F : null, 14400, COST).trades.filter(t => !(t.t < spl && t.tExit > spl)).forEach(t => evs.push({ x: t.tExit, R: t.R, bot }));
  evs.sort((a, b) => a.x - b.x);
  const wins = evs.filter(e => e.R > 0).length;
  rows.push({ coin: c, first: new Date(B[0].time * 1e3).toISOString().slice(0, 7), n: evs.length, win: wins / evs.length * 100, wins, A: sim(evs, false), B: sim(evs, true) });
}
fs.writeFileSync(path.join(__dirname, 'longterm-30k.json'), JSON.stringify(rows));
rows.sort((a, b) => b.B.final - a.B.final);
const N = rows.length, T = rows.reduce((a, r) => ({ n: a.n + r.n, w: a.w + r.wins, A: a.A + r.A.final, B: a.B + r.B.final, pa: a.pa + r.A.pos, pb: a.pb + r.B.pos, y: a.y + r.A.yrs, ddA: Math.max(a.ddA, r.A.dd), ddB: Math.max(a.ddB, r.B.dd) }), { n: 0, w: 0, A: 0, B: 0, pa: 0, pb: 0, y: 0, ddA: 0, ddB: 0 });
const o = [`# TRI-CORE on the long-term coins, start ${n0(START)} pesos per coin (win rate included)\n`,
  `Each coin = ${n0(START)} pesos split BB-CORE 50% / I-CORE 25% / T-CORE 25%, every bot compounding on its own balance. 4h, real fees 0.05% x2, slippage 0.02%, real funding (none before the perp), spot before the perp listing; trades open across the splice dropped; data to 2026-11-30.\n`,
  `- **Flat 2.5%**: every trade risks 2.5% of that bot's balance, always.`,
  `- **Live steps**: the bot's real rule, risk by the HIGHEST balance reached: 2.5% below $500, 2% from $500, 1.5% from $1,000 (a step never goes back up). Pesos converted at ${PPU} per USD (assumption, change with the 2nd argument). No USD cap.`,
  `- Win rate = share of closed trades (all three bots) that ended above zero after costs.\n`,
  '## Table 1: each coin from its start until today (sorted by live-steps result)\n',
  `| # | Coin | Starts | Trades | Win rate | Years + (live) | Flat 2.5%: final | Flat 2.5%: growth | Flat 2.5%: max DD | Live steps: final | Live steps: growth | Live steps: max DD |`, '|---|---|---|---|---|---|---|---|---|---|---|---|'];
rows.forEach((r, i) => o.push(`| ${i + 1} | ${r.coin} | ${r.first} | ${r.n} | ${r.win.toFixed(0)}% | ${r.B.pos}/${r.B.yrs} | ${n0(r.A.final)} | ${f(r.A.growth)}% | ${r.A.dd.toFixed(0)}% | **${n0(r.B.final)}** | **${f(r.B.growth)}%** | ${r.B.dd.toFixed(0)}% |`));
o.push(`| | **TOTAL (${N} coins)** | | **${n0(T.n)}** | **${(T.w / T.n * 100).toFixed(0)}%** | **${T.pb}/${T.y}** | **${n0(T.A)}** (from ${n0(N * START)}) | **${f((T.A / (N * START) - 1) * 100)}%** | **worst ${T.ddA.toFixed(0)}%** | **${n0(T.B)}** | **${f((T.B / (N * START) - 1) * 100)}%** | **worst ${T.ddB.toFixed(0)}%** |`);
o.push(`\n(Total row: trades and pesos are sums over all coins, each started with its own ${n0(START)}; win rate is over all trades; DD is the worst single coin.)`);
fs.writeFileSync(path.join(__dirname, 'LONGTERM-30K.md'), o.join('\n')); console.log(o.join('\n'));
