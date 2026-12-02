// node --test bot-tester/test/webapp.test.js
// The web app (analysis page and chart setups) must run the same engines with the same rules as the bots on the VPS.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const D = require('../lib/data.js');
const APP = path.join(__dirname, '..', '..'), BOTS = path.join(APP, '..');
const vps = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vps.json'), 'utf8'));
const SOURCES = { 'bbcore-core.js': path.join(BOTS, 'Bots', 'BB-Core', 'lucidio-core.js'), 'icore-core.js': path.join(BOTS, 'Bots', 'I-Core', 'icore-core.js'), 'tcore-core.js': path.join(BOTS, 'Bots', 'T-Core', 'icore-core.js') };

// the app's scripts as a browser loads them
function browser(files) {
  const box = { console, setTimeout, clearTimeout }; box.window = box; box.globalThis = box; vm.createContext(box);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(APP, 'js', f), 'utf8'), box, { filename: f });
  return box;
}
const plain = (v) => JSON.parse(JSON.stringify(v));
const box = browser(['bbcore-core.js', 'icore-core.js', 'tcore-core.js', 'analysis-core.js', 'bbx.js']);
const A = box.AnalysisCore;
const pick = (t) => [t.dir, +t.R.toFixed(9), t.why];

test('the engine copies in js/ are the bots\' current files', () => {
  for (const [copy, src] of Object.entries(SOURCES)) {
    let text = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
    if (copy === 'tcore-core.js') text = text.replace('globalThis.ICore = API', 'globalThis.TCore = API');
    assert.ok(fs.readFileSync(path.join(APP, 'js', copy), 'utf8').replace(/\r\n/g, '\n').includes(text), `${copy} is out of date: run its sync script in scripts/`);
  }
});

test('the analysis page trades each live bot\'s coins', () => {
  assert.deepEqual([...A.STRATS.bbnt.coins].sort(), [...vps.bots.bbcore.config.coins].sort());
  assert.deepEqual([...A.STRATS.icore.coins].sort(), [...vps.bots.icore.config.coins].sort());
  assert.deepEqual([...A.STRATS.tcore.coins].sort(), [...vps.bots.tcore.config.coins].sort());
});

test('the analysis page, with default settings, gives the bots\' own trades (BB-CORE with rules v4)', () => {
  const B = D.candles('SOL', 'binance'), F = D.funding('SOL');
  const cases = [['bbnt', SOURCES['bbcore-core.js'], (c) => c.backtest(B, { tweakFrom: 0, sizeMult: vps.bots.bbcore.config.tweakSizeMult }, F)], ['icore', SOURCES['icore-core.js'], (c) => c.backtest(B)], ['tcore', SOURCES['tcore-core.js'], (c) => c.backtest(B)]];
  for (const [strat, src, ref] of cases) {
    const want = ref(require(src)).trades, got = plain(A.coinTrades(strat, 'SOL', B, F, {}, 14400).trades);
    assert.ok(want.length > 100, strat);
    assert.deepEqual(got.map(pick), want.map(pick), strat);
    assert.deepEqual(got.map((t) => t.size ?? 1), want.map((t) => t.size ?? 1), `${strat} size`);
  }
});

test('a rules v4 trade is booked at its own size', () => {
  const T = [{ coin: 'SOL', t: 0, tExit: 10, tc: 10, R: 2, size: 0.5 }];
  assert.equal(A.analyse(T, { start: 1000, risk: 0.02, cap: 0, mode: 'compound' }).rows[0].pnl, 20);
});

test('the BB-Core chart setups are the bot\'s trades', () => {
  const B = D.candles('SOL', 'binance').slice(-3000), bot = require(SOURCES['bbcore-core.js']);
  const p = vm.runInContext('BBNIndicator.getDefaults()', box);
  const X = vm.runInContext('BBNIndicator', box);
  // "Live dates" off: today's rules over the whole history
  const got = X.scan(B, { ...p, live: false }), want = bot.backtest(B, { tweakFrom: 0, sizeMult: 1.05 });
  assert.ok(want.trades.length > 50);
  assert.deepEqual(plain(got.trades.map(pick)), want.trades.map(pick));
  assert.equal(!!got.open, !!want.open);
  // default = live dates: old rules before Nov 14, rules v4 from the VPS's Nov 26
  assert.equal(p.live, true);
  const live = X.scan(B, p), wantLive = bot.backtestLiveRules(B, { tweakFrom: Date.UTC(2026, 10, 26) / 1000, sizeMult: 1.05 });
  assert.deepEqual(plain(live.trades.map(pick)), wantLive.trades.map(pick));
});
