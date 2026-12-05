// backtest-report-data-v3.mjs - numbers for the public pages from the bots' OWN code (bot-tester runs saved by tricore-run.js):
// BB-CORE, I-CORE, T-CORE with the VPS settings (shared sizing, quarterly rebalance, 2.5% risk, no dollar cap). The pool's value every 4 hours
// (open trades at their price) gives the percent moves; an investor's ₱1,000 follows them; 20% fee on new profit above the best level, every month.
//   node scripts/tricore-run.js main|low|half    first, then this is imported by backtest-report-v2.mjs and landing-data-v3.mjs
import { readFileSync } from 'node:fs';
const load = (v) => JSON.parse(readFileSync(new URL(`../bot-tester/out/public/${v}.json`, import.meta.url), 'utf8'));
export const RUNS = { 0.025: load('main'), 0.01: load('low'), 0.005: load('half') };
const MAIN = RUNS[0.025];
export const RISK = 0.025, FEE = 0.2, Y0 = 2020, Y1 = new Date((MAIN.to - 1) * 1000).getUTCFullYear(), START = 1000;
export const WEIGHTS = [0.5, 0.25, 0.25], BOTS = ['bbcore', 'icore', 'tcore'];
export const END = MAIN.to, FIRST = Math.min(...MAIN.trades.map((t) => t.t)), COINS = new Set(MAIN.coins);
const jan1 = (y) => Date.UTC(y, 0, 1) / 1000, mStart = (y, m) => Date.UTC(y, m, 1) / 1000;
export const at = (pts, t) => { let lo = 0, hi = pts.length - 1; if (t < pts[0][0]) return pts[0][1]; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (pts[m][0] <= t) lo = m; else hi = m - 1; } return pts[lo][1]; };
// a reading taken at 00:00 closes the month before it: shift it back one second
const SERIES = Object.fromEntries(Object.entries(RUNS).map(([k, r]) => [k, r.equity.map((e) => [e[0] - 1, e[1]])]));

export function run({ from = jan1(Y0), end = END, risk = RISK, fee = true, start = START } = {}) {
  const S = SERIES[risk], base = at(S, from - 1), pts = [[from, start]], fees = [];
  let v = start, prev = base, hwm = start;
  for (let i = 0; i < S.length; i++) {
    const [t, e] = S[i];
    if (t < from || t >= end) continue;
    v *= e / prev; prev = e;
    pts.push([t, v]);
    const next = S[i + 1], monthEnd = !next || next[0] >= end || new Date(next[0] * 1000).getUTCMonth() !== new Date(t * 1000).getUTCMonth();
    if (fee && monthEnd && v > hwm) { const f = FEE * (v - hwm); v -= f; hwm = v; fees.push([t, f]); pts.push([t, v]); }
  }
  const closed = RUNS[risk].trades.filter((t) => t.tExit >= from && t.tExit < end);
  return { pts, fees, from, end, closed };
}
export function monthTable(r) {
  const out = [];
  for (let y = Y0, m = 0; ; m++) {
    if (m > 11) { m = 0; y++; }
    const a = mStart(y, m), b = mStart(y, m + 1);
    if (a >= r.end) break;
    const s = at(r.pts, a - 1), e = at(r.pts, Math.min(b, r.end) - 1);
    let pk = s, dd = 0; for (const [t, v] of r.pts) if (t >= a && t < b) { pk = Math.max(pk, v); dd = Math.max(dd, 1 - v / pk); }
    const T = r.closed.filter((t) => t.tExit >= a && t.tExit < b);
    out.push({ y, m, start: s, end: e, fee: r.fees.filter(([t]) => t >= a && t < b).reduce((q, x) => q + x[1], 0), n: T.length, wins: T.filter((t) => t.R > 0).length, ret: e / s - 1, profit: e - s, dd, partial: b > r.end });
  }
  return out;
}
export function underwater(pts) { let pk = -Infinity, dd = 0, peakAt = null, ddPeak = null, ddAt = null; const u = [];
  for (const [t, v] of pts) { if (v > pk) { pk = v; peakAt = t; } const d = 1 - v / pk; u.push([t, d]); if (d > dd) { dd = d; ddPeak = peakAt; ddAt = t; } }
  return { dd, ddPeak, ddAt, u }; }

export function build() {
  const all = run(), nofee = run({ fee: false });
  const months = monthTable(all), monthsNoFee = monthTable(nofee), uw = underwater(all.pts);
  const years = [];
  for (let y = Y0; y <= Y1; y++) {
    const a = jan1(y), b = jan1(y + 1), s = at(all.pts, a - 1), e = at(all.pts, Math.min(b, END) - 1), ms = months.filter((m) => m.y === y);
    years.push({ y, start: s, end: e, ret: e / s - 1, fee: all.fees.filter(([t]) => t >= a && t < b).reduce((q, x) => q + x[1], 0), profit: e - s, n: all.closed.filter((t) => t.tExit >= a && t.tExit < b).length,
      green: ms.filter((m) => m.ret > 0).length, red: ms.filter((m) => m.ret <= 0).length, months: ms, partial: y === Y1 && END < jan1(Y1 + 1), first: y === Y0 });
  }
  const fresh = years.map(({ y }) => ({ y, end: run({ from: jan1(y), end: Math.min(jan1(y + 1), END) }).pts.at(-1)[1] }));
  const riskRows = [0.025, 0.01, 0.005].map((rk) => { const r = run({ risk: rk }), ms = monthTable(r), u = underwater(r.pts);
    return { risk: rk, final: r.pts.at(-1)[1], dd: u.dd, worstMonth: Math.min(...ms.map((m) => m.ret)), green: ms.filter((m) => m.ret > 0).length, months: ms.length,
      yearsUp: years.filter(({ y }) => at(r.pts, Math.min(jan1(y + 1), END) - 1) > at(r.pts, jan1(y) - 1)).length }; });
  const closed = [...all.closed].sort((a, b) => a.tExit - b.tExit);
  let streak = 0, maxLoss = 0; for (const t of closed) { if (t.R <= 0) { streak++; maxLoss = Math.max(maxLoss, streak); } else streak = 0; }
  const stat = { n: closed.length, wins: closed.filter((t) => t.R > 0).length, maxLoss };
  // what each strategy added to the pool in each year: its closed profit, as a percent of the pool's size when the year began
  const E = MAIN.equity, poolAt = (t) => at(SERIES[0.025], t - 1);
  const contrib = years.map(({ y, partial }) => ({ y, partial, r: BOTS.map((b) => MAIN.trades.filter((t) => t.bot === b && t.tExit >= jan1(y) && t.tExit < jan1(y + 1)).reduce((q, t) => q + t.usd, 0) / poolAt(jan1(y))) }));
  return { all, nofee, months, monthsNoFee, uw, years, fresh, riskRows, stat, contrib };
}

if (process.argv[1] && process.argv[1].endsWith('backtest-report-data-v3.mjs')) {
  const d = build();
  console.log('halted', JSON.stringify(MAIN.halted), 'closed', d.stat.n, 'wins', d.stat.wins, 'max losing run', d.stat.maxLoss);
  console.log('final after fee', Math.round(d.all.pts.at(-1)[1]), 'before', Math.round(d.nofee.pts.at(-1)[1]), 'drop', d.uw.dd.toFixed(3));
  for (const y of d.years) console.log(y.y, Math.round(y.end), (y.ret * 100).toFixed(0) + '%', 'fresh', Math.round(d.fresh.find((f) => f.y === y.y).end), `${y.green}/${y.red}`);
  for (const r of d.riskRows) console.log('risk', r.risk, Math.round(r.final), r.dd.toFixed(3), r.worstMonth.toFixed(3), `${r.green}/${r.months}`, r.yearsUp);
  console.log(JSON.stringify(d.contrib));
}
