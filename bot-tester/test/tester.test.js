// node --test bot-tester/test/tester.test.js
// Needs the bot repos beside StrategyBacktester, the local candle library and bot-tester/specs.json. No network.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const E = require('../lib/engine.js'), X = require('../lib/exchange.js'), D = require('../lib/data.js'), SB = require('../lib/sandbox.js');
const readVps = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vps.json'), 'utf8'));
const IV = 14400;

const exchange = (price = 100, fee = 0.001, slip = 0) => {
  const m = { price: () => m.px, px: price, spec: () => ({ contractSize: 0.1 }) };
  return { m, a: X.createAccount({ name: 't', cash: 1000, market: m, clock: () => 1000, fee, slip }) };
};
const enter = (a, over = {}) => a.api.createOrder({ symbol: 'SOL_USDT', vol: 100, side: 1, leverage: 10, externalOid: 'e1', stopLossPrice: 90, ...over });

test('exchange: entry takes the fee, the stop fills at the stop price, history carries the realised result', async () => {
  const { a } = exchange();
  await enter(a);
  assert.equal((await a.api.openPositions('SOL_USDT')).length, 1);
  assert.ok(Math.abs(a.cash - 999) < 1e-9);                                  // fee 100 x 0.1 x 100 x 0.1% = 1
  assert.equal(a.advance('SOL', { open: 99, high: 101, low: 95, close: 96 }).length, 0);
  assert.equal(a.advance('SOL', { open: 96, high: 97, low: 89, close: 92 }).length, 1);
  const [h] = await a.api.historyPositions('SOL_USDT', 0);
  assert.equal(h.state, 3);
  assert.ok(Math.abs(h.closeAvgPrice - 90) < 1e-9);
  assert.ok(Math.abs(h.realised - (-100 - 1 - 0.9)) < 1e-9);                 // -10 x 10 units, two fees
  assert.ok(Math.abs(a.cash - (1000 - 101.9)) < 1e-9);
  assert.equal((await a.api.openTpSl('SOL_USDT')).length, 0);
});

test('exchange: a gap through the stop fills at the open; funding is charged to a long when the rate is positive', async () => {
  const { a } = exchange(100, 0);
  await enter(a);
  a.advance('SOL', { open: 100, high: 101, low: 99, close: 100 }, [0.001]);
  assert.ok(Math.abs(a.funding - -1) < 1e-9);
  a.advance('SOL', { open: 80, high: 82, low: 79, close: 81 });
  assert.ok(Math.abs((await a.api.historyPositions('SOL_USDT', 0))[0].closeAvgPrice - 80) < 1e-9);
});

test('exchange: slippage works against the order, margin is checked, an order id cannot be reused', async () => {
  const { a } = exchange(100, 0, 0.001);
  await enter(a);
  assert.ok(Math.abs((await a.api.orderByExternalOid('SOL_USDT', 'e1')).dealAvgPrice - 100.1) < 1e-9);
  await assert.rejects(() => enter(a), /duplicate/);
  await assert.rejects(() => enter(a, { vol: 100000, externalOid: 'e2' }), /margin/);
});

test('sandbox: the bot files are copied byte for byte and no key or .env file comes along; T-CORE gets its live patch', () => {
  const vps = readVps();
  for (const [name, def] of Object.entries(vps.bots)) {
    const box = SB.build(name, def);
    try {
      const files = fs.readdirSync(box.dir);
      assert.deepEqual(files.filter((f) => !f.endsWith('.js') && f !== 'BUILD_INFO.json' && f !== 'bot-config.json'), []);
      assert.equal(fs.readFileSync(path.join(box.dir, def.core), 'utf8'), fs.readFileSync(path.join(box.source, def.core), 'utf8'));
      if (def.livePatch) assert.match(fs.readFileSync(path.join(box.dir, 'icore.js'), 'utf8'), /T-CORE LIVE: I-Core's live gate/);
    } finally { fs.rmSync(box.root, { recursive: true, force: true }); }
  }
});

test('T-CORE settings in vps.json are the ones its live patch writes', () => {
  const vps = readVps(), box = SB.build('tcore', vps.bots.tcore);
  try { const patched = JSON.parse(fs.readFileSync(path.join(box.dir, 'bot-config.json'), 'utf8'));
    for (const [k, v] of Object.entries(patched)) assert.deepEqual(vps.bots.tcore.config[k], v, k);
  } finally { fs.rmSync(box.root, { recursive: true, force: true }); }
});

test('the real bots, stepped through the tester, take the trades their own backtests take; no errors; the process is left as it was', async () => {
  const vps = readVps(), from = '2026-01-01', to = '2026-09-01', since = E.sec('2026-03-01'), end = E.sec(to);
  for (const b of Object.values(vps.bots)) b.config.haltAtR = -100;
  const realFetch = global.fetch, RealDate = global.Date;
  const res = await E.run({ vps, from, to, capital: 1e6, rebalance: false, source: 'binance' });
  assert.equal(global.fetch, realFetch);
  assert.equal(global.Date, RealDate);
  for (const [name, def] of Object.entries(vps.bots)) {
    const b = res.bots[name];
    assert.deepEqual(b.events.filter((e) => e.type === 'error').slice(0, 3), [], `${name}: bot errors`);
    const core = require(path.join(SB.repoDir(def), def.core));
    let total = 0, same = 0;
    for (const coin of def.config.coins) {
      const B = D.candles(coin, 'binance').filter((c) => c.time <= end);
      const ref = name === 'bbcore' ? core.backtest(B, { tweakFrom: 0 }, D.funding(coin)) : core.backtest(B);
      const want = [...ref.trades.map((t) => `${t.t - IV}|${t.dir}`), ...(ref.open ? [`${B[ref.open.i0].time - IV}|${ref.open.dir}`] : [])];
      const got = new Set([...b.trades, ...b.open].filter((t) => t.coin === coin).map((t) => `${t.sigTime}|${t.dir}`));
      for (const k of want) { const sig = +k.split('|')[0]; if (sig < since || sig >= end - IV) continue; total++; if (got.has(k)) same++; }
    }
    process.stdout.write(`# ${name}: ${same} of ${total} backtest entries taken by the live code\n`);
    assert.ok(total > 20 && same / total >= 0.95, `${name}: only ${same} of ${total}`);
  }
});
