#!/usr/bin/env node
// Follow-up candidate from the Opus screen (picked on 2020-22 trades): T-CORE shorts x0.5 only (TS50). Same periods, costs and pass rule as run.js.
// Short-size study. Runs the real bot code through SB/bot-tester; only the SANDBOX copy of live.js gets a size multiplier per side.
//   node research/short-size/run.js            all runs (parallel)
//   node research/short-size/run.js one <variant> <period> <cost>
//
// FROZEN before running (Dec 4, 2026):
//  variants: base; shorts x0.75, x0.5, x0.25, x0 (off); longs x0.5 (mirror); all trades x0.75, x0.5 (risk-only controls)
//  periods : A 2020-01-01..2023-01-01, B 2023-01-01..2026-11-30 20:00, each a fresh $1000; costs 1x and 2x (fee+slip)
//  pass    : a short-size variant must beat base on CAGR / worst drop in A and in B (1x and 2x), AND grow more than the
//            all-trades control with the nearest worst drop (interpolated) in A and B. Otherwise REJECTED.
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const T = path.join(__dirname, '../../bot-tester');
const VARIANTS = { TS50: [1, 0.5] };
const PERIODS = { A: ['2020-01-01', '2023-01-01'], B: ['2023-01-01', '2026-11-30T20:00Z'] };

async function one(v, p, c) {
  const [L, S] = VARIANTS[v];
  const E = require(T + '/lib/engine.js'), SB = require(T + '/lib/sandbox.js'), REP = require(T + '/lib/report.js');
  const build = SB.build;
  SB.build = (...a) => {
    const box = build(...a); if (a[0] !== 'tcore') return box;
    const f = path.join(box.dir, 'live.js'), src = fs.readFileSync(f, 'utf8'), re = /async enter\(coin, o\) \{/;
    if (!re.test(src)) throw new Error('enter() not found in ' + f);
    fs.writeFileSync(f, src.replace(re, (m) => `${m}\n      o = { ...o, riskUsd: o.riskUsd * (o.dir === 1 ? ${L} : ${S}) };`));
    return box;
  };
  const vps = JSON.parse(fs.readFileSync(T + '/vps.json', 'utf8'));
  const res = await E.run({ vps, from: PERIODS[p][0] + (p === 'A' ? 'T00:00Z' : 'T00:00Z'), to: PERIODS[p][1], capital: 1000, source: 'binance', rules: 'now', rebalance: true, fee: 0.0005 * c, slip: 0.0002 * c });
  REP.write(res, path.join(__dirname, 'out', `${v}_${p}_${c}x`));
}

function all() {
  const jobs = [];
  for (const c of [1, 2]) for (const p of ['B', 'A']) for (const v of Object.keys(VARIANTS)) jobs.push([v, p, c]);
  let i = 0, done = 0;
  const next = () => {
    if (i >= jobs.length) return;
    const j = jobs[i++];
    if (fs.existsSync(path.join(__dirname, 'out', `${j[0]}_${j[1]}_${j[2]}x`, 'equity.csv'))) { done++; return next(); }
    const k = cp.spawn(process.execPath, [__filename, 'one', ...j.map(String)], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; k.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    k.on('close', (code) => { console.log(`${++done}/${jobs.length} ${j.join(' ')} ${code ? 'FAILED ' + err : 'ok'}`); next(); });
  };
  for (let n = 0; n < 2; n++) next();
}

if (process.argv[2] === 'one') one(process.argv[3], process.argv[4], +process.argv[5]).catch((e) => { console.error(e.stack); process.exitCode = 1; });
else all();
