'use strict';
const L = require('./lib.js');
// ladder sanity: long start at 100, Z=1, T=1 or 2
for (const [sz, T] of [[2, 1], [1.5, 1], ['calc', 1], ['calc', 2], [2, 2]]) for (const N of [1, 2, 4, 6, 8]) {
  const p = L.plan(1, 100, 99, T, N, sz, 1);
  console.log(`sizing ${sz} T=${T}Z N=${N}: sizes ${p.q.map((x) => (x * 100).toFixed(2)).join(',')}  R=${(p.R * 100).toFixed(2)}%ofLeg1  target=${(p.G * 100).toFixed(2)}%  R/target=${(p.R / p.G).toFixed(1)}  peakNotional=${p.peakNotional.toFixed(1)}`);
}
const t0 = Date.now(), c = L.load('BTC'); console.log('load', Date.now() - t0, 'ms, 15m bars', c.m15.n);
const sig = L.signal(c, 'rsi', 'none', false); let ns = 0; for (const x of sig) if (x) ns++; console.log('rsi signals', ns);
for (const N of [1, 2, 4, 6]) {
  const t1 = Date.now(), b = L.simCoin(c, sig, { zMode: 'atr', z: 2, tr: 1, sizing: 2, N }, 0, L.OOS_FROM), s = L.stats(b);
  console.log(`N=${N}`, Date.now() - t1, 'ms', JSON.stringify({ n: s.n, avgR: +s.avgR.toFixed(3), win: +s.win.toFixed(3), pf: +s.pf.toFixed(2), legs: +s.legs.toFixed(2), stops: +s.stops.toFixed(3), dd: +s.dd.toFixed(1), years: Object.fromEntries(Object.entries(s.years).map(([k, v]) => [k, +v.toFixed(1)])) }));
  if (N === 4) console.log(b.slice(0, 5));
}
