#!/usr/bin/env node
// Real bot code through SB/bot-tester; only the SANDBOX copy of live.js gets the BTC.D gate. node run.js
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const T = path.join(__dirname, '../../bot-tester'), F = require('../usdtd-filter/features.js');
const OTHER = ['BTC', 'BNB', 'XRP', 'DOGE', 'LINK', 'AVAX', 'DOT', 'LTC'];
const VARIANTS = { base: { opp: 1, all: 1 }, block: { opp: 0, all: 1 }, half: { opp: 0.5, all: 1 }, all75: { opp: 1, all: 0.75 }, all50: { opp: 1, all: 0.5 } };
const PERIODS = { A: ['2020-01-01T00:00Z', '2023-01-01T00:00Z'], B: ['2023-01-01T00:00Z', '2026-11-30T20:00Z'], O: ['2020-01-01T00:00Z', '2026-11-30T20:00Z'] };

function table() {                                   // 4h close time -> +1 / -1 / 0
  const at = F.build(require('../usdtd-filter/data/btcd-1h.json')), m = {};
  for (let t = Date.parse('2019-12-01T00:00Z') / 1000; t <= Date.parse('2026-12-01T00:00Z') / 1000; t += 14400) m[t] = at(t).v['h4 RSI50'];
  return m;
}
async function otherSpecs() {
  const f = path.join(__dirname, 'data', 'specs-other.json');
  if (!fs.existsSync(f)) {
    const out = {};
    for (const c of OTHER) { const d = (await (await fetch(`https://contract.mexc.com/api/v1/contract/detail?symbol=${c}_USDT`)).json()).data;
      out[c] = { ...Object.fromEntries(['symbol', 'contractSize', 'minVol', 'maxVol', 'volUnit', 'priceUnit', 'maxLeverage', 'maintenanceMarginRate', 'takerFeeRate', 'makerFeeRate'].map((k) => [k, d[k]])), state: 0, apiAllowed: true }; }
    fs.writeFileSync(f, JSON.stringify(out, null, 1));
  }
  return JSON.parse(fs.readFileSync(f));
}
async function one(v, p, c) {
  const V = VARIANTS[v], E = require(T + '/lib/engine.js'), SB = require(T + '/lib/sandbox.js'), REP = require(T + '/lib/report.js');
  const build = SB.build, tab = JSON.stringify(table());
  SB.build = (...a) => {
    const box = build(...a);
    if (p === 'O') {                                           // sandbox only: let the bot accept the untraded coins
      const g = path.join(box.dir, 'config.js'), cs = fs.readFileSync(g, 'utf8'), ar = /const ALLOWED_SYMBOLS = Object\.freeze\(\[[^\]]*\]\);/;
      if (!ar.test(cs)) throw new Error('allowlist not found in ' + g);
      fs.writeFileSync(g, cs.replace(ar, `const ALLOWED_SYMBOLS = Object.freeze(${JSON.stringify(OTHER.map((x) => x + '_USDT'))});`));
    }
    const f = path.join(box.dir, 'live.js'), src = fs.readFileSync(f, 'utf8'), re = /async enter\(coin, o\) \{/;
    if (!re.test(src)) throw new Error('enter() not found in ' + f);
    fs.writeFileSync(path.join(box.dir, 'btcd-table.json'), tab);
    fs.writeFileSync(f, src.replace(re, (m) => `${m}
      { const side = require('./btcd-table.json')[Math.floor(Date.now() / 14400000) * 14400];
        if (side === undefined) throw new Error('btcd gate: no value');
        const k = ${V.all} * (side === o.dir ? 1 : ${V.opp});
        if (!k) return { skip: 'btcd gate' };
        o = { ...o, riskUsd: o.riskUsd * k }; }`));
    return box;
  };
  const vps = JSON.parse(fs.readFileSync(T + '/vps.json', 'utf8'));
  for (const b of Object.values(vps.bots)) { b.config.haltAtR = -1e9; if (p === 'O') b.config.coins = OTHER; }
  const specs = p === 'O' ? await otherSpecs() : undefined;
  const res = await E.run({ vps, specs, from: PERIODS[p][0], to: PERIODS[p][1], capital: 1000, source: 'binance', rules: 'now', rebalance: true, fee: 0.0005 * c, slip: 0.0002 * c });
  REP.write(res, path.join(__dirname, 'out', `${v}_${p}_${c}x`));
}
async function all() {
  await otherSpecs();
  const jobs = [['base', 'O', 1]];
  for (const c of [1, 2]) for (const p of ['B', 'A']) for (const v of Object.keys(VARIANTS)) jobs.push([v, p, c]);
  let i = 0, done = 0;
  const next = () => {
    if (i >= jobs.length) return;
    const j = jobs[i++];
    if (fs.existsSync(path.join(__dirname, 'out', `${j[0]}_${j[1]}_${j[2]}x`, 'equity.csv'))) { done++; return next(); }
    const k = cp.spawn(process.execPath, [__filename, 'one', ...j.map(String)], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; k.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    k.on('close', (code) => { console.log(`${++done}/${jobs.length} ${j.join(' ')} ${code ? 'FAILED ' + err.slice(-600) : 'ok'}`); next(); });
  };
  for (let n = 0; n < Math.max(1, os.cpus().length - 1); n++) next();
}
if (process.argv[2] === 'one') one(process.argv[3], process.argv[4], +process.argv[5]).catch((e) => { console.error(e.stack); process.exitCode = 1; });
else all();
