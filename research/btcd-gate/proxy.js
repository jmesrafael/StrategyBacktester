// proxy.js - NOT TriCore: a plain 4h trend follower (close beyond prior 20 bars, 2 ATR stop, 3 ATR trail) on coins the bots do not trade, tagged by BTC.D.
const fs = require('fs'), path = require('path'), C = require('../../candles/candles.js'), F = require('../usdtd-filter/features.js');
const at = F.build(require('../usdtd-filter/data/btcd-1h.json')), OOS = Date.parse('2024-01-01T00:00Z') / 1000, T = [];
for (const c of ['BTC', 'BNB', 'XRP', 'DOGE', 'LINK', 'AVAX', 'DOT', 'LTC']) {
  const B = C.load(c, '4h'); let a = 0, free = 0;
  const atr = B.map((b, i) => { const p = i ? B[i - 1][4] : b[4]; a += (Math.max(b[2] - b[3], Math.abs(b[2] - p), Math.abs(b[3] - p)) - a) / Math.min(i + 1, 14); return a; });
  for (let i = 200; i < B.length - 1; i++) {
    if (i < free) continue;
    const w = B.slice(i - 20, i), d = B[i][4] > Math.max(...w.map((x) => x[2])) ? 1 : B[i][4] < Math.min(...w.map((x) => x[3])) ? -1 : 0; if (!d) continue;
    const E = B[i + 1][1] * (1 + d * 0.0002), risk = 2 * atr[i]; let stop = E - d * risk, best = E, X = null, j = i + 1;
    for (; j < B.length; j++) { const [, o, h, l, cl] = B[j]; if (d > 0 ? l <= stop : h >= stop) { X = d > 0 ? Math.min(o, stop) : Math.max(o, stop); break; }
      best = d > 0 ? Math.max(best, cl) : Math.min(best, cl); const s = best - d * 3 * atr[j]; stop = d > 0 ? Math.max(stop, s) : Math.min(stop, s); }
    if (X == null) break;
    X *= 1 - d * 0.0002;                                       // fees included, funding not
    const t = B[i + 1][0]; T.push({ t, x: B[j][0] + 14400, R: (d * (X - E) - 0.0005 * (E + X)) / risk, agree: at(t).v['h4 RSI50'] === d }); free = j;
  }
}
const s = (a) => { let e = 0, p = 0, dd = 0; for (const t of [...a].sort((x, y) => x.x - y.x)) { e += t.R; p = Math.max(p, e); dd = Math.max(dd, p - e); } return `${a.length} | ${(e / a.length).toFixed(3)} | ${e.toFixed(0)} | ${dd.toFixed(0)} | ${(e / dd).toFixed(1)}`; };
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let md = '# Proxy only (not TriCore): untraded coins, plain 4h trend follower\n\n| period | set | trades | avg R | total R | DD R | R/DD |\n|---|---|---|---|---|---|---|\n';
for (const [n, f] of [['2020-23', (t) => t.t < OOS], ['2024-26', (t) => t.t >= OOS]]) {
  const all = T.filter(f), ag = all.filter((t) => t.agree), op = all.filter((t) => !t.agree);
  for (const [k, v] of [['all', all], ['BTC.D agrees', ag], ['BTC.D opposes', op]]) md += `| ${n} | ${k} | ${s(v)} |\n`;
  const m = ag.reduce((q, t) => q + t.R, 0) / ag.length, arr = all.slice(); let below = 0;
  for (let k = 0; k < 2000; k++) { let q = 0; for (let i = 0; i < ag.length; i++) { const j = i + Math.floor(rnd() * (arr.length - i)); [arr[i], arr[j]] = [arr[j], arr[i]]; q += arr[i].R; } if (q / ag.length < m) below++; }
  md += `| ${n} | agreeing beats this % of random picks | ${(below / 20).toFixed(0)} | | | | |\n`;
}
fs.writeFileSync(path.join(__dirname, 'out', 'proxy.md'), md); console.log(md);
