#!/usr/bin/env node
// Sizing screen on the baseline trades of the real bots (bot-tester/out/winloss-2020). Rescaling approximation, NOT a bot run.
//   node research/short-size/screen/screen.js [validate|run]
//
// FROZEN before looking at any variant result (Dec 4, 2026):
//  Model   : every baseline trade kept (same entries/exits/R). Risk of trade i = q_i * min(CAP, 2.5% * weight_bot * E) * mult_i,
//            E = closed-trade total equity at entry (shared sizing uses total x weight), q_i = baseline riskUsd / baseline target
//            (keeps BB-CORE v4 ADX-half / x1.05 and contract rounding). mult applied AFTER the cap, as in run.js's sandbox patch.
//            2x costs: R2 = R + 1.4 * fees/riskUsd (fees ~0.05%/side, slip 0.02%/side => extra cost = 1.4 x fees).
//  Periods : A = entries 2020-01-01..2022-12-31, B = 2023-01-01..2026-11-30 20:00; each a fresh $1,000 (as run.js).
//  Features: BTC daily close vs its 200-day SMA, from the spliced BTC 4h library; daily bar = UTC day, known at day end;
//            the trade uses the last daily bar closed at or before its entry time (= signal candle close). Lag check: one day older.
//  Families and variants (15):
//    F1 side      : shorts x0.75, x0.5, x0.25, x0
//    F2 BTC-200d  : trades against BTC's 200-day side (long when BTC<SMA, short when BTC>SMA) x0.75, x0.5, x0
//    F3 side+BTC  : shorts x0.5 / x0 only when BTC > SMA200
//    F4 one bot   : shorts x0.5 on BB-CORE only / I-CORE only / T-CORE only
//    F5 risk cap  : $250, $1,000, none
//  Not screened (already REJECTED in TESTED-STRATEGIES.md): drawdown throttle, other bot shares, rebalance period, peak sizing.
//  Control : all trades x k (after the cap), k solved so the control's worst closed-equity fall equals the variant's.
//  Pick (A only, 1x and 2x costs): variant CAGR > control CAGR at equal fall in A at 1x AND 2x, and R/fall (weighted R, no compounding)
//            above base. Per family keep the one with the largest A money excess. Judge each kept one on B once, same tests.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..');
const C = require(path.join(ROOT, 'candles/candles.js'));
const W = { bbcore: 0.5, icore: 0.25, tcore: 0.25 }, PCT = 0.025, CAP = 500;
const sec = (s) => Math.floor(Date.parse(s.replace(' ', 'T') + 'Z') / 1000);

// ---- trades
const L = fs.readFileSync(path.join(ROOT, 'bot-tester/out/winloss-2020/trades.csv'), 'utf8').trim().split('\n'), H = L[0].split(',');
const T = L.slice(1).map((l) => { const a = l.split(','), o = {}; H.forEach((k, i) => (o[k] = a[i])); return {
  bot: o.bot, coin: o.coin, dir: +o.dir, sig: sec(o.sigTime), t: sec(o.t), tx: sec(o.tExit), R: +o.R, risk: +o.riskUsd, fees: +o.fees, usd: +o.usd }; });
T.forEach((x) => { x.R2 = x.R + 1.4 * x.fees / x.risk; });

// ---- BTC 200-day regime (point in time)
const btc = C.loadLong('BTC', '4h'), days = new Map();
for (const r of btc) { const d = Math.floor(r[0] / 86400); const v = days.get(d) || { n: 0 }; v.c = r[4]; v.n++; v.last = r[0]; days.set(d, v); }
const D = [...days.entries()].filter(([, v]) => v.n === 6).map(([d, v]) => ({ close: (d + 1) * 86400, c: v.c })).sort((a, b) => a.close - b.close);
let s = 0; D.forEach((x, i) => { s += x.c; if (i >= 200) s -= D[i - 200].c; x.sma = i >= 199 ? s / 200 : null; });
function btcAbove(t, lagDays = 0) {           // last daily bar closed at or before t (minus lag)
  let lo = 0, hi = D.length - 1, k = -1; const lim = t - lagDays * 86400;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (D[m].close <= lim) { k = m; lo = m + 1; } else hi = m - 1; }
  if (k < 0 || D[k].sma == null) return null;
  return D[k].c > D[k].sma;
}

// ---- simulator
const PA = [sec('2020-01-01 00:00'), sec('2023-01-01 00:00')], PB = [sec('2023-01-01 00:00'), sec('2026-11-30 20:01')];
function sim(trades, { mult = () => 1, cap = CAP, k = 1, cost2 = false, start = 1000, qOf = (x) => x.q } = {}) {
  const ev = [];
  trades.forEach((x, i) => { ev.push([x.t, 1, i]); ev.push([x.tx, 0, i]); });
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);              // exits before entries at the same time
  let E = start, peak = start, dd = 0, Rw = 0, Rpeak = 0, Rdd = 0; const risk = new Array(trades.length);
  for (const [, typ, i] of ev) {
    const x = trades[i];
    if (typ === 1) { const tgt = PCT * W[x.bot] * E; risk[i] = qOf(x, tgt) * (cap > 0 ? Math.min(cap, tgt) : tgt) * mult(x) * k; continue; }
    const R = cost2 ? x.R2 : x.R;
    E += R * risk[i]; peak = Math.max(peak, E); dd = Math.max(dd, 1 - E / peak);
    Rw += R * mult(x) * W[x.bot] * 4;                         // weighted R (BB-CORE trade = 2, I/T = 1), no compounding, no cap
    Rpeak = Math.max(Rpeak, Rw); Rdd = Math.max(Rdd, Rpeak - Rw);
  }
  return { end: E, dd, Rw, Rdd };
}
const yrs = (p) => (p[1] - p[0]) / (365.25 * 86400);
const cagr = (r, p) => Math.pow(r.end / 1000, 1 / yrs(p)) - 1;

// q_i from the full-history baseline (closed-equity reconstruction)
function fitQ() {
  const ev = []; T.forEach((x, i) => { ev.push([x.t, 1, i]); ev.push([x.tx, 0, i]); });
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let E = 1000;
  for (const [, typ, i] of ev) { const x = T[i]; if (typ === 1) { x.q = x.risk / Math.min(CAP, PCT * W[x.bot] * E); } else E += x.usd; }
  return E;
}

function period(p) { return T.filter((x) => x.t >= p[0] && x.t < p[1]); }
function matchK(tr, p, targetDd, o) {          // all trades x k with the same worst fall as the variant
  let lo = 0.01, hi = 4;
  for (let j = 0; j < 60; j++) { const m = (lo + hi) / 2; if (sim(tr, { ...o, k: m }).dd < targetDd) lo = m; else hi = m; }
  const k = (lo + hi) / 2; return { k, r: sim(tr, { ...o, k }) };
}
function judge(name, v, p, cost2) {
  const tr = period(p), o = { cost2, cap: v.cap ?? CAP }, base = sim(tr, { cost2 }), r = sim(tr, { ...o, mult: v.mult || (() => 1) });
  const c = matchK(tr, p, r.dd, { cost2 });                    // control at the live cap, scaled
  return { name, cagr: cagr(r, p), dd: r.dd, ctrlK: c.k, ctrlCagr: cagr(c.r, p), excess: cagr(r, p) - cagr(c.r, p),
    rRatio: r.Rw / r.Rdd, baseRatio: base.Rw / base.Rdd, Rw: r.Rw, Rdd: r.Rdd, baseCagr: cagr(base, p), baseDd: base.dd };
}

const above = (x, lag) => btcAbove(x.t, lag);
function variants(lag = 0) {
  const against = (x) => { const a = above(x, lag); return a == null ? false : (x.dir === 1 ? !a : a); };
  return {
    F1: { 'S x0.75': { mult: (x) => (x.dir === -1 ? 0.75 : 1) }, 'S x0.5': { mult: (x) => (x.dir === -1 ? 0.5 : 1) },
          'S x0.25': { mult: (x) => (x.dir === -1 ? 0.25 : 1) }, 'S x0': { mult: (x) => (x.dir === -1 ? 0 : 1) } },
    F2: { 'vsBTC x0.75': { mult: (x) => (against(x) ? 0.75 : 1) }, 'vsBTC x0.5': { mult: (x) => (against(x) ? 0.5 : 1) },
          'vsBTC x0': { mult: (x) => (against(x) ? 0 : 1) } },
    F3: { 'S&BTCup x0.5': { mult: (x) => (x.dir === -1 && above(x, lag) ? 0.5 : 1) }, 'S&BTCup x0': { mult: (x) => (x.dir === -1 && above(x, lag) ? 0 : 1) } },
    F4: { 'S x0.5 BB': { mult: (x) => (x.dir === -1 && x.bot === 'bbcore' ? 0.5 : 1) }, 'S x0.5 I': { mult: (x) => (x.dir === -1 && x.bot === 'icore' ? 0.5 : 1) },
          'S x0.5 T': { mult: (x) => (x.dir === -1 && x.bot === 'tcore' ? 0.5 : 1) } },
    F5: { 'cap 250': { cap: 250 }, 'cap 1000': { cap: 1000 }, 'no cap': { cap: 0 } },
  };
}

const pct = (v) => (v * 100).toFixed(1) + '%';
const row = (j) => `| ${j.name} | ${pct(j.cagr)} | ${pct(j.dd)} | ${j.ctrlK.toFixed(2)} | ${pct(j.ctrlCagr)} | ${j.excess >= 0 ? '+' : ''}${pct(j.excess)} | ${j.rRatio.toFixed(1)} (${j.baseRatio.toFixed(1)}) | ${j.Rw.toFixed(0)} / ${j.Rdd.toFixed(0)} |`;
const HEAD = '| Variant | CAGR | Worst fall | Control k | Control CAGR | Excess | R/fall (base) | wR / fall R |\n|---|---|---|---|---|---|---|---|';

const endE = fitQ();
const mode = process.argv[2] || 'run';
if (mode === 'validate') {
  const qs = T.map((x) => x.q).sort((a, b) => a - b), at = (f) => qs[Math.floor(f * (qs.length - 1))].toFixed(3);
  console.log('reconstructed end equity (closed)', endE.toFixed(0), '; q pct 1/10/50/90/99:', at(0.01), at(0.1), at(0.5), at(0.9), at(0.99));
  for (const p of [PA, PB]) { const r = sim(period(p)); console.log('base', new Date(p[0] * 1000).toISOString().slice(0, 10), 'end', r.end.toFixed(0), 'cagr', pct(cagr(r, p)), 'dd', pct(r.dd), 'wR', r.Rw.toFixed(0), 'Rdd', r.Rdd.toFixed(0)); }
  const n = { known: 0, up: 0 }; T.forEach((x) => { const a = above(x, 0); if (a != null) { n.known++; if (a) n.up++; } }); console.log('BTC regime known', n.known, 'of', T.length, 'above', n.up);
  process.exit(0);
}

// q is clamped to the baseline range so a rescaled run uses the baseline's own rounding / tweak factor
T.forEach((x) => { x.q = Math.max(0.2, Math.min(2, x.q)); });
const out = [];
const log = (s) => { out.push(s); console.log(s); };
const lag = mode === 'lag' ? 1 : 0;
const V = variants(lag);
let tried = 0;
log(`# Sizing screen (rescaled baseline trades)${lag ? ' — BTC feature one day older (lag check)' : ''}\n`);
const picks = [];
for (const [fam, vs] of Object.entries(V)) {
  log(`## ${fam}: period A (2020-2022), pick\n\n${HEAD}`);
  let best = null;
  for (const [name, v] of Object.entries(vs)) {
    tried++;
    const a1 = judge(name, v, PA, false), a2 = judge(name + ' 2x', v, PA, true);
    log(row(a1)); log(row(a2));
    const pass = a1.excess > 0 && a2.excess > 0 && a1.rRatio > a1.baseRatio && a2.rRatio > a2.baseRatio;
    if (pass && (!best || a1.excess > best.ex)) best = { name, v, ex: a1.excess };
  }
  log(`\nPicked on A: ${best ? best.name : 'none passes'}\n`);
  if (best) picks.push([fam, best]);
}
log(`## Period B (2023-Nov 2026), judged once\n\n${HEAD}`);
const bres = [];
for (const [fam, b] of picks) {
  const b1 = judge(b.name, b.v, PB, false), b2 = judge(b.name + ' 2x', b.v, PB, true);
  log(row(b1)); log(row(b2));
  bres.push(`${fam} ${b.name}: ${b1.excess > 0 && b2.excess > 0 && b1.rRatio > b1.baseRatio && b2.rRatio > b2.baseRatio ? 'PASSES B' : 'FAILS B'}`);
}
log('\n' + bres.join('\n'));
log(`\nVariants tried: ${tried}`);
// For information only (not used to pick): every variant on B, 1x
log(`\n## Info only, NOT used for picking: all variants on B (1x)\n\n${HEAD}`);
for (const vs of Object.values(V)) for (const [name, v] of Object.entries(vs)) log(row(judge(name, v, PB, false)));
fs.writeFileSync(path.join(__dirname, lag ? 'results-lag.md' : 'results.md'), out.join('\n') + '\n');
