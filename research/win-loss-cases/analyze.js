// Where do the bots make big money, and where do they lose? (Dec 4 2026, redone on the real bot code). Diagnostic, no rule tested.
// Trades: bot-tester run of the CURRENT bots (VPS settings, rules as on the VPS today, simulated MEXC), Jan 2020 to Dec 1 2026:
//   node bot-tester/run.js --from 2020-01-01 --to 2026-12-01 --name winloss-2020
// Point-in-time rules for the "known at entry" features:
//   - only candles that had CLOSED when the signal fired (the signal candle opens at sigTime and closes at the fill time t);
//   - rolling statistics only (SMA, ATR, median ATR from earlier candles);
//   - group cut points chosen on trades entered 2020-2022 only, then the same cuts applied to 2023-2026.
// The "after entry" path, the month trend score and the best/worst windows describe what happened later. They are labelled
// hindsight in the report and are never used as a rule.
// Run from StrategyBacktester: node research/win-loss-cases/analyze.js [runName]
'use strict';
const path = require('path'), fs = require('fs');
const SB = path.join(__dirname, '..', '..');
const { load } = require(path.join(SB, 'candles', 'candles.js'));
const RUN = process.argv[2] || 'winloss-2020';
const specs = JSON.parse(fs.readFileSync(path.join(SB, 'bot-tester', 'specs.json'), 'utf8')).contracts;
const W = { bbcore: 0.5, tcore: 0.25, icore: 0.25 }, LABEL = { bbcore: 'BB-CORE', icore: 'I-CORE', tcore: 'T-CORE' }, D1 = 86400, H = 42, IV = 14400;
const SPLIT = Date.UTC(2023, 0, 1) / 1000;
const ts = (s) => Date.parse(s.replace(' ', 'T') + ':00Z') / 1000;
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);

// ---- candles, rolling SMA(1200 x 4h = 200 days) and Wilder ATR(14)
const coins = {};
function series(coin) {
  if (coins[coin]) return coins[coin];
  const B = load(coin, '4h').map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
  const idx = new Map(B.map((b, i) => [b.time, i])), sma = [], atr = [];
  let s = 0; for (let i = 0; i < B.length; i++) { s += B[i].close; if (i >= 1200) s -= B[i - 1200].close; sma.push(i >= 1199 ? s / 1200 : null); }
  let a = 0; for (let i = 0; i < B.length; i++) { const tr = i ? Math.max(B[i].high - B[i].low, Math.abs(B[i].high - B[i - 1].close), Math.abs(B[i].low - B[i - 1].close)) : B[i].high - B[i].low;
    if (i < 14) { a += tr; if (i === 13) a /= 14; atr.push(i === 13 ? a : null); } else { a = (a * 13 + tr) / 14; atr.push(a); } }
  return (coins[coin] = { B, idx, sma, atr });
}
const eff = (B, a, b) => { let p = 0; for (let k = a + 1; k <= b; k++) p += Math.abs(B[k].close - B[k - 1].close); return p ? Math.abs(B[b].close - B[a].close) / p : 0; };
const btc = series('BTC');

// ---- trades from the bot-tester
const rows = fs.readFileSync(path.join(SB, 'bot-tester', 'out', RUN, 'trades.csv'), 'utf8').trim().split(/\r?\n/);
const cols = rows.shift().split(',');
const trades = [];
for (const line of rows) {
  const r = Object.fromEntries(line.split(',').map((v, i) => [cols[i], v]));
  if (!r.tExit) continue;
  const t = { bot: r.bot, coin: r.coin, dir: +r.dir, sigTime: ts(r.sigTime), t: ts(r.t), tExit: ts(r.tExit), entry: +r.entry, exit: +r.exit, why: r.why, R: +r.R, riskUsd: +r.riskUsd, vol: +r.vol };
  const S = series(t.coin), s = S.idx.get(t.sigTime);
  if (s == null) throw new Error('signal candle missing ' + t.coin + ' ' + r.sigTime);
  const cs = specs[t.coin].contractSize;
  t.stop = t.entry - t.dir * t.riskUsd / (t.vol * cs);
  const B = S.B, a = S.atr[s];
  // ---- known at entry: candles up to and including the signal candle (closed at t)
  t.preEff = s >= H ? eff(B, s - H, s) : null;
  const med = []; for (let k = Math.max(0, s - 540); k < s; k++) if (S.atr[k] > 0) med.push(S.atr[k]); med.sort((x, y) => x - y);
  t.volRatio = med.length > 100 ? a / med[med.length >> 1] : null;
  const bi = btc.idx.get(t.sigTime); t.btcUp = bi != null && btc.sma[bi] ? btc.B[bi].close > btc.sma[bi] : null;
  t.coinWith = S.sma[s] ? (B[s].close > S.sma[s]) === (t.dir === 1) : null;
  // ---- hindsight (explanation only): first 7 days after the fill
  const i0 = s + 1, end = Math.min(B.length - 1, i0 + H); let first = null;
  for (let k = i0; k <= end; k++) {
    const f = t.dir === 1 ? (B[k].high - t.entry) / a : (t.entry - B[k].low) / a, d = t.dir === 1 ? (t.entry - B[k].low) / a : (B[k].high - t.entry) / a;
    if (!first && d >= 3) first = 'against'; if (!first && f >= 3) first = 'ours'; if (first) break;
  }
  t.after = first === 'ours' ? 'trend' : first === 'against' ? 'reversal' : 'chop';
  t.postEff = eff(B, i0, end);
  t.w = W[t.bot] * t.R; t.days = (t.tExit - t.t) / D1;
  trades.push(t);
}
trades.sort((x, y) => x.tExit - y.tExit);
const N = trades.length, sum = (a, f = (x) => x.w) => a.reduce((s, x) => s + f(x), 0);
const tot = sum(trades), totRaw = sum(trades, (x) => x.R);
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
const avg = (a) => (a.length ? sum(a, (x) => x.R) / a.length : 0);
const grp = (a) => { const e = a.filter((x) => x.t < SPLIT), l = a.filter((x) => x.t >= SPLIT);
  return { n: a.length, win: a.filter((x) => x.R > 0).length / a.length, avg: avg(a), R: sum(a), share: sum(a) / tot, early: avg(e), late: avg(l), nE: e.length, nL: l.length }; };
const by = (fn) => { const g = {}; for (const t of trades) { const k = fn(t); if (k == null) continue; (g[k] = g[k] || []).push(t); } return Object.fromEntries(Object.entries(g).map(([k, a]) => [k, grp(a)])); };
// cut points from 2020-2022 entries only
const early = trades.filter((t) => t.t < SPLIT);
const terc = (f) => { const v = early.map(f).filter((x) => x != null); return [q(v, 1 / 3), q(v, 2 / 3)]; };
const effT = terc((t) => t.preEff), volT = terc((t) => t.volRatio);
const T3 = (v, c) => (v == null ? null : v < c[0] ? '1 low' : v < c[1] ? '2 middle' : '3 high');

const res = { run: RUN, N, tot, totRaw, from: iso(trades[0].t), to: iso(trades.at(-1).tExit), effT, volT };
res.outcome = by((t) => (t.R >= 5 ? '1 big win (5R+)' : t.R > 0 ? '2 small win' : t.why === 'stop' ? '3 stopped out' : '4 other loss'));
res.why = by((t) => t.why);
res.after = by((t) => t.after);
res.afterBot = Object.fromEntries(Object.keys(W).map((b) => [b, Object.fromEntries(['trend', 'chop', 'reversal'].map((k) => [k, grp(trades.filter((t) => t.bot === b && t.after === k))]))]));
res.side = by((t) => (t.btcUp == null ? null : (t.dir === 1 ? 'long' : 'short') + (t.btcUp ? ', BTC above 200d avg' : ', BTC below 200d avg')));
res.coinWith = by((t) => (t.coinWith == null ? null : t.coinWith ? 'with coin 200d trend' : 'against coin 200d trend'));
res.preEff = by((t) => T3(t.preEff, effT));
res.vol = by((t) => T3(t.volRatio, volT));
res.bot = by((t) => LABEL[t.bot]);
res.coin = by((t) => t.coin);
res.year = by((t) => new Date((t.tExit - 1) * 1000).getUTCFullYear());
const sorted = [...trades].sort((x, y) => y.w - x.w), k5 = Math.round(N * 0.05);
res.top5 = { n: k5, R: sum(sorted.slice(0, k5)), rest: tot - sum(sorted.slice(0, k5)), best3less: tot - sum(sorted.slice(0, 3)), medDaysTop: q(sorted.slice(0, k5).map((t) => t.days), 0.5), medDaysAll: q(trades.map((t) => t.days), 0.5), medEffTop: q(sorted.slice(0, k5).map((t) => t.postEff), 0.5), medEffAll: q(trades.map((t) => t.postEff), 0.5) };
res.hist = {}; for (const t of trades) { const b = t.R <= -1.5 ? '≤−1.5' : t.R < -0.5 ? '−1' : t.R < 0 ? '−0.5–0' : t.R < 1 ? '0–1' : t.R < 3 ? '1–3' : t.R < 5 ? '3–5' : t.R < 10 ? '5–10' : t.R < 20 ? '10–20' : '20+'; res.hist[b] = res.hist[b] || { n: 0, R: 0 }; res.hist[b].n++; res.hist[b].R += t.R; }
res.streaks = {}; for (const b of Object.keys(W)) { let cur = 0, best = 0, n10 = 0; for (const t of trades.filter((x) => x.bot === b)) { if (t.R <= 0) cur++; else { if (cur >= 10) n10++; cur = 0; } best = Math.max(best, cur); } if (cur >= 10) n10++; res.streaks[b] = { longest: best, n10 }; }
// ---- months: result, the coins' trend score in that month (hindsight), and the PREVIOUS month's score (known on the 1st)
const mon = {}; for (const t of trades) { const m = iso(t.tExit - 1).slice(0, 7); mon[m] = (mon[m] || 0) + t.w; }
const liveCoins = [...new Set(trades.map((t) => t.coin))];
const mEff = (T0, T1) => { const e = []; for (const c of liveCoins) { const B = series(c).B; const a = B.findIndex((x) => x.time >= T0); let z = B.findIndex((x) => x.time >= T1); z = (z < 0 ? B.length : z) - 1; if (a >= 0 && z - a > 30) e.push(eff(B, a, z)); } return e.length ? e.reduce((s, x) => s + x, 0) / e.length : null; };
res.months = Object.keys(mon).sort().map((m) => { const y = +m.slice(0, 4), mo = +m.slice(5) - 1, T0 = Date.UTC(y, mo, 1) / 1000, T1 = Date.UTC(y, mo + 1, 1) / 1000, Tp = Date.UTC(y, mo - 1, 1) / 1000;
  const bi = btc.B.findIndex((x) => x.time >= T0), bj = btc.B.findIndex((x) => x.time >= T1);
  return { m, R: mon[m], eff: mEff(T0, T1), prevEff: mEff(Tp, T0), btc: btc.B[(bj < 0 ? btc.B.length : bj) - 1].close / btc.B[bi].open - 1 }; });
{ // point-in-time check: previous month's trend score, cut points from 2020-22 months only
  const ms = res.months.filter((m) => m.prevEff != null), e = ms.filter((m) => m.m < '2023').map((m) => m.prevEff), c = [q(e, 1 / 3), q(e, 2 / 3)];
  res.prevMonthCuts = c; res.prevMonth = {};
  for (const [k, lab] of [['1 low', 'Last month choppy'], ['2 middle', 'Last month middle'], ['3 high', 'Last month trending']]) {
    const g = (a) => a.filter((m) => T3(m.prevEff, c) === k), all = g(ms), A = g(ms.filter((m) => m.m < '2023')), Bm = g(ms.filter((m) => m.m >= '2023'));
    const mean = (a) => (a.length ? a.reduce((s, m) => s + m.R, 0) / a.length : 0);
    res.prevMonth[lab] = { n: all.length, lost: all.filter((m) => m.R < 0).length, avg: mean(all), early: mean(A), late: mean(Bm), nE: A.length, nL: Bm.length, lostE: A.filter((m) => m.R < 0).length, lostL: Bm.filter((m) => m.R < 0).length };
  }
}
// ---- best / worst 14-day windows (combined R of trades closing inside), non-overlapping
const t0 = trades[0].tExit, t1 = trades.at(-1).tExit, wins = [];
for (let T = t0; T + 14 * D1 <= t1 + D1; T += D1) { const a = trades.filter((x) => x.tExit >= T && x.tExit < T + 14 * D1); if (a.length) wins.push({ T, R: sum(a), n: a.length, a }); }
const pick = (arr) => { const out = []; for (const w of arr) { if (out.every((o) => Math.abs(o.T - w.T) >= 28 * D1)) out.push(w); if (out.length === 6) break; } return out; };
const describe = (w) => { const byCoin = {}; for (const x of w.a) byCoin[x.coin] = (byCoin[x.coin] || 0) + x.w;
  const main = Object.entries(byCoin).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0][0];
  const bi = btc.B.findIndex((x) => x.time >= w.T), bj = btc.B.findIndex((x) => x.time >= w.T + 14 * D1);
  return { from: iso(w.T), to: iso(w.T + 14 * D1), R: w.R, n: w.n, win: w.a.filter((x) => x.R > 0).length / w.n, longs: w.a.filter((x) => x.dir === 1).length, stops: w.a.filter((x) => x.why === 'stop' && x.R <= 0).length,
    btc: btc.B[bj < 0 ? btc.B.length - 1 : bj].close / btc.B[bi].close - 1, main, byCoin, after: ['trend', 'chop', 'reversal'].map((k) => w.a.filter((x) => x.after === k).length) }; };
res.worst = pick([...wins].sort((x, y) => x.R - y.R)).map(describe);
res.best = pick([...wins].sort((x, y) => y.R - x.R)).map(describe);
const seen = new Set(); res.topTrades = [];
for (const t of [...trades].sort((x, y) => y.R - x.R)) { const k = t.coin + t.t; if (seen.has(k)) continue; seen.add(k); res.topTrades.push(t); if (res.topTrades.length === 8) break; }
// ---- chart data
const chart = (coin, A, Z, marks) => { const B = series(coin).B; const a = Math.max(0, B.findIndex((x) => x.time >= A)), z0 = B.findIndex((x) => x.time > Z), z = z0 < 0 ? B.length : z0;
  const g = Math.max(1, Math.ceil((z - a) / 150)), c = [];
  for (let i = a; i < z; i += g) { const s = B.slice(i, Math.min(z, i + g)); c.push([s[0].time, s[0].open, Math.max(...s.map((x) => x.high)), Math.min(...s.map((x) => x.low)), s.at(-1).close]); }
  return { coin, hours: 4 * g, c, marks }; };
const mk = (x) => ({ bot: LABEL[x.bot], dir: x.dir, t: x.t, tExit: x.tExit, entry: x.entry, exit: x.exit, stop: x.stop, R: x.R, why: x.why });
const winChart = (w) => { const A = Date.parse(w.from) / 1000, Z = Date.parse(w.to) / 1000; const m = trades.filter((x) => x.coin === w.main && x.tExit >= A && x.tExit < Z); const s = Math.min(A, ...m.map((x) => x.t)) - 3 * D1;
  return chart(w.main, s, Z + 2 * D1, m.map(mk)); };
res.worst.forEach((w) => (w.chart = winChart(w))); res.best.forEach((w) => (w.chart = winChart(w)));
res.topTrades = res.topTrades.map((t) => ({ ...mk(t), coin: t.coin, days: t.days, btcUp: t.btcUp, preEff: t.preEff, chart: chart(t.coin, t.t - 12 * D1, t.tExit + 6 * D1, [mk(t)]) }));
fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(res));
fs.writeFileSync(path.join(__dirname, 'trades.csv'), 'bot,coin,side,signal_candle_open,entry_time,exit_time,entry,exit,first_stop,R,tri_R,exit_reason,days,AT_ENTRY_btc_above_200d,AT_ENTRY_with_coin_200d,AT_ENTRY_trend_score_7d_before,AT_ENTRY_vol_vs_3m,HINDSIGHT_first_7d_after,HINDSIGHT_trend_score_7d_after\n' +
  trades.map((t) => [t.bot, t.coin, t.dir === 1 ? 'long' : 'short', new Date(t.sigTime * 1000).toISOString(), new Date(t.t * 1000).toISOString(), new Date(t.tExit * 1000).toISOString(), t.entry, t.exit, t.stop.toPrecision(8), t.R.toFixed(3), t.w.toFixed(3), t.why, t.days.toFixed(2), t.btcUp, t.coinWith, t.preEff?.toFixed(3), t.volRatio?.toFixed(3), t.after, t.postEff.toFixed(3)].join(',')).join('\n') + '\n');

// ---- console summary
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(2);
console.log(JSON.stringify({ RUN, N, tot: tot.toFixed(1), from: res.from, to: res.to, effT, volT, top5: res.top5, streaks: res.streaks, why: Object.fromEntries(Object.entries(res.why).map(([k, g]) => [k, g.n])) }));
for (const k of ['outcome', 'after', 'side', 'coinWith', 'preEff', 'vol', 'bot', 'coin', 'year']) { console.log('--', k); for (const [n, g] of Object.entries(res[k]).sort()) console.log(n.padEnd(34), g.n, (g.win * 100).toFixed(0) + '%', 'avgR', f(g.avg), 'triR', g.R.toFixed(0), 'share', (g.share * 100).toFixed(0) + '%', '20-22', f(g.early), g.nE, '23-26', f(g.late), g.nL); }
console.log('-- prev month', JSON.stringify(res.prevMonth));
for (const k of ['worst', 'best']) { console.log('--', k); for (const w of res[k]) console.log(w.from, w.R.toFixed(1), 'n', w.n, 'win', (w.win * 100).toFixed(0), 'longs', w.longs, 'stops', w.stops, 'btc', (w.btc * 100).toFixed(0), 'main', w.main, 'after', w.after.join('/')); }
console.log('-- top trades'); for (const t of res.topTrades) console.log(t.coin, t.bot, t.dir, iso(t.t), iso(t.tExit), t.R.toFixed(1), t.days.toFixed(0) + 'd', 'btcUp', t.btcUp, 'preEff', t.preEff?.toFixed(2), 'stop', t.stop.toPrecision(5));
const ms = [...res.months].sort((a, b) => a.eff - b.eff); for (let i = 0; i < 4; i++) { const a = ms.slice(Math.floor(i * ms.length / 4), Math.floor((i + 1) * ms.length / 4)); console.log('month eff quartile', i + 1, a[0].eff.toFixed(2) + '-' + a.at(-1).eff.toFixed(2), 'avgR', (a.reduce((s, m) => s + m.R, 0) / a.length).toFixed(1), 'lost', a.filter((m) => m.R < 0).length + '/' + a.length); }
