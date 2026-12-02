// longterm-run.js: the live TRI-CORE rules (BB-CORE BBX / I-CORE P7 / T-CORE P14, mix 0.5/0.25/0.25) on the spliced long-term set (spot before the perp listing + perp after), 4h.
// Money: start 1,000 pesos per coin, each bot risks 1% of CURRENT equity x its weight per trade, compounded in exit order. Real fees 0.05% x2, slippage 0.02%, real funding where it exists (none before the perp).
// Trades that are open across the splice point are dropped (the spot->perp price jump is not a real move). Usage: node longterm-run.js  ->  LONGTERM-TRI.md, longterm-tri.json
'use strict';
const fs = require('fs'), path = require('path');
const H = path.join(__dirname, '../strat-hunt-nov6'), CD = path.join(__dirname, '../../candles');
const C = require(path.join(CD, 'candles.js'));
const { run, COST } = require(path.join(H, 'engine.js')), { S, makeCtx, exitOf } = require(path.join(H, 'strategies.js'));
const BOTS = { 'BB-CORE': 'BBX', 'I-CORE': 'P7', 'T-CORE': 'P14' }, WT = { 'BB-CORE': .5, 'I-CORE': .25, 'T-CORE': .25 };
const by = id => S.find(s => s.id === id), yr = t => new Date(t * 1e3).getUTCFullYear();
const mf = require(path.join(CD, 'binance-spliced/MANIFEST.json')).coins, cfg = require(path.join(CD, 'coins.json')).longterm;
const BOTCOINS = ['ADA', 'ZEC'];
const names = C.longTerm();
const rows = [];
for (const c of names) {
  const raw = C.loadLong(c, '4h'), F = C.funding(c);
  const B = raw.map(r => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const spl = Date.parse(mf[c]['4h'].splice.replace(' ', 'T') + ':00Z') / 1000;
  const x = makeCtx(B, '4h'), bbc = by('bb-core').build(x), built = { BBX: bbc, P7: by('i-core').build(x), P14: { ...bbc, stopL: null, stopS: null } };
  const all = [];
  for (const [bot, p] of Object.entries(BOTS)) {
    run(B, x.atr14, built[p], exitOf(p, x), F.length ? F : null, 14400, COST).trades
      .filter(t => !(t.t < spl && t.tExit > spl)).forEach(t => all.push({ x: t.tExit, R: t.R, w: WT[bot] }));
  }
  all.sort((a, b) => a.x - b.x);
  let eq = 1000, pk = 1000, dd = 0, R = 0; const ye = {}, yR = {}, ys = {};
  for (const t of all) {
    const y = yr(t.x); if (!(y in ys)) ys[y] = eq;               // equity at the start of the year (first trade)
    eq *= 1 + 0.01 * t.R * t.w; R += t.R * t.w; yR[y] = (yR[y] || 0) + t.R * t.w;
    ye[y] = eq; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk);
  }
  const years = Object.keys(ys).map(Number).sort(), pct = {};
  years.forEach((y, i) => { const s = i ? ye[years[i - 1]] : 1000; pct[y] = (ye[y] / s - 1) * 100; });
  const first = new Date(B[0].time * 1e3).toISOString().slice(0, 7), pos = years.filter(y => pct[y] > 0).length;
  const upto = mf[c]['4h'].last.slice(0, 10);
  rows.push({ coin: c, tier: mf[c].longterm, first, n: all.length, R, dd: dd * 100, final: eq, growth: (eq / 1000 - 1) * 100, years, pct, pos, yrs: years.length, last: upto });
}
fs.writeFileSync(path.join(__dirname, 'longterm-tri.json'), JSON.stringify(rows));
// ---- markdown
const f = (v, d = 0) => (v >= 0 ? '+' : '') + v.toFixed(d), n0 = v => Math.round(v).toLocaleString('en-US');
const YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
rows.sort((a, b) => (b.pos === b.yrs) - (a.pos === a.yrs) || b.pos / b.yrs - a.pos / a.yrs || b.growth - a.growth);
const tot = rows.reduce((a, r) => ({ n: a.n + r.n, R: a.R + r.R, final: a.final + r.final, pos: a.pos + r.pos, yrs: a.yrs + r.yrs, dd: Math.max(a.dd, r.dd) }), { n: 0, R: 0, final: 0, pos: 0, yrs: 0, dd: 0 });
const out = [`# Long-term run: TRI-CORE rules on the spliced history (spot before perp listing + perp after)\n`,
 `Rules: BB-CORE + I-CORE + T-CORE, mix 0.5/0.25/0.25, 4h, real fees 0.05% x2 + slippage 0.02%, real funding (none before the perp existed). Each bot risks 1% of current equity x its weight per trade, compounded. **Start = 1,000 pesos per coin**, each coin run alone. Data to ${rows[0].last}. Years = calendar years with trades (first year partial, 2026 to date). R = the bots' weighted R. Trades open across the splice are dropped.\n`,
 `## Table 1: each coin from its start until today\n`,
 `| # | Coin | Starts | Years +/total | All years + | Trades | Total R | Max DD % | Final pesos (from 1,000) | Growth % |`, `|---|---|---|---|---|---|---|---|---|---|`];
rows.forEach((r, i) => out.push(`| ${i + 1} | ${r.coin}${BOTCOINS.includes(r.coin) ? '*' : ''} | ${r.first} | ${r.pos}/${r.yrs} | ${r.pos === r.yrs ? 'YES' : '-'} | ${r.n} | ${f(r.R, 1)} | ${r.dd.toFixed(0)}% | ${n0(r.final)} | ${f(r.growth)}% |`));
out.push(`| | **TOTAL** | | **${tot.pos}/${tot.yrs}** | **${rows.filter(r => r.pos === r.yrs).length} coins** | **${n0(tot.n)}** | **${f(tot.R, 1)}** | **worst ${tot.dd.toFixed(0)}%** | **${n0(tot.final)}** (from ${n0(rows.length * 1000)}) | **${f((tot.final / (rows.length * 1000) - 1) * 100)}%** |`);
out.push(`\n(* = a live bot trades it. Total row: trades, R, final pesos are sums over all ${rows.length} coins, each started with its own 1,000; DD is the worst single coin; growth is the combined result.)\n`);
out.push(`## Table 2: % change of the capital per calendar year (blank = not trading yet)\n`);
out.push(`| Coin | ${YEARS.join(' | ')} | Years + |`, `|---|${YEARS.map(() => '---').join('|')}|---|`);
rows.forEach(r => out.push(`| ${r.coin} | ${YEARS.map(y => y in r.pct ? f(r.pct[y]) + '%' : '').join(' | ')} | ${r.pos}/${r.yrs} |`));
const col = YEARS.map(y => { const v = rows.filter(r => y in r.pct); return v.length ? { avg: v.reduce((a, r) => a + r.pct[y], 0) / v.length, p: v.filter(r => r.pct[y] > 0).length, n: v.length } : null; });
out.push(`| **TOTAL (average % / coins positive)** | ${col.map(c => c ? `**${f(c.avg)}%** / ${c.p} of ${c.n}` : '').join(' | ')} | **${tot.pos}/${tot.yrs}** |`);
fs.writeFileSync(path.join(__dirname, 'LONGTERM-TRI.md'), out.join('\n'));
console.log(out.join('\n'));
