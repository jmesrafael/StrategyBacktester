// One TRI-CORE run for the 30,000 PHP scenario: the real bot code (bot-tester engine) with size-dependent slippage.
//   node run.js <capped|nocap> <from> <to> [flat]
// 'flat' = the tester's fixed 0.02% slippage; otherwise slippage = max(0.02%, 1 x daily volatility x sqrt(order $ / daily $ volume)),
// volume and volatility from the 30 days before the fill (Binance USDT-M). The tool files are not changed on disk.
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const TESTER = path.join(__dirname, '..', '..', 'bot-tester');
const PHP = 58, START_PHP = 30000;
const [variant, from, to, mode] = process.argv.slice(2);
if (!['capped', 'nocap'].includes(variant) || !from || !to) throw new Error('usage: node run.js <capped|nocap> <from> <to> [flat]');
const flat = mode === 'flat';

const LIB = require('../../candles/candles.js');
const days = {};   // coin -> { first day, [{usd, ret}] }
function stats(coin) {
  if (days[coin]) return days[coin];
  const m = new Map();
  for (const [t, , , , c, v] of LIB.load(coin, '4h')) { const d = Math.floor(t / 86400), x = m.get(d) || { usd: 0, c: 0 }; x.usd += v * c; x.c = c; m.set(d, x); }
  return (days[coin] = m);
}
const memo = new Map();
function market(coin, day) {
  const k = coin + day;
  if (memo.has(k)) return memo.get(k);
  const m = stats(coin), usd = [], ret = [];
  for (let d = day - 30; d < day; d++) { const x = m.get(d), y = m.get(d - 1); if (!x) continue; usd.push(x.usd); if (y) ret.push(Math.log(x.c / y.c)); }
  let r = null;
  if (usd.length && ret.length > 2) { const mu = ret.reduce((a, b) => a + b, 0) / ret.length; r = { adv: usd.reduce((a, b) => a + b, 0) / usd.length, vol: Math.sqrt(ret.reduce((a, b) => a + (b - mu) ** 2, 0) / (ret.length - 1)) }; }
  memo.set(k, r); return r;
}
const S = { fills: 0, notional: 0, cost: 0, maxNotional: 0, maxNotionalCoin: '', maxSlip: 0, maxShare: 0 };
globalThis.SLIP = (coin, notional, ms) => {
  if (flat) return 0.0002;
  const s = market(coin, Math.floor(ms / 86400000));
  return s && s.adv > 0 ? Math.max(0.0002, s.vol * Math.sqrt(notional / s.adv)) : 0.0002;
};
globalThis.FILL = (coin, notional, slip, ms) => {
  S.fills++; S.notional += notional; S.cost += notional * slip;
  if (notional > S.maxNotional) { S.maxNotional = notional; S.maxNotionalCoin = coin; }
  if (slip > S.maxSlip) S.maxSlip = slip;
  const s = market(coin, Math.floor(ms / 86400000)); if (s && s.adv > 0) S.maxShare = Math.max(S.maxShare, notional / s.adv);
};

// load the tester's exchange with the two slippage hooks
const exFile = require.resolve(path.join(TESTER, 'lib', 'exchange.js'));
let src = fs.readFileSync(exFile, 'utf8');
const swap = (a, b) => { if (!src.includes(a)) throw new Error('exchange.js changed, hook not found: ' + a); src = src.replace(a, () => b); };
swap('const long = p.positionType === 1, mine = A.stops.filter((s) => s.positionId === p.positionId);',
  'const long = p.positionType === 1, mine = A.stops.filter((s) => s.positionId === p.positionId);\n      const slip = globalThis.SLIP(coin, p.holdVol * size(coin) * c.open, clock());');
swap('if (px != null) { close(p, p.holdVol, px);', 'if (px != null) { globalThis.FILL(coin, p.holdVol * size(coin) * px, slip, clock()); close(p, p.holdVol, px);');
swap('const coin = coinOf(o.symbol), buy = o.side === 1 || o.side === 2, px = market.price(coin) * (1 + (buy ? slip : -slip));',
  'const coin = coinOf(o.symbol), buy = o.side === 1 || o.side === 2, ref = market.price(coin), slip = globalThis.SLIP(coin, ref * +o.vol * size(coin), clock()), px = ref * (1 + (buy ? slip : -slip));');
swap('A.orders.set(o.externalOid, {', 'globalThis.FILL(coin, px * +o.vol * size(coin), slip, clock());\n      A.orders.set(o.externalOid, {');
const mod = new Module(exFile, module); mod.filename = exFile; mod.paths = Module._nodeModulePaths(path.dirname(exFile)); mod._compile(src, exFile); mod.loaded = true; require.cache[exFile] = mod;

const E = require(path.join(TESTER, 'lib', 'engine.js')), REP = require(path.join(TESTER, 'lib', 'report.js'));
const vps = JSON.parse(fs.readFileSync(path.join(TESTER, 'vps.json'), 'utf8'));
for (const b of Object.values(vps.bots)) b.config.maxRiskUsd = variant === 'capped' ? 500 : 0;

(async () => {
  const res = await E.run({ vps, from, to, capital: START_PHP / PHP, source: 'binance', rules: 'now', rebalance: true, fee: 0.0005, slip: 0.0002 });
  const s = REP.summarize(res);
  const out = { variant, from: res.from, to: res.to, flat, php: PHP, startPhp: START_PHP, rows: s.rows, totals: s.totals, months: s.months, slip: S,
    equity: res.equity.map((e) => [e.t, s.names.reduce((a, n) => a + e[n], 0)]), endUsd: s.totals.end,
    trades: Object.values(res.bots).flatMap((b) => b.trades), errorKinds: Object.values(res.bots).flatMap((b) => b.events.filter((e) => e.type === 'error')).reduce((m, e) => { const k = (e.coin || '') + ' ' + String(e.msg).replace(/[0-9][0-9.:TZ-]*/g, '#').slice(0, 110); m[k] = (m[k] || 0) + 1; return m; }, {}), code: Object.fromEntries(s.names.map((n) => [n, { commit: res.bots[n].commit, hash: res.bots[n].codeHash }])) };
  const name = `${variant}${flat ? '-flat' : ''}_${new Date(res.from * 1000).toISOString().slice(0, 10)}_${new Date(res.to * 1000).toISOString().slice(0, 10)}`;
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', name + '.json'), JSON.stringify(out));
  console.log(name, 'end PHP', Math.round(s.totals.end * PHP), 'trades', s.totals.n, 'worst drop', (s.totals.dd * 100).toFixed(1) + '%', 'errors', s.totals.errors, 'skips', JSON.stringify(s.rows.map((r) => r.skips)), 'maxNotional', Math.round(S.maxNotional));
})().catch((e) => { console.error(variant, from, e.stack); process.exitCode = 1; });
