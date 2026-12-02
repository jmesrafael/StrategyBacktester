// data.js - candles, funding and contract specs. 'binance' = the local candle library (offline, years of history);
// 'mexc' = the venue the bots trade on, cached by `node run.js fetch` in data/mexc-4h/.
'use strict';
const fs = require('fs'), path = require('path');
const LIB = require('../../candles/candles.js');
const HERE = path.join(__dirname, '..');
const MEXC_DIR = path.join(HERE, 'data', 'mexc-4h'), SPECS = path.join(HERE, 'specs.json');
const IV = 14400;
const toBar = (r) => ({ time: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: r[5] == null ? undefined : +r[5] });

function candles(coin, source) {
  if (source === 'binance') return LIB.load(coin, '4h').map(toBar);
  const f = path.join(MEXC_DIR, `${coin}.json`);
  if (!fs.existsSync(f)) throw new Error(`no MEXC candles for ${coin}: run  node bot-tester/run.js fetch`);
  return JSON.parse(fs.readFileSync(f, 'utf8')).map(toBar);
}
const funding = (coin) => { try { return LIB.funding(coin); } catch { return []; } };
function specs() {
  if (!fs.existsSync(SPECS)) throw new Error('specs.json is missing: run  node bot-tester/run.js fetch');
  return JSON.parse(fs.readFileSync(SPECS, 'utf8')).contracts;
}

// public MEXC market data only (no key): contract specs and 4h candles, through the bot's own client
async function fetchMexc(coins, fromSec, log = console.log) {
  const { createClient } = require('../../../tricore-bot/BB-Core/mexc.js');
  const api = createClient({}), contracts = {};
  fs.mkdirSync(MEXC_DIR, { recursive: true });
  const KEEP = ['symbol', 'contractSize', 'minVol', 'maxVol', 'volUnit', 'priceUnit', 'maxLeverage', 'maintenanceMarginRate', 'takerFeeRate', 'makerFeeRate'];
  for (const coin of coins) {
    const d = await api.contract(`${coin}_USDT`);
    contracts[coin] = { ...Object.fromEntries(KEEP.map((k) => [k, d[k]])), state: 0, apiAllowed: true };
    const rows = new Map(), end = Math.floor(Date.now() / 1000);
    for (let a = fromSec; a < end; a += 1500 * IV) {
      for (const b of await api.klines(`${coin}_USDT`, 'Hour4', a, Math.min(end, a + 1500 * IV))) rows.set(b.time, [b.time, b.open, b.high, b.low, b.close, b.volume]);
    }
    const list = [...rows.values()].sort((x, y) => x[0] - y[0]);
    fs.writeFileSync(path.join(MEXC_DIR, `${coin}.json`), JSON.stringify(list));
    log(`${coin}: ${list.length} candles, ${list.length ? new Date(list[0][0] * 1000).toISOString().slice(0, 10) : '-'} to ${list.length ? new Date(list.at(-1)[0] * 1000).toISOString().slice(0, 16) : '-'}Z`);
  }
  const old = fs.existsSync(SPECS) ? JSON.parse(fs.readFileSync(SPECS, 'utf8')).contracts : {};
  fs.writeFileSync(SPECS, JSON.stringify({ fetched: new Date().toISOString(), source: 'MEXC public contract detail', contracts: { ...old, ...contracts } }, null, 1) + '\n');
}

module.exports = { candles, funding, specs, fetchMexc, IV, MEXC_DIR };
