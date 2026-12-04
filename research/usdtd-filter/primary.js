// primary.js - USDT.D is the signal, coins only execute. node primary.js
const fs = require('fs'), path = require('path'), F = require('./features.js'), C = require('../../candles/candles.js');
const H4 = 14400, OOS = Date.parse('2024-01-01T00:00Z') / 1000;
const BOT = ['SOL', 'ZEC', 'NEAR', 'ADA', 'GALA', 'ARB', 'ETH', 'SUI'], OTHER = ['BTC', 'BNB', 'XRP', 'DOGE', 'LINK', 'AVAX', 'DOT', 'LTC'];
const SIGNALS = ['h4 BOS', 'h4 CHoCH', 'd1 BOS flip', 'h4 EMA50 cross', 'd1 EMA50 cross', 'h4 EMA20/50 cross', 'h4 sweep', 'h4 RSI back inside', 'd1 EMA50 rejection', 'h4 break 20'];
const FILTERS = ['none', 'usdtd d1 trend', 'coin ema200'], EXITS = ['2R', '4R', 'trail', 'flip'];
// events on USDT.D, keyed by the time they become known: { t: { signal: +1/-1 } } and the 1D trend at t
function events(pts) {
  const h4 = F.bars(pts, H4), d1 = F.bars(pts, 86400), E = new Map();
  const at = (t) => E.get(t) || E.set(t, {}).get(t);
  const put = (t, k, v) => { if (v) at(t)[k] = v; };
  const cross = (a, b, pa, pb) => (a == null || b == null || pa == null || pb == null ? 0 : pa <= pb && a > b ? 1 : pa >= pb && a < b ? -1 : 0);
  const e20 = F.ema(h4, 20), e50 = F.ema(h4, 50), r = F.rsi(h4), s = F.structure(h4), de = F.ema(d1, 50), ds = F.structure(d1);
  let k = -1;
  const trend = new Map();
  for (let i = 1; i < h4.length; i++) {
    const b = h4[i], p = h4[i - 1], t = b.end;
    while (k + 1 < d1.length && d1[k + 1].end <= t) k++;
    if (k >= 0 && de[k] != null) trend.set(t, Math.sign(d1[k].c - de[k]));
    put(t, 'h4 BOS', s[i].bosNow); put(t, 'h4 CHoCH', s[i].chochNow); put(t, 'h4 sweep', s[i].sweepNow);
    put(t, 'h4 EMA50 cross', cross(b.c, e50[i], p.c, e50[i - 1])); put(t, 'h4 EMA20/50 cross', cross(e20[i], e50[i], e20[i - 1], e50[i - 1]));
    if (r[i - 1] != null) put(t, 'h4 RSI back inside', r[i - 1] > 70 && r[i] <= 70 ? -1 : r[i - 1] < 30 && r[i] >= 30 ? 1 : 0);
    if (k >= 0 && de[k] != null) put(t, 'd1 EMA50 rejection', b.o < de[k] && b.h >= de[k] && b.c < de[k] ? -1 : b.o > de[k] && b.l <= de[k] && b.c > de[k] ? 1 : 0);
    if (i > 20) { const w = h4.slice(i - 20, i), hi = Math.max(...w.map((x) => x.h)), lo = Math.min(...w.map((x) => x.l)); put(t, 'h4 break 20', b.c > hi ? 1 : b.c < lo ? -1 : 0); }
  }
  for (let i = 1; i < d1.length; i++) {
    put(d1[i].end, 'd1 EMA50 cross', cross(d1[i].c, de[i], d1[i - 1].c, de[i - 1]));
    if (ds[i].state !== ds[i - 1].state) put(d1[i].end, 'd1 BOS flip', ds[i].state);
  }
  return { E, trend };
}
const coins = {};
function coin(c) {
  if (coins[c]) return coins[c];
  const B = C.load(c, '4h'), atr = [], e200 = []; let a = 0, e = B[0][4];
  for (let i = 0; i < B.length; i++) { const [, , h, l, cl] = B[i], pc = i ? B[i - 1][4] : cl, tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    a += (tr - a) / Math.min(i + 1, 14); atr.push(i >= 14 ? a : null); e += (cl - e) * 2 / 201; e200.push(i >= 200 ? e : null); }
  return (coins[c] = { B, atr, e200, fund: C.funding(c) });
}
// run one coin; entry(i) -> trade direction decided at the close of bar i (0 none)
function run(c, entry, exit, o = {}) {
  const { B, atr, e200, fund } = coin(c), cm = o.cm || 1, fee = 0.0005 * cm, slip = 0.0002 * cm, delay = o.delay || 0, out = [];
  let free = 0, fi = 0;
  for (let i = 200; i < B.length - 1 - delay; i++) {
    if (i < free) continue;
    const dir = entry(i, B, e200); if (!dir || atr[i] == null) continue;
    const k = i + 1 + delay, E = B[k][1] * (1 + dir * slip), risk = 2 * atr[i];
    let stop = E - dir * risk, best = E, X = null, j = k;
    const tp = exit === '2R' ? E + dir * 2 * risk : exit === '4R' ? E + dir * 4 * risk : null;
    for (; j < B.length; j++) {
      const [, op, h, l, cl] = B[j];
      if (dir > 0 ? l <= stop : h >= stop) { X = dir > 0 ? Math.min(op, stop) : Math.max(op, stop); break; }
      if (tp != null && (dir > 0 ? h >= tp : l <= tp)) { X = dir > 0 ? Math.max(op, tp) : Math.min(op, tp); break; }
      if (tp != null && j - k >= 179) { X = cl; break; }
      if (exit === 'flip' && j + 1 < B.length && entry(j, B, e200, true) === -dir) { j++; X = B[j][1]; break; }
      if (exit === 'trail') { best = dir > 0 ? Math.max(best, cl) : Math.min(best, cl); const s = best - dir * 3 * atr[j]; stop = dir > 0 ? Math.max(stop, s) : Math.min(stop, s); }
    }
    if (X == null) break;                                              // still open at the end of data: not counted
    X *= 1 - dir * slip;
    const t0 = B[k][0], t1 = B[j][0] + H4;
    while (fi < fund.length && fund[fi][0] <= t0) fi++;
    let fn = 0; for (let q = fi; q < fund.length && fund[q][0] <= t1; q++) fn += fund[q][1] * E * dir;
    out.push({ coin: c, dir, t: t0, x: t1, R: (dir * (X - E) - fee * (E + X) - fn) / risk });
    free = j;                                                          // next signal from the exit bar's close
  }
  return out;
}
function entryFn(ev, sig, filt) {
  return (i, B, e200, raw) => {
    const t = B[i][0] + H4, d = ev.E.get(t)?.[sig]; if (!d) return 0;
    const dir = -d; if (raw) return dir;
    if (filt === 'usdtd d1 trend' && ev.trend.get(t) !== -dir) return 0;
    if (filt === 'coin ema200' && (e200[i] == null || Math.sign(B[i][4] - e200[i]) !== dir)) return 0;
    return dir;
  };
}
function stats(T) {
  const s = [...T].sort((a, b) => a.x - b.x); let eq = 0, pk = 0, dd = 0, w = 0, gp = 0, gl = 0;
  for (const t of s) { eq += t.R; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); if (t.R > 0) { w++; gp += t.R; } else gl -= t.R; }
  return { n: s.length, win: 100 * w / s.length, avg: eq / s.length, tot: eq, pf: gp / gl, dd, rdd: eq / dd };
}
const all = (list, ev, sig, filt, exit, o) => list.flatMap((c) => run(c, entryFn(ev, sig, filt), exit, o));
const is = (T) => T.filter((t) => t.t < OOS), oos = (T) => T.filter((t) => t.t >= OOS);
const real = events(F.usdtd()), twin = events(F.btcInv());
const res = [];
for (const sig of SIGNALS) for (const filt of FILTERS) for (const exit of EXITS) {
  const T = all(BOT, real, sig, filt, exit), W = all(BOT, twin, sig, filt, exit);
  res.push({ sig, filt, exit, IS: stats(is(T)), OOS: stats(oos(T)), twIS: stats(is(W)), twOOS: stats(oos(W)) });
}
const eligible = res.filter((r) => r.IS.n >= 200 && r.IS.avg > 0).sort((a, b) => b.IS.rdd - a.IS.rdd);
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '-');
const cell = (s) => `${s.n} | ${f(s.win, 1)} | ${f(s.avg, 3)} | ${f(s.pf)} | ${f(s.tot, 0)} | ${f(s.dd, 0)}`;
let md = `# USDT.D as the primary signal (bots' 8 coins, 4h)\n\n120 configs. Positive average R: ${res.filter((r) => r.IS.avg > 0).length} in 2020-2023, ${res.filter((r) => r.OOS.avg > 0).length} in 2024-2026. Eligible: ${eligible.length}.\nUSDT.D beats its BTC twin (average R) in ${res.filter((r) => r.IS.avg > r.twIS.avg).length}/120 (2020-23) and ${res.filter((r) => r.OOS.avg > r.twOOS.avg).length}/120 (2024-26).\n\n## Top 10 by 2020-2023 R/DD, then what happened in 2024-2026\n\n| signal / filter / exit | IS trades | win % | avg R | PF | total R | DD R | OOS trades | win % | avg R | PF | total R | DD R | BTC twin OOS avg R |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
for (const r of eligible.slice(0, 10)) md += `| ${r.sig} / ${r.filt} / ${r.exit} | ${cell(r.IS)} | ${cell(r.OOS)} | ${f(r.twOOS.avg, 3)} |\n`;
const b = eligible[0];
if (b) {
  const T = all(BOT, real, b.sig, b.filt, b.exit), O = oos(T);
  // random entries: same coins, same long/short counts, random bars in the same period, same exit
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const draws = [];
  for (let d = 0; d < 300; d++) {
    const R = [];
    for (const c of BOT) {
      const mine = O.filter((t) => t.coin === c); if (!mine.length) continue;
      const { B } = coin(c), from = B.findIndex((x) => x[0] >= OOS), p = mine.length / (B.length - from), pl = mine.filter((t) => t.dir > 0).length / mine.length;
      const pick = new Map(); let guess = Math.min(1, p * 2.5);
      for (let i = from; i < B.length; i++) if (rnd() < guess) pick.set(i, rnd() < pl ? 1 : -1);
      const got = run(c, (i) => pick.get(i) || 0, b.exit === 'flip' ? 'trail' : b.exit);
      R.push(...got);
    }
    draws.push(stats(R).avg);
  }
  const pct = 100 * draws.filter((x) => x < stats(O).avg).length / draws.length;
  const c2 = stats(oos(all(BOT, real, b.sig, b.filt, b.exit, { cm: 2 }))), late = stats(oos(all(BOT, real, b.sig, b.filt, b.exit, { delay: 1 }))), oth = all(OTHER, real, b.sig, b.filt, b.exit);
  md += `\n## Selected: ${b.sig} / ${b.filt} / ${b.exit}\n\n| check (2024-2026) | trades | win % | avg R | PF | total R | DD R |\n|---|---|---|---|---|---|---|\n| as is | ${cell(stats(O))} |\n| double costs | ${cell(c2)} |\n| one bar late | ${cell(late)} |\n| other 8 coins | ${cell(stats(oos(oth)))} |\n| other 8 coins, 2020-23 | ${cell(stats(is(oth)))} |\n| long only | ${cell(stats(O.filter((t) => t.dir > 0)))} |\n| short only | ${cell(stats(O.filter((t) => t.dir < 0)))} |\n`;
  md += `\nAbove ${f(pct, 0)}% of 300 random-entry runs. Without the best 3 trades: ${f(stats(O).tot - [...O].sort((x, y) => y.R - x.R).slice(0, 3).reduce((s, t) => s + t.R, 0), 1)} R.\n`;
  md += `\n| year | trades | win % | avg R | PF | total R | DD R |\n|---|---|---|---|---|---|---|\n`;
  for (let y = 2020; y <= 2026; y++) md += `| ${y} | ${cell(stats(T.filter((t) => new Date(t.t * 1000).getUTCFullYear() === y)))} |\n`;
  fs.writeFileSync(path.join(__dirname, 'out', 'primary-best-trades.json'), JSON.stringify(T));
}
fs.writeFileSync(path.join(__dirname, 'out', 'primary.md'), md);
fs.writeFileSync(path.join(__dirname, 'out', 'primary.json'), JSON.stringify(res));
console.log(md);
