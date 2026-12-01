// How much of the backtest is realistic: the evidence (live coins vs typical coins), a replay of the same history with a smaller
// edge, and block-bootstrap probabilities for the years ahead. Reads the no-cap runs in out/ and ../coin-fit-nov27/results.json.
//   const R = require('./realism.js')          (report.js)
//   node realism.js                            prints the checks
'use strict';
const fs = require('fs'), path = require('path');
const LIB = require('../../candles/candles.js');
const OUT = path.join(__dirname, 'out'), TESTER = path.join(__dirname, '..', '..', 'bot-tester');
const load = (n) => JSON.parse(fs.readFileSync(path.join(OUT, n + '.json'), 'utf8'));
const PHP = 58, START = 30000, DAY = 86400, BASE_SLIP = 0.0002;
const W = { bbcore: 0.5, icore: 0.25, tcore: 0.25 }, FIT = { bbcore: 'bb4', icore: 'ic', tcore: 'tc' };
const tier = (u) => (u >= 1000 ? 0.015 : u >= 500 ? 0.02 : 0.025);
const tau = (peakUsd) => Object.keys(W).reduce((s, b) => s + W[b] * tier(W[b] * peakUsd), 0);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

// ---- 1) evidence: average result per trade on the live coins vs on the other tradable coins (same rules, 2020 to Nov 24 2026)
const fit = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'coin-fit-nov27', 'results.json'), 'utf8'));
const evidence = {};
for (const b in W) {
  const S = fit.strats[FIT[b]], live = new Set(fit.meta.live[FIT[b]]), pick = new Set(fit.meta.pickable);
  const C = Object.entries(S.coins), L = C.filter(([c]) => live.has(c)).map((x) => x[1]), O = C.filter(([c]) => pick.has(c) && !live.has(c)).map((x) => x[1]);
  const per = (a) => a.reduce((s, c) => s + c.R, 0) / a.reduce((s, c) => s + c.trades, 0);
  evidence[b] = { liveN: L.length, liveR: per(L), liveTrades: L.reduce((s, c) => s + c.trades, 0), otherN: O.length, otherR: per(O), otherTrades: O.reduce((s, c) => s + c.trades, 0), otherUp: O.filter((c) => c.R > 0).length, keep: per(O) / per(L) };
}

// ---- 2) the daily return series: the continuous no-cap run with fixed slippage, divided by the risk it was using that day
const flat = load('nocap-flat_2020-01-01_2026-11-30');
function daily(run) {
  const days = [];
  let peak = run.equity[0][1], prev = run.equity[0][1], prevTau = tau(peak);
  const pts = [...run.equity, [run.to + 1, run.endUsd]];
  for (let i = 1; i < pts.length; i++) {
    const [t, v] = pts[i];
    peak = Math.max(peak, v);
    if (t % DAY === 0 || i === pts.length - 1) { days.push({ t, x: (v / prev - 1) / prevTau }); prev = v; prevTau = tau(peak); }
  }
  return days;
}
const days = daily(flat), mx = mean(days.map((d) => d.x));
// share of the average daily result each case keeps (bots weighted by what they earned)
const earned = {}; for (const b in W) earned[b] = W[b] * flat.trades.filter((t) => t.bot === b).reduce((s, t) => s + t.R, 0);
const keepAll = (f) => Object.keys(W).reduce((s, b) => s + earned[b] * f(evidence[b].keep), 0) / Object.values(earned).reduce((a, b) => a + b, 0);
const CASES = [
  { id: 'back', name: 'Best case: the past repeats', short: 'Backtest', K: 1 },
  { id: 'good', name: 'Good case: halfway down', short: 'Good', K: keepAll((k) => (1 + k) / 2) },
  { id: 'plan', name: 'Planning case: like a typical coin', short: 'Planning', K: keepAll((k) => k) },
  { id: 'none', name: 'Bad case: the edge is gone', short: 'No edge', K: 0 },
];
const CASE = Object.fromEntries(CASES.map((c) => [c.id, c]));

// ---- 3) order size: MEXC volume against Binance volume, and how slippage grows with the account
const specs = JSON.parse(fs.readFileSync(path.join(TESTER, 'specs.json'), 'utf8')).contracts;
const liq = [];
for (const coin of [...new Set(flat.trades.map((t) => t.coin))]) {
  const f = path.join(TESTER, 'data', 'mexc-4h', coin + '.json');
  if (!fs.existsSync(f)) continue;
  const bin = new Map(LIB.load(coin, '4h').map((r) => [r[0], r]));
  let m = 0, b = 0, n = 0, last = 0;
  for (const r of JSON.parse(fs.readFileSync(f, 'utf8'))) { const q = bin.get(r[0]); if (!q) continue; m += +r[5] * +specs[coin].contractSize * +r[4]; b += q[5] * q[4]; n++; last = r[0]; }
  // Binance dollars a day and daily volatility over the last 90 days
  const recent = LIB.load(coin, '4h').filter((r) => r[0] > last - 90 * DAY), by = new Map();
  for (const r of recent) { const d = Math.floor(r[0] / DAY), x = by.get(d) || { usd: 0, c: 0 }; x.usd += r[5] * r[4]; x.c = r[4]; by.set(d, x); }
  const D = [...by.values()], ret = D.slice(1).map((x, i) => Math.log(x.c / D[i].c)), mu = mean(ret);
  const vol = Math.sqrt(ret.reduce((s, r) => s + (r - mu) ** 2, 0) / (ret.length - 1)), adv = mean(D.map((x) => x.usd)), ratio = Math.min(1, m / b);
  liq.push({ coin, ratio, adv, vol, candles: n, kappa: vol / Math.sqrt(adv * ratio) });
}
const KAPPA = median(liq.map((l) => l.kappa));
// orders per day and their size against the account, from the run itself (since 2022, when the risk step is 1.5%)
const since = Date.UTC(2022, 0, 1) / 1000, eqAt = (t) => { let lo = 0, hi = flat.equity.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (flat.equity[m][0] <= t) lo = m; else hi = m - 1; } return flat.equity[lo][1]; };
const fills = flat.trades.filter((t) => t.t >= since).map((t) => (t.vol * +specs[t.coin].contractSize * t.entry) / eqAt(t.t));
const QRATIO = mean(fills), FILLS = (2 * fills.length) / ((flat.to - since) / DAY);
const extraCost = (eq, tNow) => { const q = QRATIO * (tNow / 0.015), s = Math.max(BASE_SLIP, KAPPA * Math.sqrt(q * eq)); return FILLS * q * (s - BASE_SLIP); };

// ---- 4) replay a list of daily returns with a given share of the edge; account in dollars, risk steps by the highest balance
function replay(xs, K, startPhp = START) {
  let eq = startPhp / PHP, peak = eq;
  return xs.map((x) => { const T = tau(peak); eq *= Math.max(0.01, 1 + T * (x - mx * (1 - K)) - extraCost(eq, T)); peak = Math.max(peak, eq); return eq * PHP; });
}
const path_ = (from, to, K) => { const sel = days.filter((d) => d.t > from && d.t <= to + 1), v = replay(sel.map((d) => d.x), K); return [[from, START], ...sel.map((d, i) => [d.t, v[i]])]; };
const history = (K, year) => (year ? path_(Date.UTC(year, 0, 1) / 1000, year === 2026 ? flat.to : Date.UTC(year + 1, 0, 1) / 1000, K) : path_(flat.from, flat.to, K));

// ---- 5) probabilities: blocks of consecutive days drawn at random from 2020-2026
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function bootstrap(K, { years = 3, paths = 20000, block = 30, seed = 20261201 } = {}) {
  const rand = rng(seed), n = days.length, X = days.map((d) => d.x - mx * (1 - K)), H = [1, 2, 3].filter((y) => y <= years);
  const end = H.map(() => new Float64Array(paths)), fallen = H.map(() => new Float64Array(paths));
  const monthly = Array.from({ length: years * 12 + 1 }, () => new Float64Array(paths));
  for (let p = 0; p < paths; p++) {
    let eq = START / PHP, peak = eq, hi = eq, dd = 0, at = 0, left = 0, h = 0;
    monthly[0][p] = START;
    for (let d = 1; d <= years * 365; d++) {
      if (!left) { at = Math.floor(rand() * n); left = block; }
      const T = tau(peak); eq *= Math.max(0.01, 1 + T * X[at] - extraCost(eq, T)); at = (at + 1) % n; left--;
      if (eq > peak) peak = eq; if (eq > hi) hi = eq; else dd = Math.max(dd, 1 - eq / hi);
      if (d % 365 === 0) { end[h][p] = eq * PHP; fallen[h][p] = dd; h++; }
      const m = (d * 12) / 365; if (Math.floor(m) !== Math.floor(((d - 1) * 12) / 365)) monthly[Math.floor(m)][p] = eq * PHP;
    }
  }
  const q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))], sorted = (a) => Float64Array.from(a).sort(), share = (a, f) => a.reduce((s, v) => s + (f(v) ? 1 : 0), 0) / a.length;
  return {
    horizons: H.map((y, i) => { const s = sorted(end[i]), f = sorted(fallen[i]); return { years: y, p5: q(s, 0.05), p25: q(s, 0.25), p50: q(s, 0.5), p75: q(s, 0.75), p95: q(s, 0.95), lose: share(s, (v) => v < START), half: share(s, (v) => v < START / 2), x2: share(s, (v) => v >= 2 * START), x5: share(s, (v) => v >= 5 * START), x10: share(s, (v) => v >= 10 * START), dd30: share(f, (v) => v >= 0.3), dd50: share(f, (v) => v >= 0.5), dd70: share(f, (v) => v >= 0.7), ddMid: q(f, 0.5) }; }),
    fan: monthly.map((a) => { const s = sorted(a); return [q(s, 0.05), q(s, 0.25), q(s, 0.5), q(s, 0.75), q(s, 0.95)]; }),
  };
}

// ---- 6) trade statistics per bot, from the main no-cap run
function tradeStats(run) {
  const stat = (T) => { const R = T.map((t) => t.R), win = R.filter((r) => r > 0), loss = R.filter((r) => r <= 0), tot = R.reduce((a, b) => a + b, 0), top = [...R].sort((a, b) => b - a).slice(0, Math.ceil(R.length * 0.05)).reduce((a, b) => a + b, 0);
    let s = 0, worst = 0; for (const t of [...T].sort((a, b) => a.tExit - b.tExit)) { s = t.R > 0 ? 0 : s + 1; worst = Math.max(worst, s); }
    return { n: R.length, win: win.length / R.length, avgWin: mean(win), avgLoss: mean(loss), avg: mean(R), mid: median(R), top, tot, streak: worst }; };
  return { ...Object.fromEntries(Object.keys(W).map((b) => [b, stat(run.trades.filter((t) => t.bot === b))])), all: stat(run.trades) };
}

module.exports = { CASES, CASE, evidence, days, mx, liq, KAPPA, QRATIO, FILLS, history, replay, bootstrap, tradeStats, W, START, PHP };

if (require.main === module) {
  console.log('evidence', evidence);
  console.log('cases', CASES.map((c) => `${c.short} keeps ${(100 * c.K).toFixed(0)}%`).join(', '));
  console.log('liquidity (MEXC / Binance volume)', liq.map((l) => `${l.coin} ${l.ratio.toFixed(2)} (${l.candles} candles)`).join(', '), '| orders/day', FILLS.toFixed(1), 'order/account', QRATIO.toFixed(3));
  console.log('mean daily x', mx.toFixed(4), 'from trades', (Object.values(earned).reduce((a, b) => a + b, 0) / days.length).toFixed(4), 'days', days.length);
  const e = load('nocap_2020-01-01_2026-11-30');
  console.log('check compounded: replay', Math.round(history(1).at(-1)[1]), 'engine', Math.round(e.endUsd * PHP));
  for (let y = 2020; y <= 2026; y++) { const r = load(`nocap_${y}-01-01_${y === 2026 ? '2026-11-30' : y + 1 + '-01-01'}`); console.log('check', y, 'replay', Math.round(history(1, y).at(-1)[1]), 'engine', Math.round(r.endUsd * PHP), '| planning', Math.round(history(CASE.plan.K, y).at(-1)[1]), 'good', Math.round(history(CASE.good.K, y).at(-1)[1])); }
  for (const c of CASES) { console.time(c.id); const b = bootstrap(c.K); console.timeEnd(c.id); console.log(c.short, b.horizons.map((h) => `${h.years}y p5 ${Math.round(h.p5)} p50 ${Math.round(h.p50)} p95 ${Math.round(h.p95)} lose ${(100 * h.lose).toFixed(0)}% dd50 ${(100 * h.dd50).toFixed(0)}%`).join(' | ')); }
  for (const block of [10, 90]) console.log('block', block, bootstrap(CASE.plan.K, { block }).horizons.map((h) => `${h.years}y p50 ${Math.round(h.p50)} lose ${(100 * h.lose).toFixed(0)}%`).join(' | '));
}
