// "How often do big swings happen, and in which months?" (Nov 26 2026). Description only, no rule is tested.
// Same trades as research/divergence-nov26/sim.js (shared intel engine, v3 rules, live coins, costs + funding).
// Account: 50/25/25, 2.5% risk per trade sized on realized money at entry, open trades marked at every 4h close.
// Run from StrategyBacktester: node research/open-profit-swings/swings.js
'use strict';
const path = require('path'), fs = require('fs');
const SIM = path.join(__dirname, '..', 'divergence-nov26');
const src = fs.readFileSync(path.join(SIM, 'sim.js'), 'utf8');
const body = src.slice(src.indexOf("const path = require('path')"), src.indexOf('// ---- parity'));
const { data, run, BOTS, M } = new Function('require', '__dirname', 'process', body + '\nreturn { data, run, BOTS, M };')(require('module').createRequire(path.join(SIM, 'sim.js')), SIM, { argv: [] });
const W = { bbcore: 0.5, tcore: 0.25, icore: 0.25 }, RISK = 0.025, D1 = 86400;
const START = Date.UTC(2020, 3, 1) / 1000;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const mo = (t) => new Date((t - 1) * 1000).getUTCMonth();
const yr = (t) => new Date((t - 1) * 1000).getUTCFullYear();

// ---- 4h account curve
const trades = [], marks = new Map();
for (const b of BOTS) for (const S of data[b]) for (const t of run(S)) if (t.t >= START) {
  const x = { ...t, bot: b }; trades.push(x);
  for (let i = t.i0; i < t.i1 + (t.why === 'open' ? 1 : 0); i++) {
    const T = S.B[i].time + 14400; if (!marks.has(T)) marks.set(T, []);
    marks.get(T).push([x, t.dir * (S.B[i].close - t.entry) / (t.dist * t.entry)]);
  }
}
const times = [...new Set([...marks.keys(), ...trades.map((t) => t.tExit)])].sort((a, b) => a - b);
const byIn = [...trades].sort((a, b) => a.t - b.t), byOut = trades.filter((t) => t.why !== 'open').sort((a, b) => a.tExit - b.tExit);
let cash = 1000, p = 0, q = 0; const curve = [];
const settle = (T) => { while (q < byOut.length && byOut[q].tExit <= T) { const t = byOut[q++]; cash += t.risk * t.R; } };
for (const T of times) {
  while (p < byIn.length && byIn[p].t < T) { settle(byIn[p].t); byIn[p].risk = RISK * W[byIn[p].bot] * cash; p++; }
  settle(T);
  const open = (marks.get(T) || []).reduce((a, [t, r]) => a + t.risk * r, 0);
  curve.push({ T, e: cash + open, o: open / (cash + open) });
}
const last = curve[curve.length - 1];

// ---- sharp swings: move of g from the extreme of the prior 7 days; one episode until 14 quiet days
function sharp(g, dir) {
  const out = []; let lastHit = -Infinity, j = 0;
  for (let i = 0; i < curve.length; i++) {
    const c = curve[i]; while (c.T - curve[j].T > 7 * D1) j++;
    let ref = curve[j]; for (let k = j + 1; k <= i; k++) if (dir < 0 ? curve[k].e > ref.e : curve[k].e < ref.e) ref = curve[k];
    const move = c.e / ref.e - 1;
    if (dir < 0 ? move <= -g : move >= g) {
      if (c.T - lastHit > 14 * D1) out.push({ T: c.T, i, move, ref: ref.T });
      else { const o = out[out.length - 1]; if (Math.abs(move) > Math.abs(o.move)) o.move = move; }
      lastHit = c.T;
    }
  }
  return out;
}
const after = (i, days) => { const k = curve.findIndex((c, n) => n > i && c.T >= curve[i].T + days * D1); return k < 0 ? null : curve[k].e / curve[i].e - 1; };
const falls = sharp(0.15, -1), rises = sharp(0.20, 1);

// ---- falls from the account high (until a new high)
const dds = []; let hi = curve[0], cur = null;
for (const c of curve) {
  if (c.e >= hi.e) { if (cur) { cur.back = c.T; dds.push(cur); cur = null; } hi = c; continue; }
  const d = 1 - c.e / hi.e;
  if (d >= 0.10) { if (!cur) cur = { peak: hi.T, depth: d, low: c.T }; else if (d > cur.depth) { cur.depth = d; cur.low = c.T; } }
}
if (cur) dds.push(cur);

// ---- monthly account returns
const months = []; let prev = 1000;
for (let i = 0; i < curve.length; i++) {
  const c = curve[i], n = curve[i + 1];
  if (!n || yr(n.T) !== yr(c.T) || mo(n.T) !== mo(c.T)) { months.push({ y: yr(c.T), m: mo(c.T), r: c.e / prev - 1, partial: !n }); prev = c.e; }
}
const full = months.filter((x) => !x.partial);

// ---- BTC big weeks (Monday to Sunday, close vs previous close)
const btc = JSON.parse(fs.readFileSync(M.fileOf('BTC', '4h'), 'utf8'));
const weeks = new Map(); for (const r of btc) weeks.set(Math.floor((r[0] - 4 * D1) / (7 * D1)), r);
const wk = [...weeks.values()], big = [];
for (let i = 1; i < wk.length; i++) if (wk[i][0] >= START) big.push({ T: wk[i][0], r: wk[i][4] / wk[i - 1][4] - 1 });

const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const pc = (x) => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(0) + '%';

// shuffle test: is the gap between calendar months larger than chance?
let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const spread = (vals) => { const g = MON.map(() => []); full.forEach((x, i) => g[x.m].push(vals[i])); const all = mean(vals); return g.reduce((a, v) => a + v.length * (mean(v) - all) ** 2, 0); };
const logs = full.map((x) => Math.log(1 + x.r)), real = spread(logs); let beat = 0; const N = 20000;
for (let s = 0; s < N; s++) { const v = [...logs]; for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } if (spread(v) >= real) beat++; }

const out = ['# How often big swings happen, and in which months (TRI-CORE backtest)', '',
  `Apr 2020 to ${iso(last.T)}. v3 rules, live coins, costs + funding, 50/25/25, 2.5% risk per trade, open trades marked every 4h. Description only; no rule is tested.`, '',
  '## Calendar months', '', '| Month | Months counted | Ended up | Middle month | Worst | Best | Sharp falls (15%+ in 7 days) | Sharp rises (20%+ in 7 days) | BTC weeks +10% or more | BTC weeks −10% or more |', '|---|---|---|---|---|---|---|---|---|---|'];
MON.forEach((name, m) => {
  const r = full.filter((x) => x.m === m).map((x) => x.r);
  out.push(`| ${name} | ${r.length} | ${r.filter((x) => x > 0).length} of ${r.length} | ${pc(med(r))} | ${pc(Math.min(...r))} | ${pc(Math.max(...r))} | ${falls.filter((x) => mo(x.T) === m).length} | ${rises.filter((x) => mo(x.T) === m).length} | ${big.filter((x) => mo(x.T + D1) === m && x.r >= 0.1).length} | ${big.filter((x) => mo(x.T + D1) === m && x.r <= -0.1).length} |`);
});
const all = full.map((x) => x.r);
out.push(`| **Total** | **${all.length}** | **${all.filter((x) => x > 0).length} of ${all.length}** | **${pc(med(all))}** | **${pc(Math.min(...all))}** | **${pc(Math.max(...all))}** | **${falls.length}** | **${rises.length}** | **${big.filter((x) => x.r >= 0.1).length}** | **${big.filter((x) => x.r <= -0.1).length}** |`, '',
  `Shuffle test: a month-to-month gap at least this large appears by chance in ${(100 * beat / N).toFixed(0)}% of ${N} random shuffles.`, '');

const YEARS = [...new Set(months.map((x) => x.y))];
out.push('## Every month', '', '| Month | ' + YEARS.join(' | ') + ' |', '|---|' + YEARS.map(() => '---|').join(''));
MON.forEach((name, m) => out.push(`| ${name} | ` + YEARS.map((y) => { const x = months.find((z) => z.y === y && z.m === m); return x ? pc(x.r) + (x.partial ? '*' : '') : '—'; }).join(' | ') + ' |'));
out.push('| **Total (year)** | ' + YEARS.map((y) => `**${pc(months.filter((x) => x.y === y).reduce((a, x) => a * (1 + x.r), 1) - 1)}**`).join(' | ') + ' |', '', '\\* month not finished', '');

out.push('## Per year', '', '| Year | Sharp falls | Sharp rises | Falls from high 10%+ (by start) | Deepest | BTC weeks ±10% |', '|---|---|---|---|---|---|');
for (const y of YEARS) { const d = dds.filter((x) => yr(x.peak) === y); out.push(`| ${y} | ${falls.filter((x) => yr(x.T) === y).length} | ${rises.filter((x) => yr(x.T) === y).length} | ${d.length} | ${d.length ? pc(-Math.max(...d.map((x) => x.depth))) : '—'} | ${big.filter((x) => yr(x.T) === y && Math.abs(x.r) >= 0.1).length} |`); }
out.push(`| **Total** | **${falls.length}** | **${rises.length}** | **${dds.length}** | **${pc(-Math.max(...dds.map((x) => x.depth)))}** | **${big.filter((x) => Math.abs(x.r) >= 0.1).length}** |`, '');

out.push('## Falls from the account high, by depth', '', '| Depth | Times | Middle days high to low | Middle days high to new high | Longest, days |', '|---|---|---|---|---|');
const bucket = (name, d) => { const done = d.filter((x) => x.back); out.push(`| ${name} | ${d.length} | ${d.length ? med(d.map((x) => (x.low - x.peak) / D1)).toFixed(0) : '—'} | ${done.length ? med(done.map((x) => (x.back - x.peak) / D1)).toFixed(0) : '—'} | ${d.length ? Math.max(...d.map((x) => ((x.back || last.T) - x.peak) / D1)).toFixed(0) : '—'} |`); };
for (const [name, a, b] of [['10 to 15%', .10, .15], ['15 to 20%', .15, .20], ['20 to 30%', .20, .30], ['30% or more', .30, 9]]) bucket(name, dds.filter((x) => x.depth >= a && x.depth < b));
bucket('**Total**', dds);

out.push('', '## What came after a sharp fall (measured from the bar it first reached 15%)', '', '| Date | Fall (deepest) | 30 days later | 90 days later |', '|---|---|---|---|');
for (const f of falls) { const a = after(f.i, 30), b = after(f.i, 90); out.push(`| ${iso(f.T)} | ${pc(f.move)} | ${a == null ? 'not yet' : pc(a)} | ${b == null ? 'not yet' : pc(b)} |`); }
const s30 = falls.map((f) => after(f.i, 30)).filter((x) => x != null), s90 = falls.map((f) => after(f.i, 90)).filter((x) => x != null);
out.push(`| **Total (${falls.length})** | **middle ${pc(med(falls.map((f) => f.move)))}** | **${s30.filter((x) => x > 0).length} of ${s30.length} higher, middle ${pc(med(s30))}** | **${s90.filter((x) => x > 0).length} of ${s90.length} higher, middle ${pc(med(s90))}** |`);
const any = (d) => { const v = []; for (let i = 0; i < curve.length; i += 6) { const a = after(i, d); if (a != null) v.push(a); } return `${(100 * v.filter((x) => x > 0).length / v.length).toFixed(0)}% higher, middle ${pc(med(v))}`; };
out.push('', `Any ordinary day, for comparison: 30 days later ${any(30)}; 90 days later ${any(90)}.`);

// check against the live account
const recent = curve.filter((c) => c.T >= Date.UTC(2026, 10, 14) / 1000), top = recent.reduce((a, c) => (c.e > a.e ? c : a));
const sides = trades.reduce((a, t) => { a[t.dir === 1 ? 'long' : 'short']++; return a; }, { long: 0, short: 0 });
out.push('', '## Check against live', '', `Backtest high since Nov 14: ${new Date(top.T * 1000).toISOString().slice(0, 16)} UTC, open profit ${(top.o * 100).toFixed(0)}% of account; now ${pc(last.e / top.e - 1)} from it, open ${(last.o * 100).toFixed(0)}% (last bar ${new Date(last.T * 1000).toISOString().slice(0, 16)}). Live: Nov 21 05:00, open 31%, now −17%.`,
  `Trades: ${trades.length} (${sides.long} long, ${sides.short} short). Largest fall from a high, 4h marks: ${pc(-Math.max(...dds.map((x) => x.depth)))}.`);
// data for the visual report (build-report.js)
const btcAt = (T) => { let v = null; for (const r of btc) { if (r[0] + 14400 > T) break; v = r[4]; } return v; };
const btcEnd = new Map(); for (const r of btc) btcEnd.set(iso(r[0] + 14399), r[4]);   // last close of each UTC day
{ let start = 1000, ath = 1000, i = 0, btcPrev = btcAt(START);
  for (const x of months) {
    let hiM = start, loM = start, dip = 0, run = 0, low = 0, T = 0;
    for (; i < curve.length && yr(curve[i].T) === x.y && mo(curve[i].T) === x.m; i++) { const c = curve[i]; T = c.T; hiM = Math.max(hiM, c.e); loM = Math.min(loM, c.e); ath = Math.max(ath, c.e); dip = Math.min(dip, c.e / hiM - 1); run = Math.max(run, c.e / loM - 1); low = Math.min(low, c.e / ath - 1); start = c.e; }
    const done = trades.filter((t) => t.why !== 'open' && yr(t.tExit) === x.y && mo(t.tExit) === x.m), b = btcAt(T);
    Object.assign(x, { dip, run, low, falls: falls.filter((f) => yr(f.T) === x.y && mo(f.T) === x.m).length, rises: rises.filter((f) => yr(f.T) === x.y && mo(f.T) === x.m).length,
      n: done.length, wins: done.filter((t) => t.R > 0).length, R: done.reduce((a, t) => a + t.R, 0), btc: b / btcPrev - 1 });
    btcPrev = b;
  } }
// 2026 close up: daily account value (1 Jan = 100) and BTC, the last six weeks, and the same dates as the live ledger
const Y26 = Date.UTC(2026, 0, 1) / 1000, base26 = [...curve].reverse().find((c) => c.T <= Y26).e;
const acc = new Map(); for (const c of curve) if (c.T > Y26) acc.set(iso(c.T - 1), c.e / base26 * 100);
const daily26 = [...acc].map(([d, v]) => [d, v, btcEnd.get(d)]);
const eqAt = (T) => [...curve].reverse().find((c) => c.T <= T).e;
let lastMonday = Math.floor((last.T - 1) / D1) * D1; while (new Date(lastMonday * 1000).getUTCDay() !== 1) lastMonday -= D1;
const weeks26 = []; for (let a = lastMonday - 5 * 7 * D1; a <= lastMonday; a += 7 * D1) {
  const z = Math.min(a + 7 * D1, last.T), done = trades.filter((t) => t.why !== 'open' && t.tExit > a && t.tExit <= z);
  weeks26.push({ from: iso(a), partial: z < a + 7 * D1, r: eqAt(z) / eqAt(a) - 1, btc: btcAt(z) / btcAt(a) - 1, n: done.length, R: done.reduce((s, t) => s + t.R, 0) });
}
// like for like: only trades ENTERED after that bot went live (first live entry Oct 24 16:00; T-CORE live from Nov 7)
const liveFrom = { bbcore: Date.UTC(2026, 9, 24, 16) / 1000, icore: Date.UTC(2026, 9, 24, 16) / 1000, tcore: Date.UTC(2026, 10, 7) / 1000 };
const btLive = BOTS.map((b) => { const d = trades.filter((t) => t.bot === b && t.why !== 'open' && t.t >= liveFrom[b]); return { bot: b, n: d.length, wins: d.filter((t) => t.R > 0).length, R: d.reduce((s, t) => s + t.R, 0) }; });
const day = new Map(); let top0 = 0;
for (const c of curve) { top0 = Math.max(top0, c.e); const k = iso(c.T), d = c.e / top0 - 1; if (!day.has(k) || d < day.get(k)) day.set(k, d); }
const anyN = (d) => { const v = []; for (let i = 0; i < curve.length; i += 6) { const a = after(i, d); if (a != null) v.push(a); } return { up: v.filter((x) => x > 0).length / v.length, med: med(v) }; };
fs.writeFileSync(path.join(__dirname, 'data.json'), JSON.stringify({
  end: iso(last.T), under: [...day], months, years: YEARS,
  cal: MON.map((name, m) => { const r = full.filter((x) => x.m === m).map((x) => x.r); return { name, n: r.length, up: r.filter((x) => x > 0).length, med: med(r), worst: Math.min(...r), best: Math.max(...r), falls: falls.filter((x) => mo(x.T) === m).length, rises: rises.filter((x) => mo(x.T) === m).length }; }),
  perYear: YEARS.map((y) => ({ y, falls: falls.filter((x) => yr(x.T) === y).length, rises: rises.filter((x) => yr(x.T) === y).length, deepest: Math.max(...dds.filter((x) => yr(x.peak) === y).map((x) => x.depth)) })),
  dds: dds.map((x) => ({ peak: iso(x.peak), depth: x.depth, toLow: (x.low - x.peak) / D1, toHigh: x.back ? (x.back - x.peak) / D1 : null, len: ((x.back || last.T) - x.peak) / D1 })),
  falls: falls.map((f) => ({ date: iso(f.T), move: f.move, a30: after(f.i, 30), a90: after(f.i, 90) })), rises: rises.length,
  riseList: rises.map((f) => ({ date: iso(f.T), move: f.move })), daily26, weeks26, btLive,
  any30: anyN(30), any90: anyN(90), shuffle: beat / N,
  live: { simFall: last.e / top.e - 1, simPeakOpen: top.o, simOpen: last.o }, trades: trades.length, sides,
}));
fs.writeFileSync(path.join(__dirname, 'results.md'), out.join('\n') + '\n');
console.log(out.join('\n'));
