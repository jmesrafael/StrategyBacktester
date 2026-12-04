// pair.js - TriCore baseline plus the USDT.D primary strategy. node pair.js (after screen.js and primary.js)
const fs = require('fs'), path = require('path');
const OOS = Date.parse('2024-01-01T00:00Z') / 1000;
const [h, ...L] = fs.readFileSync(path.join(__dirname, '../../bot-tester/out/usdtd-base/trades.csv'), 'utf8').trim().split(/\r?\n/), c = h.split(',');
const tri = L.map((l) => { const a = l.split(','), at = (k) => Date.parse(a[c.indexOf(k)].replace(' ', 'T') + 'Z') / 1000; return { t: at('t'), x: at('tExit'), R: +a[c.indexOf('R')] }; });
const end = Math.max(...tri.map((t) => t.x)), start = Math.min(...tri.map((t) => t.t));
const pri = require('./out/primary-best-trades.json').filter((t) => t.t >= start && t.x <= end);
const stats = (T) => { let e = 0, p = 0, d = 0; for (const t of [...T].sort((a, b) => a.x - b.x)) { e += t.R; p = Math.max(p, e); d = Math.max(d, p - e); } return { tot: e, dd: d, rdd: e / d }; };
const month = (T) => { const m = {}; for (const t of T) { const k = new Date(t.x * 1000).toISOString().slice(0, 7); m[k] = (m[k] || 0) + t.R; } return m; };
const a = month(tri), b = month(pri), K = [...new Set([...Object.keys(a), ...Object.keys(b)])];
const x = K.map((k) => a[k] || 0), y = K.map((k) => b[k] || 0), mean = (v) => v.reduce((s, q) => s + q, 0) / v.length, mx = mean(x), my = mean(y);
const corr = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0) * y.reduce((s, v) => s + (v - my) ** 2, 0));
let md = `# TriCore + USDT.D primary\n\nMonthly R correlation ${corr.toFixed(2)}. Months TriCore lost: ${x.filter((v) => v < 0).length}; the USDT.D strategy made money in ${x.filter((v, i) => v < 0 && y[i] > 0).length} of them.\nTotal R is not like for like: adding a sleeve adds risk, so compare R/DD.\n\n| mix | 2020-23 total R | DD R | R/DD | 2024-26 total R | DD R | R/DD |\n|---|---|---|---|---|---|---|\n`;
for (const [n, w] of [['TriCore alone', 0], ['+ 0.25x', 0.25], ['+ 0.5x', 0.5], ['+ 1x', 1]]) {
  const T = tri.concat(w ? pri.map((t) => ({ ...t, R: t.R * w })) : []);
  const cell = (s) => `${s.tot.toFixed(0)} | ${s.dd.toFixed(0)} | ${s.rdd.toFixed(1)}`;
  md += `| ${n} | ${cell(stats(T.filter((t) => t.t < OOS)))} | ${cell(stats(T.filter((t) => t.t >= OOS)))} |\n`;
}
fs.writeFileSync(path.join(__dirname, 'out', 'pair.md'), md); console.log(md);
