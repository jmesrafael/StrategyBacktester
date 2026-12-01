// study.mjs - how December and January did each year: the three live bots (BB-CORE, I-CORE, T-CORE), live coins, v3 rules, 2.5% risk.
// Same trades and money rules as ledger/reports/backtest-data.html (scripts/backtest-report-data-v2.mjs). A month counts the trades that CLOSED in it.
//   node research/dec-jan-seasonal/study.mjs      -> prints the tables and writes RESULTS.md next to this file
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { build, run, monthTable, END, FIRST, WEIGHTS, RISK, COINS } from '../../scripts/backtest-report-data-v2.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const candles = require('../../candles/candles.js');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BOTS = ['bbcore', 'icore', 'tcore'];
const D = build(), nofee = D.nofee;
const ms = (y, m) => Date.UTC(y, m, 1) / 1000;

const sysAt = (t) => { const S = nofee.sys; if (t < S[0][0]) return S[0][1]; let lo = 0, hi = S.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m][0] <= t) lo = m; else hi = m - 1; } return S[lo][1]; };

// market move over the calendar month (open of the 1st to the last close of the month)
function move(coin, y, m) {
  const B = candles.load(coin, '4h', { from: ms(y, m), to: ms(y, m + 1) });   // rows [openTimeSec, o, h, l, c, vol]
  return B.length ? B.at(-1)[4] / B[0][1] - 1 : null;
}

// every full month of the test
const rows = monthTable(nofee).filter((r) => !r.partial).map((r) => {
  const a = ms(r.y, r.m), b = ms(r.y, r.m + 1);
  const s = sysAt(a - 1), e = sysAt(b - 1);
  const bot = s.map((v, j) => e[j] / v - 1);
  const closed = nofee.closed.filter((t) => t.tExit >= a && t.tExit < b);
  const R = BOTS.map((n) => closed.filter((t) => t.bot === n).reduce((q, t) => q + t.R, 0));
  // pool with the split reset to 50/25/25 on the 1st of the month
  const pool = bot.reduce((q, v, j) => q + v * WEIGHTS[j], 0);
  // deepest fall inside the month, same reset split, measured after each closed trade
  const SS = nofee.sys.filter(([t]) => t >= a && t < b);
  let pk = 1, dd = 0;
  for (const [, v] of SS) { const x = v.reduce((q, y, j) => q + WEIGHTS[j] * (y / s[j]), 0); pk = Math.max(pk, x); dd = Math.max(dd, 1 - x / pk); }
  const fee = D.months.find((q) => q.k === r.k);
  const top3 = closed.map((t) => t.R).sort((p, q) => q - p).slice(0, 3).reduce((q, v) => q + v, 0);
  return { y: r.y, m: r.m, bot, R, top3, pool, dd, n: closed.length, wins: closed.filter((t) => t.R > 0).length, after: fee.ret, actual: r.ret, btc: move('BTC', r.y, r.m), sol: move('SOL', r.y, r.m) };
}).filter((r) => r.n > 0);   // Jan and Feb 2020: no trade had closed yet

const pct = (v, d = 0) => v == null ? '-' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(d) + '%';
const rr = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + 'R';
const comp = (a) => a.reduce((q, v) => q * (1 + (v ?? 0)), 1) - 1;
const sum = (a) => a.reduce((q, v) => q + v, 0);
const peso = (v) => (v < 0 ? '−' : '+') + '₱' + Math.round(Math.abs(v)).toLocaleString('en-US');

function table(a) {
  let h = '| Month | BB-CORE | I-CORE | T-CORE | All 3 (50/25/25) | ₱1,000 gain/loss | Worst fall inside month | Trades | Win rate | BTC price | SOL price |\n|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const r of a) h += `| ${MON[r.m]} ${r.y} | ${pct(r.bot[0])} | ${pct(r.bot[1])} | ${pct(r.bot[2])} | **${pct(r.pool)}** | ${peso(1000 * r.pool)} | −${(r.dd * 100).toFixed(0)}% | ${r.n} | ${Math.round(100 * r.wins / r.n)}% | ${pct(r.btc)} | ${pct(r.sol)} |\n`;
  const n = sum(a.map((r) => r.n)), w = sum(a.map((r) => r.wins));
  h += `| **Total** | ${pct(comp(a.map((r) => r.bot[0])))} | ${pct(comp(a.map((r) => r.bot[1])))} | ${pct(comp(a.map((r) => r.bot[2])))} | **${pct(comp(a.map((r) => r.pool)))}** | ${peso(sum(a.map((r) => 1000 * r.pool)))} | −${(Math.max(...a.map((r) => r.dd)) * 100).toFixed(0)}% | ${n} | ${Math.round(100 * w / n)}% | ${pct(comp(a.map((r) => r.btc)))} | ${pct(comp(a.map((r) => r.sol)))} |\n`;
  return h;
}
function rTable(a) {
  let h = '| Month | BB-CORE | I-CORE | T-CORE | All 3 | All 3 without its best 3 trades |\n|---|---|---|---|---|---|\n';
  for (const r of a) h += `| ${MON[r.m]} ${r.y} | ${rr(r.R[0])} | ${rr(r.R[1])} | ${rr(r.R[2])} | ${rr(sum(r.R))} | ${rr(sum(r.R) - r.top3)} |\n`;
  h += `| **Total** | ${[0, 1, 2].map((j) => rr(sum(a.map((r) => r.R[j])))).join(' | ')} | ${rr(sum(a.map((r) => sum(r.R))))} | ${rr(sum(a.map((r) => sum(r.R) - r.top3)))} |\n`;
  return h;
}

// winter pairs: December of one year plus the following January
const dec = rows.filter((r) => r.m === 11), jan = rows.filter((r) => r.m === 0);
let pairs = '| Stretch | December | January | Both together | ₱1,000 gain/loss |\n|---|---|---|---|---|\n';
const P = [];
for (const d of dec) { const j = jan.find((q) => q.y === d.y + 1); if (!j) continue; const both = comp([d.pool, j.pool]); P.push({ d: d.pool, j: j.pool, both }); pairs += `| Dec ${d.y} + Jan ${d.y + 1} | ${pct(d.pool)} | ${pct(j.pool)} | **${pct(both)}** | ${peso(1000 * both)} |\n`; }
pairs += `| **Total** | ${pct(comp(P.map((p) => p.d)))} | ${pct(comp(P.map((p) => p.j)))} | **${pct(comp(P.map((p) => p.both)))}** | ${peso(sum(P.map((p) => 1000 * p.both)))} |\n`;

// compare with the other months
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
let cmp = '| Calendar month | Years | Green | Average | Middle (median) | Worst | Best | Total R | R per month |\n|---|---|---|---|---|---|---|---|---|\n';
const line = (name, a) => `| ${name} | ${a.length} | ${a.filter((r) => r.pool > 0).length} | ${pct(sum(a.map((r) => r.pool)) / a.length)} | ${pct(median(a.map((r) => r.pool)))} | ${pct(Math.min(...a.map((r) => r.pool)))} | ${pct(Math.max(...a.map((r) => r.pool)))} | ${rr(sum(a.map((r) => sum(r.R))))} | ${rr(sum(a.map((r) => sum(r.R))) / a.length)} |\n`;
for (let m = 0; m < 12; m++) cmp += line(MON[m], rows.filter((r) => r.m === m));
cmp += line('**Total (all months)**', rows);

let fee = '| Month | As the account ran, before fee | As the account ran, after 20% fee |\n|---|---|---|\n';
const DJ = [...dec, ...jan].sort((a, b) => a.y - b.y || a.m - b.m);
for (const r of DJ) fee += `| ${MON[r.m]} ${r.y} | ${pct(r.actual)} | ${pct(r.after)} |\n`;
fee += `| **Total** | ${pct(comp(DJ.map((r) => r.actual)))} | ${pct(comp(DJ.map((r) => r.after)))} |\n`;

const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const out = `# December and January, year by year (backtest)

Run ${new Date().toISOString().slice(0, 10)}. Past-price test, not live trading. BB-CORE, I-CORE, T-CORE on ${COINS.size} live coins, v3 rules (not BB v4),
2.5% risk per trade, fees + slippage + funding, split reset to 50/25/25 on the 1st of each month, before the investor fee.
A month counts the trades that closed in it. Data ${iso(FIRST)} to ${iso(END - 1)}. Coins join from their listing date. Coins and rules were chosen on this history.

## December
${table(dec)}
## January
${table(jan)}
## December, in R (risk units)
${rTable(dec)}
## January, in R
${rTable(jan)}
## December then January
${pairs}
## Against the other months
${cmp}
## Same months on the continuing account (split drifts, as on the public backtest page)
${fee}`;
writeFileSync(join(here, 'RESULTS.md'), out);
console.log(out);
