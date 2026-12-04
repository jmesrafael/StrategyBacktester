// sol4r.js: SOL only, TP = 4 x zone. TF env = m15|h1|h4. Writes out/sol4r-<TF>.json
'use strict';
const fs = require('fs'), L = require('./lib.js');
const ctx = L.load('SOL'), res = [];
for (const entry of L.ENTRIES) for (const filter of L.FILTERS) for (const vol of [false, true])
  for (const [zMode, z] of [['atr', 1], ['atr', 2], ['atr', 3], ['rng', 0.3], ['rng', 0.6]]) for (const N of [1, 2, 3, 4, 6, 8]) for (const sizing of N === 1 ? [1] : [1.5, 2, 'calc']) {
    const cfg = { entry, filter, vol, zMode, z, tr: 4, N, sizing }, sig = L.signal(ctx, entry, filter, vol), o = { ...cfg, tf: L.TF };
    for (const [k, a, b] of [['is', 0, L.OOS_FROM], ['oos', L.OOS_FROM, Infinity]]) {
      const bs = L.simCoin(ctx, sig, cfg, a, b), s = L.stats(bs);
      o[k] = { n: s.n, hit: s.n ? bs.filter((x) => x.why === 'tp').length / s.n : 0, avgR: s.avgR, sumR: s.sumR, dd: s.dd, pf: s.pf };
    }
    res.push(o);
  }
fs.writeFileSync(`out/sol4r-${L.TF}.json`, JSON.stringify(res));
console.log(L.TF, 'done', res.length);
