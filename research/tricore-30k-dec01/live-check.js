// Live Oct 24 - Nov 30 2026 against the backtest: same trades? same results? likely under the backtest's own odds?
//   node live-check.js      (bot-tester/data/live/live-trades.csv from the ledger's bot_events; out/nocap_2026 and nocap-flat_2020 from run.js)
'use strict';
const fs = require('fs'), path = require('path');
const V = require('../../bot-tester/lib/verify.js');
const OUT = path.join(__dirname, 'out'), IV = 14400;
const load = (n) => JSON.parse(fs.readFileSync(path.join(OUT, n + '.json'), 'utf8'));
const live = V.load(path.join(__dirname, '..', '..', 'bot-tester', 'data', 'live', 'live-trades.csv'));
const B26 = load('nocap_2026-01-01_2026-11-30'), ALL = load('nocap-flat_2020-01-01_2026-11-30');
const FROM = Date.UTC(2026, 9, 24) / 1000, TO = Date.UTC(2026, 11, 1) / 1000;
const entries = live.filter((x) => x.type === 'entry'), exitBy = new Map(live.filter((x) => x.type === 'exit').map((x) => [x.key, x]));
const L = entries.map((e) => ({ ...e, x: exitBy.get(e.key) || null }));
// backtest trades (today's rules, Binance candles) with signals in the live window
const bt = B26.trades.filter((t) => t.sigTime + IV >= FROM && t.sigTime + IV < TO).map((t) => ({ ...t, key: `${t.bot}|${t.coin}|${t.dir}|${t.sigTime}` }));
const btBy = new Map(bt.map((t) => [t.key, t]));
const liveKeys = new Set(L.map((e) => e.key));
const rows = L.map((e) => ({ e, b: btBy.get(e.key) || null }));
const btOnly = bt.filter((t) => !liveKeys.has(t.key));
// live start per bot (first live entry)
const firstLive = {}; for (const e of L) firstLive[e.bot] = Math.min(firstLive[e.bot] || Infinity, e.sigTime);
const btOnlyAfter = btOnly.filter((t) => t.sigTime >= firstLive[t.bot]);

// odds: draw n trades at random from the 2020-2026 backtest of the same bot; how often is the total R at or below the live total?
function odds(bot, n, total) {
  const pool = ALL.trades.filter((t) => t.bot === bot).map((t) => t.R), mean = pool.reduce((a, b) => a + b, 0) / pool.length, shift = 0;
  let s = 0x9e3779b9, below = 0, sims = 50000; const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  const tot = [];
  for (let i = 0; i < sims; i++) { let r = 0; for (let j = 0; j < n; j++) r += pool[Math.floor(rand() * pool.length)] - shift; tot.push(r); if (r <= total) below++; }
  tot.sort((a, b) => a - b);
  return { below: below / sims, p5: tot[Math.floor(sims * 0.05)], p50: tot[sims >> 1], p95: tot[Math.floor(sims * 0.95)], mean: n * (mean - shift) };
}
const closed = L.filter((e) => e.x);
const res = { rows: rows.map(({ e, b }) => ({ bot: e.bot, coin: e.coin, dir: e.dir, sig: e.sigTime, liveR: e.x ? e.x.r : null, liveWhy: e.x ? e.x.reason : 'open', liveExit: e.x ? e.x.exit : null, btR: b ? b.R : null, btWhy: b ? b.why : null, btExit: b ? b.exit : null, inBt: !!b })),
  btOnly: btOnly.map((t) => ({ bot: t.bot, coin: t.coin, dir: t.dir, sig: t.sigTime, R: t.R, why: t.why, afterLiveStart: t.sigTime >= firstLive[t.bot] })), firstLive, odds: {} };
for (const bot of ['bbcore', 'icore', 'tcore', 'all']) {
  const c = closed.filter((e) => bot === 'all' || e.bot === bot), n = c.length, R = c.reduce((a, e) => a + e.x.r, 0);
  if (bot !== 'all') res.odds[bot] = { n, R, back: odds(bot, n, R, 1) };
}
fs.writeFileSync(path.join(OUT, 'live-check.json'), JSON.stringify(res, null, 1));
const f = (v) => (v == null ? '-' : (v >= 0 ? '+' : '') + v.toFixed(2));
for (const r of res.rows) console.log(r.bot.padEnd(6), r.coin.padEnd(4), r.dir > 0 ? 'L' : 'S', new Date(r.sig * 1000).toISOString().slice(5, 16), 'live', f(r.liveR).padStart(6), (r.liveWhy || '').padEnd(6), '| bt', r.inBt ? f(r.btR).padStart(6) + ' ' + r.btWhy : 'NOT IN BACKTEST');
console.log('\nbacktest-only (after the bot went live):'); for (const t of res.btOnly.filter((x) => x.afterLiveStart)) console.log(t.bot, t.coin, t.dir, new Date(t.sig * 1000).toISOString().slice(5, 16), f(t.R), t.why);
console.log('backtest-only before live start:', res.btOnly.filter((x) => !x.afterLiveStart).length, JSON.stringify(firstLive));
console.log(JSON.stringify(res.odds, null, 1));
