// sides.mjs - long vs short, and how big the market moves were, in each December and January (same trades as study.mjs)
//   node research/dec-jan-seasonal/sides.mjs   -> prints the tables and writes SIDES.md next to this file
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { build, COINS } from '../../scripts/backtest-report-data-v2.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const candles = createRequire(import.meta.url)('../../candles/candles.js');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const closed = build().nofee.closed;

const ms = (y, m) => Date.UTC(y, m, 1) / 1000;
const sum = (a) => a.reduce((q, v) => q + v, 0), avg = (a) => sum(a) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const pct = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(0) + '%';
const rr = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + 'R';
// one coin in one calendar month: net move (open of the 1st to last close) and range (highest high over lowest low)
function mv(c, y, m) {
  const B = candles.load(c, '4h', { from: ms(y, m), to: ms(y, m + 1) });   // [t, o, h, l, c, vol]
  if (B.length < 150) return null;
  return { net: B.at(-1)[4] / B[0][1] - 1, range: Math.max(...B.map((b) => b[2])) / Math.min(...B.map((b) => b[3])) - 1 };
}
const rows = [];
for (let y = 2020; y <= 2026; y++) for (let m = 0; m < 12; m++) {
  const a = ms(y, m), b = ms(y, m + 1), T = closed.filter((t) => t.tExit >= a && t.tExit < b);
  if (!T.length || !mv('BTC', y, m)) continue;   // no full candles: the month has not happened yet
  const C = [...COINS].map((c) => mv(c, y, m)).filter(Boolean);
  const L = T.filter((t) => t.dir === 1), S = T.filter((t) => t.dir === -1);
  rows.push({ y, m, T, L, S, coins: C.length, up: C.filter((c) => c.net > 0).length, net: median(C.map((c) => c.net)), size: median(C.map((c) => Math.abs(c.net))), range: median(C.map((c) => c.range)), btc: mv('BTC', y, m)?.net, lR: sum(L.map((t) => t.R)), sR: sum(S.map((t) => t.R)) });
}
const typSize = median(rows.map((r) => r.size)), typRange = median(rows.map((r) => r.range));
const rank = (r) => 1 + rows.filter((q) => q.range > r.range).length;
const win = (a) => a.length ? Math.round(100 * a.filter((t) => t.R > 0).length / a.length) + '%' : '-';
const pick = [11, 0].map((m) => rows.filter((r) => r.m === m));

function moves(a) {
  let h = '| Month | BTC | Middle coin, start to end | Coins up / down | Middle coin, low to high swing | Swing rank (1 = wildest of ' + rows.length + ') | Size |\n|---|---|---|---|---|---|---|\n';
  for (const r of a) h += `| ${MON[r.m]} ${r.y} | ${pct(r.btc)} | ${pct(r.net)} | ${r.up} / ${r.coins - r.up} | ${(r.range * 100).toFixed(0)}% | ${rank(r)} | ${r.range >= typRange * 1.25 ? 'big' : r.range <= typRange * 0.8 ? 'quiet' : 'normal'} |\n`;
  const comp = (f) => a.reduce((q, r) => q * (1 + f(r)), 1) - 1;
  h += `| **Total** | ${pct(comp((r) => r.btc))} | ${pct(comp((r) => r.net))} | ${sum(a.map((r) => r.up))} / ${sum(a.map((r) => r.coins - r.up))} | ${(median(a.map((r) => r.range)) * 100).toFixed(0)}% | all months middle ${(typRange * 100).toFixed(0)}% | ${a.filter((r) => r.range >= typRange * 1.25).length} big, ${a.filter((r) => r.range <= typRange * 0.8).length} quiet |\n`;
  return h;
}
function sides(a) {
  let h = '| Month | Long trades | Long win | Long result | Short trades | Short win | Short result | Both | Money made by | Best 3 trades |\n|---|---|---|---|---|---|---|---|---|---|\n';
  for (const r of a) {
    const best = [...r.T].sort((p, q) => q.R - p.R).slice(0, 3).map((t) => `${t.coin} ${t.dir === 1 ? 'long' : 'short'} ${rr(t.R)}`).join(', ');
    const who = r.lR <= 0 && r.sR <= 0 ? 'neither' : r.lR > 0 && r.sR > 0 ? 'both' : r.lR > 0 ? 'longs' : 'shorts';
    h += `| ${MON[r.m]} ${r.y} | ${r.L.length} | ${win(r.L)} | ${rr(r.lR)} | ${r.S.length} | ${win(r.S)} | ${rr(r.sR)} | ${rr(r.lR + r.sR)} | ${who} | ${best} |\n`;
  }
  const L = a.flatMap((r) => r.L), S = a.flatMap((r) => r.S), l = sum(L.map((t) => t.R)), s = sum(S.map((t) => t.R));
  h += `| **Total** | ${L.length} | ${win(L)} | ${rr(l)} | ${S.length} | ${win(S)} | ${rr(s)} | ${rr(l + s)} | longs ${Math.round(100 * l / (l + s))}% of the total | - |\n`;
  return h;
}
let all = '| Calendar month | Middle swing | Long trades | Long result | Short trades | Short result | Both |\n|---|---|---|---|---|---|---|\n';
const line = (n, a) => `| ${n} | ${(median(a.map((r) => r.range)) * 100).toFixed(0)}% | ${sum(a.map((r) => r.L.length))} | ${rr(sum(a.map((r) => r.lR)))} | ${sum(a.map((r) => r.S.length))} | ${rr(sum(a.map((r) => r.sR)))} | ${rr(sum(a.map((r) => r.lR + r.sR)))} |\n`;
for (let m = 0; m < 12; m++) all += line(MON[m], rows.filter((r) => r.m === m));
all += line('**Total**', rows);

const out = `# December and January: size of the market moves, long vs short (backtest)

Same trades as RESULTS.md. A trade counts in the month it closed (it may have opened earlier). Results in R (risk units), costs included.
"Middle coin" = median of the live coins listed that month. "Swing" = highest price over lowest price in the month. big = at least 1.25x the all-month middle swing, quiet = 0.8x or less.

## December moves
${moves(pick[0])}
## January moves
${moves(pick[1])}
## December, long vs short
${sides(pick[0])}
## January, long vs short
${sides(pick[1])}
## All calendar months
${all}`;
writeFileSync(join(here, 'SIDES.md'), out);
console.log(out);
