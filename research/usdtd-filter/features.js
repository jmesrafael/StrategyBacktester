// features.js - point-in-time USDT.D states. Every bar is usable only from its end time (+ optional lag).
const path = require('path'), C = require('../../candles/candles.js');
const rd = (f) => require(path.join(__dirname, 'data', f));
function usdtd() {
  const sup = rd('usdt-supply.json'), tot = rd('total-1h.json'); let j = 0; const out = [];
  for (const [t, cap] of tot) {
    const day = Math.floor(t / 86400) * 86400;
    while (j + 1 < sup.length && sup[j + 1][0] < day) j++;          // previous day's supply or older
    if (sup[j][0] < day && cap > 0) out.push([t, sup[j][1] / cap * 100]);
  }
  return out;
}
const btcInv = () => C.load('BTC', '1h').map((r) => [r[0], 1e6 / r[4]]);   // control: inverted BTC price, same stamping
function bars(pts, len) {
  const B = [];
  for (const [t, v] of pts) { const T = Math.floor(t / len) * len, b = B[B.length - 1];
    if (b && b.T === T) { b.h = Math.max(b.h, v); b.l = Math.min(b.l, v); b.c = v; } else B.push({ T, end: T + len, o: v, h: v, l: v, c: v }); }
  return B;
}
function ema(B, n) { let e = B[0].c; return B.map((b, i) => { e = i ? e + (b.c - e) * 2 / (n + 1) : b.c; return i >= n ? e : null; }); }
function rsi(B, n = 14) { let g = 0, l = 0; return B.map((b, i) => { if (!i) return null; const d = b.c - B[i - 1].c, k = Math.min(i, n);
  g += (Math.max(d, 0) - g) / k; l += (Math.max(-d, 0) - l) / k; return i >= n ? 100 - 100 / (1 + g / (l || 1e-12)) : null; }); }
function structure(B, K = 5) {
  let sh = null, sl = null, st = 0, shUsed = true, slUsed = true; const ev = { bos: [0, -1e9], choch: [0, -1e9], sweep: [0, -1e9] };
  return B.map((b, i) => {
    const p = i - K;                                                   // pivot confirmed K bars later
    if (p >= K) { const w = B.slice(p - K, i + 1);
      if (w.every((x) => x.h <= B[p].h)) { sh = B[p].h; shUsed = false; }
      if (w.every((x) => x.l >= B[p].l)) { sl = B[p].l; slUsed = false; } }
    if (sh != null && !shUsed) { if (b.c > sh) { ev.bos = [1, i]; if (st === -1) ev.choch = [1, i]; st = 1; shUsed = true; } else if (b.h > sh) ev.sweep = [-1, i]; }
    if (sl != null && !slUsed) { if (b.c < sl) { ev.bos = [-1, i]; if (st === 1) ev.choch = [-1, i]; st = -1; slUsed = true; } else if (b.l < sl) ev.sweep = [1, i]; }
    const recent = (e, n) => (i - e[1] < n ? e[0] : 0), now = (e) => (e[1] === i ? e[0] : 0);
    return { state: st, bosNow: now(ev.bos), chochNow: now(ev.choch), sweepNow: now(ev.sweep), brk: recent(ev.bos, 6), choch: recent(ev.choch, 12), sweep: recent(ev.sweep, 6) };   // +1 = bullish for the series
  });
}
// returns at(t) -> { variant: USDT.D direction (+1 bullish, -1 bearish, 0 none) }, plus rsi4
function build(pts, lag = 0) {
  const tf = {};
  for (const [name, len] of [['h1', 3600], ['h4', 14400], ['d1', 86400]]) {
    const B = bars(pts, len);
    tf[name] = { B, e20: ema(B, 20), e50: ema(B, 50), e200: ema(B, 200), r: rsi(B), s: structure(B) };
  }
  const h4 = tf.h4, d1 = tf.d1;
  const last = (B, t) => { let lo = 0, hi = B.length; while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].end + lag <= t) lo = m + 1; else hi = m; } return lo - 1; };
  // rejection from the last completed daily EMA50, on 4h bars
  let rej = [0, -1e9];
  const rejS = h4.B.map((b, i) => { const e = d1.e50[last(d1.B, b.end - lag)];
    if (e != null) { if (b.o < e && b.h >= e && b.c < e) rej = [-1, i]; if (b.o > e && b.l <= e && b.c > e) rej = [1, i]; }
    return i - rej[1] < 6 ? rej[0] : 0; });
  const side = (x, y) => (x == null || y == null ? 0 : Math.sign(x - y));
  return (t) => {
    const a = last(tf.h1.B, t), b = last(h4.B, t), c = last(d1.B, t), H = h4.B[b], Dd = d1.B[c];
    const v = {
      'd1 ema20': side(Dd.c, d1.e20[c]), 'd1 ema50': side(Dd.c, d1.e50[c]), 'd1 ema200': side(Dd.c, d1.e200[c]),
      'h4 ema50': side(H.c, h4.e50[b]), 'h4 ema200': side(H.c, h4.e200[b]), 'h1 ema50': side(tf.h1.B[a].c, tf.h1.e50[a]),
      'd1 ema20/50': side(d1.e20[c], d1.e50[c]), 'h4 ema20/50': side(h4.e20[b], h4.e50[b]),
      'h1 BOS state': tf.h1.s[a].state, 'h4 BOS state': h4.s[b].state, 'd1 BOS state': d1.s[c].state,
      'h4 RSI50': side(h4.r[b], 50),
      'h4 fresh CHoCH': h4.s[b].choch, 'h4 fresh break': h4.s[b].brk, 'h4 sweep': h4.s[b].sweep, 'd1 EMA50 rejection': rejS[b],
    };
    return { v, rsi: h4.r[b] };
  };
}
module.exports = { usdtd, btcInv, bars, build, ema, rsi, structure };
