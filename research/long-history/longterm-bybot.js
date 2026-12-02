// longterm-bybot.js: each bot ALONE (BB-CORE BBX / I-CORE P7 / T-CORE P14, 1% risk, compounded, 1,000 pesos) on the spliced long-term coins, + MEXC futures listing + ZIL 2026 by month.
// Needs mexc-contracts.json (MEXC public contract list, saved Dec 2 2026) and uses the MEXC 24h ticker for volume. Output: LONGTERM-BYBOT.md. Usage: node longterm-bybot.js
'use strict';
const fs = require('fs'), path = require('path');
const H = path.join(__dirname, '../strat-hunt-nov6'), CD = path.join(__dirname, '../../candles'), C = require(path.join(CD, 'candles.js'));
const { run, COST } = require(path.join(H, 'engine.js')), { S, makeCtx, exitOf } = require(path.join(H, 'strategies.js'));
const BOTS = { 'BB-CORE': 'BBX', 'I-CORE': 'P7', 'T-CORE': 'P14' }, W = { 'BB-CORE': 0.5, 'I-CORE': 0.25, 'T-CORE': 0.25 };
const by = id => S.find(s => s.id === id), yr = t => new Date(t * 1e3).getUTCFullYear(), mo = t => new Date(t * 1e3).toISOString().slice(0, 7);
const mf = require(path.join(CD, 'binance-spliced/MANIFEST.json')).coins;
const mexcList = JSON.parse(fs.readFileSync(path.join(__dirname, 'mexc-contracts.json')));
const mexc = Object.fromEntries(mexcList.map(x => [x.s, x]));
const f = (v, d = 0) => (v >= 0 ? '+' : '') + v.toFixed(d), n0 = v => Math.round(v).toLocaleString('en-US');
function sim(tr) {
  let eq = 1000, pk = 1000, dd = 0, R = 0; const ye = {}, ys = [];
  for (const t of tr) { const y = yr(t.x); if (!ys.includes(y)) ys.push(y); eq *= 1 + 0.025 * t.R; R += t.R; ye[y] = eq; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); }
  let prev = 1000, pos = 0; ys.sort(); for (const y of ys) { if (ye[y] > prev) pos++; prev = ye[y]; }
  return { eq, R, dd: dd * 100, pos, yrs: ys.length, n: tr.length };
}
(async () => {
  const tk = (await (await fetch('https://contract.mexc.com/api/v1/contract/ticker')).json()).data || [];
  const vol = Object.fromEntries(tk.map(t => [t.symbol, t.amount24 / 1e6]));
  const rows = [], zilTr = [];
  for (const c of C.longTerm()) {
    const B = C.loadLong(c, '4h').map(r => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] })), F = C.funding(c);
    const spl = Date.parse(mf[c]['4h'].splice.replace(' ', 'T') + ':00Z') / 1000;
    const x = makeCtx(B, '4h'), bbc = by('bb-core').build(x), built = { BBX: bbc, P7: by('i-core').build(x), P14: { ...bbc, stopL: null, stopS: null } };
    const r = { coin: c, bots: {} };
    for (const [bot, p] of Object.entries(BOTS)) {
      const tr = run(B, x.atr14, built[p], exitOf(p, x), F.length ? F : null, 14400, COST).trades
        .filter(t => !(t.t < spl && t.tExit > spl)).map(t => ({ x: t.tExit, R: t.R })).sort((a, b) => a.x - b.x);
      r.bots[bot] = sim(tr); if (c === 'ZIL') zilTr.push(...tr.map(t => ({ ...t, bot })));
    }
    r.best = Object.entries(r.bots).sort((a, b) => b[1].eq - a[1].eq)[0][0];
    const m = mexc[c + '_USDT']; r.mexc = m ? (m.state === 0 ? 'yes' : 'state ' + m.state) : 'NO'; r.v = vol[c + '_USDT'];
    rows.push(r);
  }
  rows.sort((a, b) => b.bots[b.best].eq - a.bots[a.best].eq);
  const o = ['# Long-term coins: which bot is best on each coin, MEXC listing, ZIL 2026\n',
    'Each bot alone, 1,000 pesos, 2.5% risk per trade compounded (flat, in pesos), same data and costs as LONGTERM-TRI.md (4h, spot before the perp splice, real fees/slippage/funding). Cells are final pesos (years positive / years traded). MEXC = a USDT perpetual exists on MEXC futures (public contract list, Dec 2 2026); $M/day = MEXC 24h turnover.\n',
    '## Table 1: per coin, sorted by the best bot final pesos\n',
    '| # | Coin | MEXC | $M/day | BB-CORE | I-CORE | T-CORE | Best bot |', '|---|---|---|---|---|---|---|---|'];
  const cell = b => `${n0(b.eq)} (${b.pos}/${b.yrs})`;
  const wins = { 'BB-CORE': 0, 'I-CORE': 0, 'T-CORE': 0 }, tot = { 'BB-CORE': 0, 'I-CORE': 0, 'T-CORE': 0 }, tp = { 'BB-CORE': [0, 0], 'I-CORE': [0, 0], 'T-CORE': [0, 0] };
  rows.forEach((r, i) => {
    wins[r.best]++; for (const k in r.bots) { tot[k] += r.bots[k].eq; tp[k][0] += r.bots[k].pos; tp[k][1] += r.bots[k].yrs; }
    o.push(`| ${i + 1} | ${r.coin} | ${r.mexc} | ${r.v ? r.v.toFixed(1) : '-'} | ${cell(r.bots['BB-CORE'])} | ${cell(r.bots['I-CORE'])} | ${cell(r.bots['T-CORE'])} | **${r.best}** |`);
  });
  const nm = rows.length;
  o.push(`| | **TOTAL (${nm} coins)** | ${rows.filter(r => r.mexc === 'yes').length} on MEXC | ${rows.reduce((a, r) => a + (r.v || 0), 0).toFixed(0)} | **${n0(tot['BB-CORE'])}** (${tp['BB-CORE'][0]}/${tp['BB-CORE'][1]}) | **${n0(tot['I-CORE'])}** (${tp['I-CORE'][0]}/${tp['I-CORE'][1]}) | **${n0(tot['T-CORE'])}** (${tp['T-CORE'][0]}/${tp['T-CORE'][1]}) | **BB ${wins['BB-CORE']} / I ${wins['I-CORE']} / T ${wins['T-CORE']}** |`);
  o.push(`\n(Total row: pesos are sums over all coins, each started with 1,000 = ${n0(nm * 1000)}; each bot at its own full 1% risk, so these are standalone bots, not the 0.5/0.25/0.25 mix.)\n`);
  o.push('## Table 2: bot summary over all coins\n', '| Bot | Final pesos (sum) | Growth | Coins where best | Coin-years positive | Coins above 1,000 | Worst coin DD |', '|---|---|---|---|---|---|---|');
  for (const k of Object.keys(BOTS)) o.push(`| ${k} | ${n0(tot[k])} | ${f((tot[k] / (nm * 1000) - 1) * 100)}% | ${wins[k]} | ${tp[k][0]}/${tp[k][1]} | ${rows.filter(r => r.bots[k].eq > 1000).length}/${nm} | ${Math.max(...rows.map(r => r.bots[k].dd)).toFixed(0)}% |`);
  o.push(`| **TOTAL** | | | **${nm}** | | | |`);
  const z = rows.find(r => r.coin === 'ZIL'), m = mexc['ZIL_USDT'];
  o.push(`\n## ZIL\n\nMEXC futures: ZIL_USDT ${m ? 'is listed and trading (max leverage ' + m.lev + 'x, listed ' + new Date(m.created).toISOString().slice(0, 10) + '), 24h turnover about $' + (z.v || 0).toFixed(1) + 'M' : 'is NOT listed'}. Binance perp from ${mf.ZIL['4h'].splice.slice(0, 10)}.\n`);
  o.push('| Bot | Final pesos | Years + | Max DD |', '|---|---|---|---|');
  for (const k in BOTS) o.push(`| ${k} | ${n0(z.bots[k].eq)} | ${z.bots[k].pos}/${z.bots[k].yrs} | ${z.bots[k].dd.toFixed(0)}% |`);
  o.push('\n### ZIL 2026 by month (R per bot; TRI = 0.5 BB + 0.25 I + 0.25 T; % = TRI at 2.5% risk per bot, compounded within 2026)\n', '| Month | BB-CORE R | I-CORE R | T-CORE R | Trades (all bots) | TRI R | TRI % (cumulative) |', '|---|---|---|---|---|---|---|');
  const tt = { b: 0, i: 0, t: 0, n: 0, tri: 0 }; let eq = 1;
  for (let mth = 1; mth <= 11; mth++) {
    const key = '2026-' + String(mth).padStart(2, '0'), T = zilTr.filter(t => mo(t.x) === key).sort((a, b) => a.x - b.x);
    const R = k => T.filter(t => t.bot === k).reduce((a, t) => a + t.R, 0), tri = Object.keys(W).reduce((a, k) => a + R(k) * W[k], 0);
    for (const t of T) eq *= 1 + 0.025 * t.R * W[t.bot];
    tt.b += R('BB-CORE'); tt.i += R('I-CORE'); tt.t += R('T-CORE'); tt.n += T.length; tt.tri += tri;
    o.push(`| ${key} | ${f(R('BB-CORE'), 1)} | ${f(R('I-CORE'), 1)} | ${f(R('T-CORE'), 1)} | ${T.length} | ${f(tri, 1)} | ${f((eq - 1) * 100, 1)}% |`);
  }
  o.push(`| **TOTAL 2026** | **${f(tt.b, 1)}** | **${f(tt.i, 1)}** | **${f(tt.t, 1)}** | **${tt.n}** | **${f(tt.tri, 1)}** | **${f((eq - 1) * 100, 1)}%** |`);
  fs.writeFileSync(path.join(__dirname, 'LONGTERM-BYBOT.md'), o.join('\n')); console.log(o.join('\n'));
})();
