// cmp-real.js: real bot code (bot-tester/out/full2020/trades.csv) vs the research engine (strat-hunt-nov6) on the same coins, per bot, R only (sizing-free).
'use strict';
const fs = require('fs'), path = require('path');
const H = path.join(__dirname, '../strat-hunt-nov6'), C = require('../../candles/candles.js');
const { run, COST } = require(path.join(H, 'engine.js')), { S, makeCtx, exitOf } = require(path.join(H, 'strategies.js'));
const BOTS = { bbcore: ['BBX', 'BB-CORE'], icore: ['P7', 'I-CORE'], tcore: ['P14', 'T-CORE'] }, by = id => S.find(s => s.id === id);
const rows = fs.readFileSync(path.join(__dirname, '../../bot-tester/out/full2020/trades.csv'), 'utf8').trim().split('\n').slice(1).map(l => l.split(','));
const real = {}; for (const r of rows) { const k = r[0] + '|' + r[1]; (real[k] ||= []).push(+r[9]); }
const T0 = Date.UTC(2020, 0, 1) / 1000, END = Date.parse('2026-11-30T20:00:00Z') / 1000;
const out = ['| Bot | Coin | Real bot trades | Real R | Research trades | Research R | Real win % | Research win % |', '|---|---|---|---|---|---|---|---|'];
const tot = { rn: 0, rR: 0, sn: 0, sR: 0 };
for (const c of ['SOL', 'ZEC', 'NEAR', 'ADA', 'GALA', 'ETH', 'ARB', 'SUI']) {
  const B = C.load(c, '4h').map(r => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] })), F = C.funding(c);
  const x = makeCtx(B, '4h'), bbc = by('bb-core').build(x), built = { BBX: bbc, P7: by('i-core').build(x), P14: { ...bbc, stopL: null, stopS: null } };
  for (const [bot, [p, nm]] of Object.entries(BOTS)) {
    const k = bot + '|' + c; if (!real[k]) continue;
    const rt = run(B, x.atr14, built[p], exitOf(p, x), F, 14400, COST).trades.filter(t => t.t >= T0 && t.tExit <= END).map(t => t.R);
    const a = real[k], s = v => v.reduce((q, w) => q + w, 0), wr = v => (v.filter(w => w > 0).length / v.length * 100).toFixed(0) + '%';
    tot.rn += a.length; tot.rR += s(a); tot.sn += rt.length; tot.sR += s(rt);
    out.push(`| ${nm} | ${c} | ${a.length} | ${s(a).toFixed(0)} | ${rt.length} | ${s(rt).toFixed(0)} | ${wr(a)} | ${wr(rt)} |`);
  }
}
out.push(`| **TOTAL** | | **${tot.rn}** | **${tot.rR.toFixed(0)}** | **${tot.sn}** | **${tot.sR.toFixed(0)}** | | |`);
fs.writeFileSync(path.join(__dirname, 'REAL-VS-RESEARCH.md'), out.join('\n')); console.log(out.join('\n'));
