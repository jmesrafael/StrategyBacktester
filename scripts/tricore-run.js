// tricore-run.js - the numbers source for the public pages: the three bots' own code (bot-tester) with the VPS settings, saved as JSON.
//   node scripts/tricore-run.js main   -> bot-tester/out/public/main.json   (as the VPS runs: 2.5% risk, no dollar cap)
//   node scripts/tricore-run.js low    -> 1% risk;  half -> 0.5% risk       (comparisons on the pages)
'use strict';
const fs = require('fs'), path = require('path');
const TESTER = path.join(__dirname, '..', 'bot-tester');
const E = require(path.join(TESTER, 'lib', 'engine.js')), D = require(path.join(TESTER, 'lib', 'data.js'));
const vps = JSON.parse(fs.readFileSync(path.join(TESTER, 'vps.json'), 'utf8'));
const RISK = { main: null, low: 0.01, half: 0.005 }, variant = process.argv[2];
if (!(variant in RISK)) throw new Error('usage: node scripts/tricore-run.js main|low|half');
if (RISK[variant]) for (const b of Object.values(vps.bots)) b.config.riskPct = RISK[variant];
const coins = [...new Set(Object.values(vps.bots).flatMap((b) => b.config.coins))];
const to = Math.min(...coins.map((c) => D.candles(c, 'binance').at(-1).time)) + 14400;

(async () => {
  const res = await E.run({ vps, from: '2020-01-01', to, capital: 1000, source: 'binance', rules: 'now', rebalance: true, fee: 0.0005, slip: 0.0002 });
  const names = Object.keys(res.bots), count = (n, re) => res.bots[n].events.filter((e) => re.test(e.msg)).length;
  const out = { variant, from: res.from, to: res.to, coins,
    halted: Object.fromEntries(names.map((n) => [n, count(n, /HALTED/)])),
    equity: res.equity.map((e) => [e.t, +names.reduce((s, n) => s + e[n], 0).toFixed(4), ...names.map((n) => +e[n].toFixed(4))]),
    bots: names,
    trades: names.flatMap((n) => res.bots[n].trades.map((t) => ({ bot: n, coin: t.coin, t: t.t, tExit: t.tExit, R: t.R, usd: t.usd }))),
    code: Object.fromEntries(names.map((n) => [n, { commit: res.bots[n].commit, hash: res.bots[n].codeHash }])) };
  const dir = path.join(TESTER, 'out', 'public'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, variant + '.json'), JSON.stringify(out));
  console.log(variant, 'to', new Date(res.to * 1000).toISOString(), 'end', out.equity.at(-1)[1], 'trades', out.trades.length, 'halted', JSON.stringify(out.halted));
})().catch((e) => { console.error(e.stack); process.exitCode = 1; });
