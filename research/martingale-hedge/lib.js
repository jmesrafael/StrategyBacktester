// lib.js: engine for the martingale / zone-recovery hedge study (see PLAN.md). New-idea engine, not the live bots.
// Point-in-time: decide on a CLOSED 15m bar, enter at the next 15m open; 1h/4h = last bar closed by then;
// swing pivots usable k bars after the pivot. Fills walk the 5m path (O-L-H-C green, O-H-L-C red, or adverse-first).
'use strict';
const fs = require('fs'), path = require('path');
const I = require('../strat-hunt-nov6/ind.js');
const CL = require('../../candles/candles.js');

const FEE = 0.0005, SLIP = 0.0002;
const SEL = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LINK'];
const HOLD = ['AVAX', 'DOT', 'LTC', 'NEAR'];
const OOS_FROM = Date.parse('2024-01-01') / 1000;
const SWING_K = 5;
// signal / filter timeframes in seconds (names m15, h1, h4 below mean signal, HTF1, HTF2)
const TFS = { m15: [900, 3600, 14400], h1: [3600, 14400, 86400], h4: [14400, 43200, 86400] };
const TF = process.env.TF || 'm15';
const [S0, S1, S2] = TFS[TF];

function agg(t, o, h, l, c, v, sec) {
  const T = [], O = [], H = [], L = [], C = [], V = [], S = [], E = [];
  for (let j = 0; j < t.length; j++) {
    const g = Math.floor(t[j] / sec) * sec;
    if (!T.length || T[T.length - 1] !== g) { T.push(g); O.push(o[j]); H.push(h[j]); L.push(l[j]); C.push(c[j]); V.push(v[j]); S.push(j); E.push(j + 1); }
    else { const k = T.length - 1; if (h[j] > H[k]) H[k] = h[j]; if (l[j] < L[k]) L[k] = l[j]; C[k] = c[j]; V[k] += v[j]; E[k] = j + 1; }
  }
  const f = (a) => Float64Array.from(a);
  return { T: f(T), O: f(O), H: f(H), L: f(L), C: f(C), V: f(V), S: Int32Array.from(S), E: Int32Array.from(E), n: T.length, sec };
}
// index of the last HTF bar closed by time ct, for each lower-TF close time
function mapClosed(closeTimes, htf) {
  const m = new Int32Array(closeTimes.length).fill(-1); let p = -1;
  for (let i = 0; i < closeTimes.length; i++) { while (p + 1 < htf.n && htf.T[p + 1] + htf.sec <= closeTimes[i]) p++; m[i] = p; }
  return m;
}
function pivots(H, L, k) { // last confirmed swing high/low known at each bar
  const n = H.length, sh = new Float64Array(n).fill(NaN), sl = new Float64Array(n).fill(NaN);
  let lh = NaN, ll = NaN;
  for (let i = 0; i < n; i++) {
    const j = i - k; // pivot candidate confirmed now
    if (j >= k) {
      let isH = true, isL = true;
      for (let q = j - k; q <= j + k; q++) {
        if (q === j) continue;
        if (q < j ? H[q] >= H[j] : H[q] > H[j]) isH = false;
        if (q < j ? L[q] <= L[j] : L[q] < L[j]) isL = false;
      }
      if (isH) lh = H[j]; if (isL) ll = L[j];
    }
    sh[i] = lh; sl[i] = ll;
  }
  return { sh, sl };
}

const cache = new Map();
function readRows(coin) { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', `${coin}-5m.json`))); }
function load(coin, rowsIn) {
  if (!rowsIn && cache.has(coin)) return cache.get(coin);
  const rows = rowsIn || readRows(coin);
  const t = Float64Array.from(rows, (r) => r[0]), o = Float64Array.from(rows, (r) => r[1]), h = Float64Array.from(rows, (r) => r[2]),
    l = Float64Array.from(rows, (r) => r[3]), c = Float64Array.from(rows, (r) => r[4]), v = Float64Array.from(rows, (r) => r[5]);
  const m15 = agg(t, o, h, l, c, v, S0), h1 = agg(t, o, h, l, c, v, S1), h4 = agg(t, o, h, l, c, v, S2);
  const ct15 = Float64Array.from(m15.T, (x) => x + S0);
  const i1 = mapClosed(ct15, h1), i4 = mapClosed(ct15, h4);
  // 15m features
  const rsi = I.rsi(m15.C, 14), atr = I.atr(m15.H, m15.L, m15.C, 14);
  const mid = I.sma(m15.C, 20), sd = I.stdev(m15.C, 20);
  const bbUp = mid.map((x, i) => x + 2 * sd[i]), bbLo = mid.map((x, i) => x - 2 * sd[i]);
  const bbw = mid.map((x, i) => (4 * sd[i]) / x), bbwMean = I.sma(bbw, 200), volMean = I.sma(m15.V, 20);
  const { sh, sl } = pivots(m15.H, m15.L, SWING_K);
  // HTF features
  const e1 = I.ema(h1.C, 200), e4 = I.ema(h4.C, 200);
  const ten = I.midHL(h4.H, h4.L, 9), kij = I.midHL(h4.H, h4.L, 26), sbR = I.midHL(h4.H, h4.L, 52);
  const saR = ten.map((x, i) => (x + kij[i]) / 2), sa = I.shift(saR, 26), sb = I.shift(sbR, 26);
  const n = m15.n, F = { c1: new Float64Array(n).fill(NaN), e1: new Float64Array(n).fill(NaN), c4: new Float64Array(n).fill(NaN), e4: new Float64Array(n).fill(NaN), top: new Float64Array(n).fill(NaN), bot: new Float64Array(n).fill(NaN) };
  for (let i = 0; i < n; i++) {
    if (i1[i] >= 0) { F.c1[i] = h1.C[i1[i]]; F.e1[i] = e1[i1[i]]; }
    if (i4[i] >= 0) { const j = i4[i]; F.c4[i] = h4.C[j]; F.e4[i] = e4[j]; F.top[i] = Math.max(sa[j], sb[j]); F.bot[i] = Math.min(sa[j], sb[j]); }
  }
  // 5m -> 15m index (to resume scanning after a basket closes)
  const g15 = new Int32Array(t.length); for (let i = 0; i < n; i++) for (let j = m15.S[i]; j < m15.E[i]; j++) g15[j] = i;
  let fund = []; try { fund = CL.funding(coin); } catch { }
  const ctx = { coin, t, o, h, l, c, n5: t.length, m15, rsi, atr, bbUp, bbLo, bbw, bbwMean, volMean, sh, sl, F, g15,
    fT: Float64Array.from(fund, (r) => r[0]), fR: Float64Array.from(fund, (r) => r[1]), memo: new Map() };
  if (!rowsIn) cache.set(coin, ctx);
  return ctx;
}

// ---- signals: Int8Array over 15m bars (+1 long, -1 short) ---------------------------------------------
const ENTRIES = ['rsi', 'rsix', 'sweep', 'bo', 'bbrsi'];
const FILTERS = ['none', 'ema1h', 'ema4h', 'ichi4h', 'incloud4h', 'squeeze'];
function signal(ctx, entry, filter, vol, opt = {}) {
  const key = `${entry}|${filter}|${vol}|${opt.os || 30}|${opt.shift || 0}`;
  if (ctx.memo.has(key)) return ctx.memo.get(key);
  const { m15, rsi: r, sh, sl, bbUp, bbLo, bbw, bbwMean, volMean, F } = ctx, C = m15.C, H = m15.H, L = m15.L, V = m15.V;
  const os = opt.os || 30, ob = 100 - os, n = m15.n, out = new Int8Array(n);
  for (let i = 1; i < n; i++) {
    let d = 0;
    if (!(r[i] === r[i]) || !(r[i - 1] === r[i - 1])) continue;
    if (entry === 'rsi') d = r[i - 1] > os && r[i] <= os ? 1 : r[i - 1] < ob && r[i] >= ob ? -1 : 0;
    else if (entry === 'rsix') d = r[i - 1] <= os && r[i] > os ? 1 : r[i - 1] >= ob && r[i] < ob ? -1 : 0;
    else if (entry === 'sweep') d = L[i] < sl[i] && C[i] > sl[i] && r[i] < 40 ? 1 : H[i] > sh[i] && C[i] < sh[i] && r[i] > 60 ? -1 : 0;
    else if (entry === 'bo') d = C[i] > sh[i] && C[i - 1] <= sh[i] && r[i] > 55 ? 1 : C[i] < sl[i] && C[i - 1] >= sl[i] && r[i] < 45 ? -1 : 0;
    else if (entry === 'bbrsi') d = C[i] < bbLo[i] && r[i] <= os ? 1 : C[i] > bbUp[i] && r[i] >= ob ? -1 : 0;
    if (!d) continue;
    if (filter === 'ema1h') { if (!(d > 0 ? F.c1[i] > F.e1[i] : F.c1[i] < F.e1[i])) continue; }
    else if (filter === 'ema4h') { if (!(d > 0 ? F.c4[i] > F.e4[i] : F.c4[i] < F.e4[i])) continue; }
    else if (filter === 'ichi4h') { if (!(d > 0 ? F.c4[i] > F.top[i] : F.c4[i] < F.bot[i])) continue; }
    else if (filter === 'incloud4h') { if (!(F.c4[i] >= F.bot[i] && F.c4[i] <= F.top[i])) continue; }
    else if (filter === 'squeeze') { if (!(bbw[i] < bbwMean[i])) continue; }
    if (vol && !(V[i] > 1.5 * volMean[i])) continue;
    out[i] = d;
  }
  if (opt.shift) { const s = new Int8Array(n); for (let i = opt.shift; i < n; i++) s[i] = out[i - opt.shift]; ctx.memo.set(key, s); return s; }
  ctx.memo.set(key, out);
  return out;
}
function randomSignal(ctx, count, seed) {
  let a = seed | 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = ctx.m15.n, p = count / n, out = new Int8Array(n);
  for (let i = 300; i < n; i++) if (rnd() < p) out[i] = rnd() < 0.5 ? 1 : -1;
  return out;
}

// ---- the ladder plan: leg quantities (per $1 first-leg notional) and the planned worst-case loss (1R) -----------
// legs alternate dir, -dir, dir ... ; long legs open at U, short legs at D. TP of a long-side win = U+T, short-side = D-T.
function plan(dir, U, D, T, N, sizing, cm) {
  const fee = FEE * cm, slip = SLIP * cm, c = fee + slip;
  const lvl = (d) => (d > 0 ? U : D), fillOf = (d) => lvl(d) * (1 + slip * d);
  const P0 = lvl(dir), q = [1 / P0], dirs = [dir], fills = [fillOf(dir)];
  const G = q[0] * T; // basket target ($ per $1 first leg): what the first leg alone makes at its TP
  for (let k = 1; k < N; k++) {
    const d = dir * (k % 2 ? -1 : 1), f = fillOf(d);
    let qk;
    if (sizing === 'calc') {
      const tp = d > 0 ? U + T : D - T;
      let A = 0; for (let i = 0; i < k; i++) A += q[i] * dirs[i] * (tp - fills[i]) - fee * q[i] * fills[i] - c * tp * q[i];
      const B = d * (tp - f) - fee * f - c * tp;
      qk = Math.max((G - A) / B, q[k - 1]);
    } else qk = q[k - 1] * sizing;
    q.push(qk); dirs.push(d); fills.push(f);
  }
  const dS = dir * (N % 2 ? -1 : 1), Ls = lvl(dS) * (1 - slip * dS); // basket stop = where leg N+1 would open
  let pnl = 0, Q = 0; for (let i = 0; i < N; i++) { pnl += q[i] * dirs[i] * (Ls - fills[i]) - fee * q[i] * fills[i]; Q += q[i]; }
  pnl -= c * Ls * Q;
  return { q, dirs, G, R: -pnl, peakNotional: Q * P0 };
}

// ---- basket simulation -------------------------------------------------------------------------------
// P = { zMode:'atr'|'rng', z, tr, sizing: 1.5|2|'calc', N, cm (cost mult), order:'path'|'adverse', delay, maxBars5 }
function simCoin(ctx, sig, P, from = 0, to = Infinity) {
  const { m15, o, h, l, c, t, fT, fR } = ctx, cm = P.cm || 1, fee = FEE * cm, slip = SLIP * cm, cc = fee + slip;
  const out = [], delay = P.delay || 0;
  let fi = 0;
  for (let i = 0; i < m15.n - 1 - delay; i++) {
    const d0 = sig[i]; if (!d0) continue;
    if (m15.T[i] < from || m15.T[i] >= to) continue;
    const atr = ctx.atr[i]; if (!(atr > 0)) continue;
    let Z;
    if (P.zMode === 'rng') { const rg = ctx.sh[i] - ctx.sl[i]; Z = rg > 0 ? P.z * rg : 2 * atr; Z = Math.min(Math.max(Z, 0.5 * atr), 6 * atr); }
    else Z = P.z * atr;
    const e = i + 1 + delay, j0 = m15.S[e], P0 = o[j0];
    const U = d0 > 0 ? P0 : P0 + Z, D = d0 > 0 ? P0 - Z : P0, T = P.tr * Z;
    const pl = plan(d0, U, D, T, P.N, P.sizing, cm);
    // live state
    let k = 0, E = 0, K = 0, Q = 0, feesP = 0, fund = 0, peakQ = 0, exitP = 0, exitJ = -1, why = '';
    const log = P.log ? [] : null; let jNow = j0;
    const open = (px) => { if (log) log.push({ t: t[jNow], px, dir: pl.dirs[k], q: pl.q[k] }); const d = pl.dirs[k], q = pl.q[k], f = px * (1 + slip * d); E += q * d; K += q * d * f; Q += q; feesP += fee * q * f; k++; if (Q * f > peakQ) peakQ = Q * f; };
    const pnlAt = (p) => E * p - K - feesP - fund - cc * p * Q;
    const nextLvl = () => (pl.dirs[k] !== undefined ? pl.dirs[k] : d0 * (P.N % 2 ? -1 : 1)) > 0 ? U : D;
    const nextDir = () => (k < P.N ? pl.dirs[k] : d0 * (P.N % 2 ? -1 : 1));
    open(P0);
    while (fi < fT.length && fT[fi] < t[j0]) fi++;
    let prev = P0;
    for (let j = j0; j < ctx.n5; j++) {
      jNow = j;
      while (fi < fT.length && fT[fi] <= t[j]) { if (fT[fi] > t[j0]) fund += fR[fi] * E * o[j]; fi++; }
      const pts = j === j0 ? [o[j]] : [prev, o[j]];
      const adverseLow = P.order === 'adverse' ? E > 0 : c[j] >= o[j];
      if (adverseLow) pts.push(l[j], h[j], c[j]); else pts.push(h[j], l[j], c[j]);
      for (let s = 0; s + 1 < pts.length && exitJ < 0; s++) {
        let a = pts[s]; const b = pts[s + 1], gap = j !== j0 && s === 0;
        if (a === b) continue;
        const up = b > a;
        for (let guard = 0; guard < 20 && exitJ < 0; guard++) {
          const slope = E - cc * Q;
          // target price (net pnl == G)
          let tp = NaN; if (slope !== 0) tp = (pl.G + K + feesP + fund) / slope;
          if (pnlAt(a) >= pl.G) { exitP = a; exitJ = j; why = 'tp'; break; }
          const lv = nextLvl(), nd = nextDir();
          const cand = [];
          if (tp === tp && (up ? tp > a && tp <= b : tp < a && tp >= b) && (slope > 0) === up) cand.push([tp, 'tp']);
          if ((nd > 0 && up && lv > a && lv <= b) || (nd < 0 && !up && lv < a && lv >= b)) cand.push([lv, k < P.N ? 'leg' : 'stop']);
          if (!cand.length) break;
          cand.sort((x, y) => (up ? x[0] - y[0] : y[0] - x[0]));
          const [px, ev] = cand[0], fillPx = gap ? b : px;
          if (ev === 'tp') { exitP = fillPx; exitJ = j; why = 'tp'; break; }
          if (ev === 'stop') { exitP = fillPx; exitJ = j; why = 'stop'; break; }
          open(fillPx); a = fillPx;
          if (gap) break;
        }
      }
      if (exitJ >= 0) break;
      prev = c[j];
      if (P.maxBars5 && j - j0 >= P.maxBars5) { exitP = c[j]; exitJ = j; why = 'time'; break; }
      if (j === ctx.n5 - 1) { exitP = c[j]; exitJ = j; why = 'end'; }
    }
    const pnl = pnlAt(exitP);
    out.push({ coin: ctx.coin, t0: t[j0], t1: t[exitJ], dir: d0, legs: k, pnl, R: pl.R, r: pnl / pl.R, fund, why, peakQ, peakPlan: pl.peakNotional, Zp: Z / P0, ...(log ? { log, U, D, T, exitP, entry: P0 } : {}) });
    i = ctx.g15[exitJ]; // resume: next decision is the close of the 15m bar holding the exit (it closes after the exit)
    i--; // loop ++
    if (ctx.g15[exitJ] <= e) i = e; // never re-enter on the bar we came from
  }
  return out;
}

// ---- stats --------------------------------------------------------------------------------------------
const yearOf = (s) => new Date(s * 1000).getUTCFullYear();
function stats(bs) {
  const a = bs.slice().sort((x, y) => x.t1 - y.t1), n = a.length;
  if (!n) return { n: 0, avgR: 0, sumR: 0, pf: 0, win: 0, dd: 0, t: 0, ex3: 0, years: {}, legs: 0, stops: 0, worst: 0 };
  let s = 0, s2 = 0, gp = 0, gl = 0, w = 0, eq = 0, pk = 0, dd = 0, legs = 0, stops = 0, worst = 0; const years = {};
  for (const b of a) {
    s += b.r; s2 += b.r * b.r; if (b.r > 0) { gp += b.r; w++; } else gl -= b.r; eq += b.r; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq;
    legs += b.legs; if (b.why === 'stop') stops++; if (b.r < worst) worst = b.r; const y = yearOf(b.t1); years[y] = (years[y] || 0) + b.r;
  }
  const avg = s / n, sd = Math.sqrt(Math.max(s2 / n - avg * avg, 0));
  const top = a.map((b) => b.r).sort((x, y) => y - x).slice(0, 3).reduce((x, y) => x + y, 0);
  return { n, avgR: avg, sumR: s, pf: gl ? gp / gl : Infinity, win: w / n, dd, t: sd ? (avg / sd) * Math.sqrt(n) : 0, ex3: s - top, years, legs: legs / n, stops: stops / n, worst };
}
module.exports = { TF, readRows, FEE, SLIP, SEL, HOLD, OOS_FROM, ENTRIES, FILTERS, load, signal, randomSignal, plan, simCoin, stats, yearOf };
