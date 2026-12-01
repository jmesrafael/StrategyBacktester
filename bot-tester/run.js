#!/usr/bin/env node
// run.js - the bots tester.
//   node bot-tester/run.js                                the three bots, last 12 months of the local candle library
//   node bot-tester/run.js --from 2023-01-01 --to 2024-01-01 --capital 1000 [--bots bbcore,tcore] [--source mexc] [--rules deployed]
//                          [--no-rebalance] [--no-halt] [--fee 0.0005] [--slip 0.0002] [--name myrun] [--keep]
//   node bot-tester/run.js fetch [--from 2026-08-01]      MEXC public candles and contract specs (no key)
//   node bot-tester/run.js verify                         replay since the live period and compare with the trades the VPS really made
'use strict';
const fs = require('fs'), path = require('path');
const E = require('./lib/engine.js'), D = require('./lib/data.js'), REP = require('./lib/report.js');
const HERE = __dirname;

const args = process.argv.slice(2), cmd = args[0] && !args[0].startsWith('--') ? args.shift() : 'run';
const opt = (k, d = null) => { const i = args.indexOf('--' + k); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : d; };
const vps = JSON.parse(fs.readFileSync(path.join(HERE, 'vps.json'), 'utf8'));
const KNOWN = ['bots', 'from', 'to', 'capital', 'source', 'rules', 'no-rebalance', 'no-halt', 'fee', 'slip', 'name', 'keep'];

async function main() {
  const unknown = args.filter((a) => a.startsWith('--') && !KNOWN.includes(a.slice(2)));
  if (unknown.length) throw new Error(`unknown option ${unknown.join(', ')} (known: ${KNOWN.map((k) => '--' + k).join(' ')})`);
  if (cmd === 'fetch') {
    const coins = [...new Set(Object.values(vps.bots).flatMap((b) => b.config.coins))];
    return D.fetchMexc(coins, E.sec(opt('from', '2026-08-01')));
  }
  if (cmd === 'verify') return require('./lib/verify.js').main(vps);
  if (cmd !== 'run') throw new Error(`unknown command "${cmd}" (run, fetch, verify)`);

  const bots = opt('bots') ? String(opt('bots')).split(',') : Object.keys(vps.bots);
  for (const b of bots) if (!vps.bots[b]) throw new Error(`unknown bot "${b}" (${Object.keys(vps.bots).join(', ')})`);
  const source = opt('source', 'binance'), rules = opt('rules', 'now');
  if (!['binance', 'mexc'].includes(source)) throw new Error('--source is binance or mexc');
  if (!['now', 'deployed'].includes(rules)) throw new Error('--rules is now or deployed');
  const coins = [...new Set(bots.flatMap((n) => vps.bots[n].config.coins))];
  const end = opt('to') || Math.min(...coins.map((c) => D.candles(c, source).at(-1).time));
  const from = opt('from') || E.sec(end) - 365 * 86400;
  if (opt('no-halt')) for (const n of bots) vps.bots[n].config.haltAtR = -100;
  const t0 = Date.now();
  const res = await E.run({ vps, bots, from, to: end, capital: +opt('capital', 1000), source, rules, rebalance: !opt('no-rebalance'), fee: +opt('fee', 0.0005), slip: +opt('slip', 0.0002), keep: !!opt('keep'),
    onProgress: (p) => process.stderr.write(`\r${Math.round(p * 100)}% `) });
  process.stderr.write('\r');
  const dir = path.join(HERE, 'out', String(opt('name') || `${bots.join('-')}_${new Date(res.from * 1000).toISOString().slice(0, 10)}_${new Date(res.to * 1000).toISOString().slice(0, 10)}_${source}`));
  process.stdout.write(REP.write(res, dir) + `\nSaved to ${dir} (report.md, trades.csv, equity.csv) in ${Math.round((Date.now() - t0) / 1000)} s${opt('keep') ? `\nSandbox kept: ${res.sandbox}` : ''}\n`);
}
main().catch((e) => { process.stderr.write(`bot-tester: ${e.message}\n`); process.exitCode = 1; });
