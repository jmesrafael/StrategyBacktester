// grid.js COIN [is|oos|all]: run the full frozen grid (PLAN.md) on one coin; writes out/grid-<period>-<COIN>.json
// Per config: n, sum r, sum r^2, gross win/loss R, wins, legs, stops, worst r, top-3 r, R by month (for drawdown).
'use strict';
const fs = require('fs'), L = require('./lib.js');
const coin = process.argv[2], per = process.argv[3] || 'is', cm = +(process.argv[4] || 1);
const [from, to] = per === 'is' ? [0, L.OOS_FROM] : per === 'oos' ? [L.OOS_FROM, Infinity] : [0, Infinity];
function configs() {
  const out = [];
  for (const entry of L.ENTRIES) for (const filter of L.FILTERS) for (const vol of [false, true])
    for (const [zMode, z] of [['atr', 1], ['atr', 2], ['atr', 3], ['rng', 0.3], ['rng', 0.6]]) for (const tr of [1, 2, 3]) {
      out.push({ entry, filter, vol, zMode, z, tr, sizing: 1, N: 1 });
      for (const N of [2, 3, 4, 6, 8]) for (const sizing of [1.5, 2, 'calc']) out.push({ entry, filter, vol, zMode, z, tr, sizing, N });
    }
  return out;
}
const mkey = (t) => { const d = new Date(t * 1000); return (d.getUTCFullYear() - 2020) * 12 + d.getUTCMonth(); };
if (require.main === module) {
  const ctx = L.load(coin), cf = configs(), res = [], t0 = Date.now();
  for (const c of cf) {
    const sig = L.signal(ctx, c.entry, c.filter, c.vol);
    const bs = L.simCoin(ctx, sig, { ...c, cm }, from, to);
    let s = 0, s2 = 0, gp = 0, gl = 0, w = 0, legs = 0, stops = 0, worst = 0; const m = {}, rs = [];
    for (const b of bs) { s += b.r; s2 += b.r * b.r; if (b.r > 0) { gp += b.r; w++; } else gl -= b.r; legs += b.legs; if (b.why === 'stop') stops++; if (b.r < worst) worst = b.r; const k = mkey(b.t1); m[k] = (m[k] || 0) + b.r; rs.push(b.r); }
    rs.sort((a, b) => b - a);
    const r3 = (x) => Math.round(x * 1000) / 1000;
    res.push({ n: bs.length, s: r3(s), s2: r3(s2), gp: r3(gp), gl: r3(gl), w, legs, stops, worst: r3(worst), top: rs.slice(0, 3).map(r3), m: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, r3(v)])) });
  }
  fs.writeFileSync(`out/grid-${per}${L.TF !== 'm15' ? '-' + L.TF : ''}${cm !== 1 ? '-x' + cm : ''}-${coin}.json`, JSON.stringify(res));
  console.log(coin, per, cf.length, 'configs', ((Date.now() - t0) / 60000).toFixed(1), 'min');
}
module.exports = { configs };
