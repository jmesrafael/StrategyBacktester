// Builds LDGR/reports/win-loss-cases.html and snapshots/*.svg from results.json. Run: node research/win-loss-cases/build-report.js
'use strict';
const fs = require('fs'), path = require('path');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8'));
const OUT = path.join(__dirname, '..', '..', '..', 'LDGR', 'reports', 'win-loss-cases.html'), SNAP = path.join(__dirname, 'snapshots');
fs.mkdirSync(SNAP, { recursive: true });
const C = { win: '#1fb0a0', loss: '#e8624f', blue: '#338ced', panel: '#0f1629', grid: '#1c2644', muted: '#8d9ac0', text: '#e8ecf6', up: '#b4bdd8', down: '#56638c', band: '#1a2340' };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const d = (t, y) => { const x = new Date(t * 1000); return `${x.getUTCDate()} ${MON[x.getUTCMonth()]}${y ? ' ' + x.getUTCFullYear() : ''}`; };
const iso = (s) => Date.parse(s) / 1000;
const sR = (x, k = 1) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(k) + 'R';
const pc = (x) => Math.round(x * 100) + '%';
const sp = (x) => (x >= 0 ? '+' : '−') + Math.abs(Math.round(x * 100)) + '%';
const px = (v) => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(4);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/\n/g, '&#10;');
const F = 'font-family="Segoe UI,system-ui,Arial,sans-serif"';
const side = (m) => (m.dir === 1 ? 'long' : 'short');
const WHY = { stop: 'stop', trail: 'trailing stop', time: 'time limit', target: 'target' };

const { chart: tradeChart } = require('./chart');
const snaps = [];
const shot = (name, svg) => { fs.writeFileSync(path.join(SNAP, name + '.svg'), svg); snaps.push(name); return svg; };

// ---- simple vertical bars (one series), baseline at 0
function bars(items, o) {
  const w = 440, h = 230, L = 46, Rm = 8, T = 18, B = 34, n = items.length, slot = (w - L - Rm) / n;
  const vals = items.map((i) => i.v), mx = Math.max(0, ...vals), mn = Math.min(0, ...vals), span = mx - mn || 1;
  const y = (v) => T + (h - T - B) * (mx - v) / span;
  let g = '';
  const step = o.step; for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) g += `<line x1="${L}" x2="${w - Rm}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${C.grid}"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" fill="${C.muted}" font-size="11" text-anchor="end" ${F}>${v.toLocaleString('en-US')}</text>`;
  items.forEach((it, k) => { const x0 = L + k * slot + 2, bw = slot - 4, col = o.color(it.v), y0 = y(0), y1 = y(it.v), top = Math.min(y0, y1), ht = Math.max(1, Math.abs(y1 - y0)), r = Math.min(4, ht / 2);
    const p = it.v >= 0 ? `M${x0} ${y0}V${top + r}Q${x0} ${top} ${x0 + r} ${top}H${x0 + bw - r}Q${x0 + bw} ${top} ${x0 + bw} ${top + r}V${y0}Z` : `M${x0} ${y0}V${top + ht - r}Q${x0} ${top + ht} ${x0 + r} ${top + ht}H${x0 + bw - r}Q${x0 + bw} ${top + ht} ${x0 + bw} ${top + ht - r}V${y0}Z`;
    g += `<path d="${p}" fill="${col}" data-tip="${esc(it.tip)}"/><text x="${(x0 + bw / 2).toFixed(1)}" y="${h - 16}" fill="${C.muted}" font-size="10.5" text-anchor="middle" ${F}>${it.k}</text>`;
    if (it.lab) g += `<text x="${(x0 + bw / 2).toFixed(1)}" y="${(it.v >= 0 ? top - 5 : top + ht - 8).toFixed(1)}" ${it.v >= 0 ? '' : `textLength="${(bw - 4).toFixed(1)}" lengthAdjust="spacingAndGlyphs"`} fill="${it.v >= 0 ? C.text : C.panel}" font-weight="${it.v >= 0 ? 400 : 700}" font-size="11.5" text-anchor="middle" ${F}>${it.lab}</text>`; });
  g += `<line x1="${L}" x2="${w - Rm}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="#47547c"/><text x="${(L + w - Rm) / 2}" y="${h - 1}" fill="${C.muted}" font-size="11" text-anchor="middle" ${F}>${o.xlab}</text>`;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.aria)}">${g}</svg>`;
}

// ---- month scatter: market efficiency vs TRI R
function scatter() {
  const w = 920, h = 300, L = 50, Rm = 14, T = 14, B = 40, M = R.months;
  const xs = M.map((m) => m.eff), ys = M.map((m) => m.R), x1 = Math.max(...xs) * 1.05, ymn = Math.min(...ys) - 3, ymx = Math.max(...ys) + 3;
  const X = (v) => L + (w - L - Rm) * v / x1, Y = (v) => T + (h - T - B) * (ymx - v) / (ymx - ymn);
  const qs = [...xs].sort((a, b) => a - b), q1 = qs[Math.floor(qs.length / 4)];
  let g = `<rect x="${X(0)}" y="${T}" width="${(X(q1) - X(0)).toFixed(1)}" height="${h - T - B}" fill="${C.band}"/><text x="${X(0) + 6}" y="${T + 14}" fill="${C.muted}" font-size="11.5" ${F}>choppiest quarter of months</text>`;
  for (let v = Math.ceil(ymn / 20) * 20; v <= ymx; v += 20) g += `<line x1="${L}" x2="${w - Rm}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${v === 0 ? '#47547c' : C.grid}"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" fill="${C.muted}" font-size="11" text-anchor="end" ${F}>${v}R</text>`;
  for (let v = 0; v <= x1; v += 0.05) g += `<text x="${X(v).toFixed(1)}" y="${h - 22}" fill="${C.muted}" font-size="11" text-anchor="middle" ${F}>${v.toFixed(2)}</text>`;
  g += `<text x="${(L + w) / 2}" y="${h - 4}" fill="${C.muted}" font-size="11.5" text-anchor="middle" ${F}>How cleanly the coins trended that month (0 = pure back-and-forth, 1 = straight line)</text>`;
  for (const m of M) { const win = m.R >= 0; g += `<circle cx="${X(m.eff).toFixed(1)}" cy="${Y(m.R).toFixed(1)}" r="5" fill="${win ? C.win : C.panel}" stroke="${win ? C.panel : C.loss}" stroke-width="2" data-tip="${esc(`${MON[+m.m.slice(5) - 1]} ${m.m.slice(0, 4)}\nBots ${sR(m.R)}\nCoin trend score ${m.eff.toFixed(2)}\nBTC ${sp(m.btc)}`)}"/>`; }
  for (const m of M.filter((m) => m.R > 50)) g += `<text x="${(X(m.eff) + 9).toFixed(1)}" y="${(Y(m.R) + 4).toFixed(1)}" fill="${C.text}" font-size="11.5" ${F}>${MON[+m.m.slice(5) - 1]} ${m.m.slice(0, 4)}</text>`;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Monthly result against how trendy the coins were">${g}</svg>`;
}

// ---- tables
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const row = (name, g, maxAbs) => { const wd = Math.min(100, Math.abs(g.avg) / maxAbs * 100);
  return `<tr><td>${name}</td><td class="r">${g.n.toLocaleString('en-US')}</td><td class="r">${pc(g.win)}</td><td class="r"><span class="bar"><i style="width:${wd.toFixed(0)}%;background:${g.avg >= 0 ? C.win : C.loss}"></i></span>${sR(g.avg, 2)}</td><td class="r">${sR(g.early, 2)}</td><td class="r">${sR(g.late, 2)}</td></tr>`; };
const tbl = (title, obj, names) => { const keys = Object.keys(obj).sort(), mx = Math.max(...keys.map((k) => Math.abs(obj[k].avg)));
  return `<h3>${title}</h3><div class="card tw"><table><tr><th></th><th class="r">Trades</th><th class="r">Winners</th><th class="r">Average per trade</th><th class="r">2020–22</th><th class="r">2023–26</th></tr>${keys.map((k) => row(names[k] || k[0].toUpperCase() + k.slice(1), obj[k], mx)).join('')}</table></div>`; };

// ---- numbers used in the text
const o = R.outcome, A = R.after, N = R.N;
const stopShare = o['3 stopped out'].n / N, bigN = o['1 big win (5R+)'].n;
const lossMonths = (a) => a.filter((m) => m.R < 0).length;
const ms = [...R.months].sort((a, b) => a.eff - b.eff), qn = Math.floor(ms.length / 4), choppy = ms.slice(0, qn), rest = ms.slice(qn);
const avgM = (a) => sum(a, (m) => m.R) / a.length;
const BOTL = { bbcore: 'BB-CORE', icore: 'I-CORE', tcore: 'T-CORE' };

// ---- window sections
const winCard = (w, k, kind) => {
  const coins = Object.entries(w.byCoin).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([c, v]) => `${c} ${sR(v)}`).join(', ');
  const mm = w.chart.marks, mw = mm.filter((m) => m.R > 0).length;
  const svg = shot(`${kind}-${k + 1}-${w.main}-${w.from}`, tradeChart(w.chart, { band: [iso(w.from), iso(w.to)], title: `${kind === 'worst' ? 'Loss' : 'Win'} ${k + 1} · ${w.main} · ${d(iso(w.from))} – ${d(iso(w.to), true)}`, sub: `${mm.length} ${w.main} trades closed in these two weeks: ${mw} in profit, ${mm.length - mw} in loss · ${w.chart.hours}-hour candles · price on a log scale` }));
  return `<div class="case"><div class="case-h"><b>${kind === 'worst' ? 'Loss' : 'Win'} ${k + 1}: ${d(iso(w.from), true)} – ${d(iso(w.to), true)}</b><span class="${w.R >= 0 ? 'up' : 'down'}">${sR(w.R)}</span></div>
<p class="d">${w.n} trades closed · ${pc(w.win)} winners · ${w.stops} stopped out · ${w.longs} longs, ${w.n - w.longs} shorts · BTC ${sp(w.btc)} · biggest coins: ${coins}. After entry the price trended our way first in ${w.after[0]}, went sideways in ${w.after[1]} and turned against us first in ${w.after[2]}.</p>
<div class="scroll">${svg}</div></div>`; };
const tradeCard = (t, k) => { const svg = shot(`top-${k + 1}-${t.coin}-${new Date(t.t * 1000).toISOString().slice(0, 10)}`, tradeChart(t.chart, { single: true, title: `${t.coin} ${side(t)} · ${t.bot} · ${sR(t.R)}`, sub: `${d(t.t, true)} to ${d(t.tExit, true)} · held ${Math.round(t.days)} days · price ${sp(t.exit / t.entry - 1)} · ${t.chart.hours}-hour candles, log scale` }));
  return `<div class="case"><div class="case-h"><b>${k + 1}. ${t.coin} ${side(t)} · ${t.bot}</b><span class="up">${sR(t.R)}</span></div><p class="d">${d(t.t, true)} to ${d(t.tExit, true)} (${Math.round(t.days)} days) · ${px(t.entry)} → ${px(t.exit)} (${sp(t.exit / t.entry - 1)}) · BTC ${t.btcUp ? 'above' : 'below'} its 200-day average at entry · coin ${t.preEff < R.effT[0] ? 'quiet' : t.preEff < R.effT[1] ? 'moving normally' : 'already moving hard'} the week before</p><div class="scroll">${svg}</div></div>`; };

const histOrder = ['≤−1.5', '−1', '−0.5–0', '0–1', '1–3', '3–5', '5–10', '10–20', '20+'];
const hist = histOrder.map((k) => ({ k, ...(R.hist[k] || { n: 0, R: 0 }) }));
const afterNames = { trend: 'Trended our way first', chop: 'Went sideways', reversal: 'Turned against us first' };
const top = R.top5;
const bestLong = R.topTrades.filter((t) => t.dir === 1).length, dmin = Math.min(...R.topTrades.map((t) => t.days)), dmax = Math.max(...R.topTrades.map((t) => t.days));
const btcFlat = R.best.filter((w) => w.btc <= 0.03).length, bestCoins = [...new Set(R.best.map((w) => w.main))].join(', ');
const wn = R.worst.map((w) => w.n), ww = R.worst.map((w) => w.win), wr = R.worst.map((w) => w.R), br = R.best.map((w) => w.R);
const L1 = R.side['long, BTC above 200d avg'], L2 = R.side['long, BTC below 200d avg'], S1 = R.side['short, BTC above 200d avg'], S2 = R.side['short, BTC below 200d avg'];
const longAvg = (L1.avg * L1.n + L2.avg * L2.n) / (L1.n + L2.n), shortAvg = (S1.avg * S1.n + S2.avg * S2.n) / (S1.n + S2.n);
const n10 = R.streaks.bbcore.n10 + R.streaks.icore.n10 + R.streaks.tcore.n10;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="robots" content="noindex, nofollow, noarchive">
<title>Where the Bots Win and Lose · Lucid'io</title>
<style>
:root{--bg:#070b16;--panel:#0f1629;--line:#212c4d;--text:#e8ecf6;--muted:#8d9ac0;--blue:#338ced;--win:${C.win};--loss:${C.loss}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;color-scheme:dark}
.wrap{max-width:980px;margin:0 auto;padding:40px 16px 64px}
.eyebrow{font:700 11px/1 ui-monospace,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--blue)}
h1{font-size:clamp(27px,5vw,40px);line-height:1.12;margin:10px 0}h2{font-size:21px;margin:40px 0 4px}h3{font-size:16px;margin:22px 0 6px}
.lead,.d{color:var(--muted);margin:0 0 12px;max-width:800px}.d{font-size:13.5px}.cap{font-size:12px;color:var(--muted);margin:6px 0 0}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;min-width:0}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.kpi .k{font-size:12px;color:var(--muted)}.kpi .v{font-size:28px;font-weight:700;line-height:1.25}.kpi .s{font-size:12px;color:var(--muted);line-height:1.45}
.up{color:var(--win)}.down{color:var(--loss)}
ul{margin:6px 0 0;padding-left:20px}li{margin-bottom:6px}
.scroll,.tw{overflow-x:auto}.scroll svg{display:block;width:100%;min-width:640px;border-radius:8px}.grid2 svg{display:block;width:100%}
table{border-collapse:collapse;width:100%;font-size:13.5px;font-variant-numeric:tabular-nums}th,td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}th{color:var(--muted);font-weight:600;font-size:12.5px}td.r,th.r{text-align:right}
.bar{display:inline-block;width:60px;height:8px;background:#1a2340;border-radius:4px;margin-right:8px;vertical-align:middle;overflow:hidden}.bar i{display:block;height:100%;border-radius:4px}
.case{margin:18px 0 26px}.case-h{display:flex;justify-content:space-between;gap:12px;font-size:15px;margin-bottom:2px}.case-h span{font-weight:700}
.note{border-left:3px solid var(--blue);background:var(--panel);padding:10px 14px;border-radius:0 10px 10px 0;font-size:14px;margin:14px 0}.note.warn{border-color:var(--loss)}
.legend{display:flex;flex-wrap:wrap;gap:18px;font-size:12.5px;color:var(--muted);margin:4px 0 8px}.legend i{display:inline-block;width:18px;height:0;border-top:2px solid;margin-right:6px;vertical-align:middle}
#tip{position:fixed;pointer-events:none;background:#18213b;border:1px solid var(--line);border-radius:8px;padding:7px 10px;font-size:12.5px;white-space:pre-line;display:none;z-index:9;max-width:280px;box-shadow:0 6px 20px #0008}
nav a{color:var(--blue);text-decoration:none;margin-right:14px;font-size:13.5px}code{font-size:12.5px}
@media(max-width:760px){.grid4{grid-template-columns:repeat(2,minmax(0,1fr))}.grid2,.grid3{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
<div class="eyebrow">Research · backtest, not a promise · ${R.to}</div>
<h1>Where the bots make big money, and where they keep getting stopped out</h1>
<p class="lead">All ${N.toLocaleString('en-US')} closed trades of BB-CORE, I-CORE and T-CORE as they run today: the bots' own code with the VPS settings and today's rules, on their live coins, on a simulated MEXC account, ${d(iso(R.from), true)} to ${d(iso(R.to), true)}, with fees, slippage and funding. Combined results use the live split (50 / 25 / 25). R = the amount risked on one trade. Hover over any chart for details.</p>
<nav><a href="#s1">The shape</a><a href="#s2">What the market did</a><a href="#s3">Best weeks</a><a href="#s4">Worst weeks</a><a href="#s5">Biggest trades</a><a href="#s6">Seen in advance?</a><a href="#s7">Months</a><a href="#s8">What to do</a></nav>

<div class="grid4" style="margin-top:18px">
<div class="card kpi"><div class="k">Trades that hit the stop</div><div class="v down">${pc(stopShare)}</div><div class="s">${o['3 stopped out'].n.toLocaleString('en-US')} trades, almost all about −1R each</div></div>
<div class="card kpi"><div class="k">Best 5% of trades</div><div class="v up">${pc(top.R / R.tot)}</div><div class="s">of all profit (${top.n} trades). The other 95% together: ${sR(top.rest, 0)}</div></div>
<div class="card kpi"><div class="k">Price trended our way first</div><div class="v up">${sR(A.trend.avg, 2)}</div><div class="s">per trade, against ${sR(A.reversal.avg, 2)} when it turned against us first</div></div>
<div class="card kpi"><div class="k">Choppiest quarter of months</div><div class="v down">${lossMonths(choppy)} of ${choppy.length}</div><div class="s">lost money, against ${lossMonths(rest)} of ${rest.length} in all other months</div></div></div>

<h2>In short</h2><ul>
<li><b>Losing is the normal state.</b> ${pc(stopShare)} of trades end at the stop. The bots earn because ${bigN} trades (${pc(bigN / N)}) made 5R or more and averaged ${sR(o['1 big win (5R+)'].avg)} each.</li>
<li><b>Big money comes when one coin starts a long, clean run, usually up.</b> ${bestLong === 8 ? 'All 8' : bestLong + ' of the 8'} biggest trades were longs, held ${Math.round(dmin)} to ${Math.round(dmax)} days. In ${btcFlat} of the 6 best two-week stretches Bitcoin was flat or down. The profit came from one coin (${bestCoins}) moving on its own.</li>
<li><b>Big losses come from many entries that turn straight round.</b> The worst two-week stretches had ${Math.min(...wn)} to ${Math.max(...wn)} trades and only ${pc(Math.min(...ww))}–${pc(Math.max(...ww))} winners. Breakouts failed in both directions, so longs and shorts were stopped one after another, in choppy markets and right after sharp turns.</li>
<li><b>Hardly any of this shows before entry.</b> Longs pay much better than shorts (${sR(longAvg, 2)} against ${sR(shortAvg, 2)} per trade). Nothing seen at entry tells a 20R winner from a stop-out.</li>
<li><b>What works is staying in.</b> The losses are capped near −1R. The wins are not, so skipping trades or leaving early mostly costs the big ones.</li></ul>

<h2 id="s1">1. The shape of the results</h2>
<p class="d">Every trade, grouped by its result. The left chart counts trades. The right adds up what each group made or lost.</p>
<div class="grid2"><div class="card">${bars(hist.map((h) => ({ k: h.k, v: h.n, tip: `${h.k}R: ${h.n} trades`, lab: h.k === '−1' ? h.n.toLocaleString('en-US') : '' })), { step: 500, color: () => C.blue, xlab: 'Result of the trade, in R', aria: 'Number of trades by result' })}<p class="cap">Number of trades</p></div>
<div class="card">${bars(hist.map((h) => ({ k: h.k, v: h.R, tip: `${h.k}R: ${h.n} trades, ${sR(h.R, 0)} in total`, lab: ['−1', '20+'].includes(h.k) ? sR(h.R, 0) : '' })), { step: 1000, color: (v) => (v >= 0 ? C.win : C.loss), xlab: 'Result of the trade, in R', aria: 'Total R by result group' })}<p class="cap">Total R from each group (each bot's own R, not split-weighted)</p></div></div>
<div class="card tw" style="margin-top:12px"><table><tr><th>Result group</th><th class="r">Trades</th><th class="r">Share of trades</th><th class="r">Average R</th><th class="r">Combined R (50/25/25)</th></tr>
${Object.entries(o).sort().map(([k, g]) => `<tr><td>${k[2].toUpperCase() + k.slice(3)}</td><td class="r">${g.n.toLocaleString('en-US')}</td><td class="r">${pc(g.n / N)}</td><td class="r">${sR(g.avg, 2)}</td><td class="r">${sR(g.R, 0)}</td></tr>`).join('')}
<tr><td><b>All trades</b></td><td class="r"><b>${N.toLocaleString('en-US')}</b></td><td class="r">100%</td><td class="r">${sR(R.totRaw / N, 2)}</td><td class="r"><b>${sR(R.tot, 0)}</b></td></tr></table></div>
<p class="d" style="margin-top:10px">The best 5% of trades were held a median ${top.medDaysTop.toFixed(0)} days (all trades: ${top.medDaysAll.toFixed(1)}), and in their first week the coin moved in a much straighter line (trend score ${top.medEffTop.toFixed(2)} against ${top.medEffAll.toFixed(2)}). Without the 3 best trades the total is still ${sR(top.best3less, 0)} of ${sR(R.tot, 0)}, so it doesn't hang on a lucky few. It does need the top few hundred.</p>

<h2 id="s2">2. What the market did right after entry (hindsight)</h2>
<p class="d">For each trade, the first 7 days after entry: did the price move 3 ATR (about 1.5 times the stop distance) our way first, 3 ATR against us first, or neither? <b>Hindsight:</b> this looks at prices after entry, so it explains results but is never used as a signal.</p>
<div class="grid3">${['trend', 'chop', 'reversal'].map((k) => `<div class="card kpi"><div class="k">${afterNames[k]}</div><div class="v ${A[k].avg >= 0 ? 'up' : 'down'}">${sR(A[k].R, 0)}</div><div class="s">${A[k].n.toLocaleString('en-US')} trades (${pc(A[k].n / N)}) · ${pc(A[k].win)} winners · ${sR(A[k].avg, 2)} each</div></div>`).join('')}</div>
<div class="card tw" style="margin-top:12px"><table><tr><th>Bot</th>${['trend', 'chop', 'reversal'].map((k) => `<th class="r">${afterNames[k]}: trades · average</th>`).join('')}</tr>
${Object.entries(R.afterBot).map(([b, g]) => `<tr><td>${BOTL[b]}</td>${['trend', 'chop', 'reversal'].map((k) => `<td class="r">${g[k].n} · ${sR(g[k].avg, 2)}</td>`).join('')}</tr>`).join('')}</table></div>
<div class="note">About half of all entries are followed by a real move our way, and those trades make <b>${pc(A.trend.R / R.tot)}</b> of the total. Everything else costs money: a quick turn costs a full stop, and sideways markets bleed slowly through stops and time exits.</div>

<h2 id="s3">3. The six best two-week stretches</h2>
<p class="d">Two-week windows ranked by the combined result of the trades that closed in them (no overlaps). A description of what happened, not a signal. The chart shows the coin that mattered most.</p>
<div class="card tw"><table><tr><th>Window</th><th class="r">Combined</th><th class="r">Trades</th><th class="r">Winners</th><th class="r">Longs</th><th class="r">BTC</th><th>Main coin</th></tr>${R.best.map((w) => `<tr><td>${d(iso(w.from), true)} – ${d(iso(w.to))}</td><td class="r up">${sR(w.R)}</td><td class="r">${w.n}</td><td class="r">${pc(w.win)}</td><td class="r">${w.longs}</td><td class="r">${sp(w.btc)}</td><td>${w.main}</td></tr>`).join('')}</table></div>
${R.best.map((w, k) => winCard(w, k, 'best')).join('')}

<h2 id="s4">4. The six worst two-week stretches: stopped out again and again</h2>
<p class="d">Same method, worst first. Look at the dashed lines: short holds, entries in both directions, one stop after another.</p>
<div class="card tw"><table><tr><th>Window</th><th class="r">Combined</th><th class="r">Trades</th><th class="r">Winners</th><th class="r">Stopped out</th><th class="r">Longs / shorts</th><th class="r">BTC</th><th>Main coin</th></tr>${R.worst.map((w) => `<tr><td>${d(iso(w.from), true)} – ${d(iso(w.to))}</td><td class="r down">${sR(w.R)}</td><td class="r">${w.n}</td><td class="r">${pc(w.win)}</td><td class="r">${w.stops}</td><td class="r">${w.longs} / ${w.n - w.longs}</td><td class="r">${sp(w.btc)}</td><td>${w.main}</td></tr>`).join('')}</table></div>
${R.worst.map((w, k) => winCard(w, k, 'worst')).join('')}
<div class="note warn">The worst stretches cost ${sR(Math.max(...wr), 0)} to ${sR(Math.min(...wr), 0)} combined. The best made ${sR(Math.min(...br), 0)} to ${sR(Math.max(...br), 0)}. That gap is the whole business model: many small, capped losses paid for by a few long runs.</div>

<h2 id="s5">5. The eight biggest single trades</h2>
<p class="d">One per coin and entry date (BB-CORE and T-CORE share entries). Each chart marks the buy, the first stop (the 1R risk) and the exit.</p>
${R.topTrades.map(tradeCard).join('')}

<h2 id="s6">6. Could we have seen it at entry?</h2>
<p class="d">Point-in-time only: each fact uses candles that had closed when the signal fired, and averages from earlier candles. The group cut points (quiet / middle / hard, calm / normal / wild) were set on 2020–22 trades only; 2023–26 is the check on years they weren't picked from.</p>
${tbl('Long or short, and where Bitcoin stood', R.side, {})}
${tbl('How much the coin had already moved in the week before', R.preEff, { '1 low': 'Quiet week before (trend score under ' + R.effT[0].toFixed(2) + ')', '2 middle': 'Middle', '3 high': 'Already moving hard (over ' + R.effT[1].toFixed(2) + ')' })}
${tbl('Volatility at entry against the coin\'s last 3 months', R.vol, { '1 low': 'Calmer than usual', '2 middle': 'Normal', '3 high': 'Wilder than usual' })}
${tbl('With or against the coin\'s own 200-day trend', R.coinWith, {})}
<div class="note"><b>Read it this way:</b> longs average ${sR(longAvg, 2)} per trade against ${sR(shortAvg, 2)} for shorts. <b>Does not hold:</b> the quiet-week-before gap in the second table. Measured one candle earlier it almost disappears (+0.73R quiet against +0.71R after a hard move), so don't build on it. The long / short gap stays the same under that check. <b>What doesn't change:</b> every group still loses most of its trades, so none of these flags a single trade as safe.</div>

<h2 id="s7">7. Months: chop is the enemy</h2>
<p class="d">Each dot is one month: the combined result against how cleanly the coins trended in it. Filled dot = profit, hollow = loss. <b>Hindsight:</b> a month's trend score is only known once it is over.</p>
<div class="card scroll">${scatter()}</div>
<div class="card tw" style="margin-top:12px"><table><tr><th>Months grouped by trend score</th><th class="r">Months</th><th class="r">Lost money</th><th class="r">Average month</th></tr>${[0, 1, 2, 3].map((i) => { const a = ms.slice(Math.floor(i * ms.length / 4), Math.floor((i + 1) * ms.length / 4)); return `<tr><td>${['Choppiest', 'Second', 'Third', 'Trendiest'][i]} quarter (${a[0].eff.toFixed(2)}–${a.at(-1).eff.toFixed(2)})</td><td class="r">${a.length}</td><td class="r">${lossMonths(a)}</td><td class="r ${avgM(a) >= 0 ? 'up' : 'down'}">${sR(avgM(a))}</td></tr>`; }).join('')}</table></div>
<p class="d" style="margin-top:10px">Losing streaks of 10 or more trades in a row: BB-CORE ${R.streaks.bbcore.n10} times (longest ${R.streaks.bbcore.longest}), I-CORE ${R.streaks.icore.n10} (longest ${R.streaks.icore.longest}), T-CORE ${R.streaks.tcore.n10} (longest ${R.streaks.tcore.longest}). </p><h3>Point-in-time check: does last month's choppiness warn about this month?</h3><p class="d">Known on the 1st of each month. Cut points set on 2020–22 months only. <b>Result: it does not.</b> Months that followed a choppy month lost less often than others, so don't pause the bots after a choppy month.</p><div class="card tw"><table><tr><th>On the 1st</th><th class="r">Months</th><th class="r">Lost money</th><th class="r">Average month</th><th class="r">2020–22</th><th class="r">2023–26</th></tr>${Object.entries(R.prevMonth).map(([k, g]) => `<tr><td>${k}</td><td class="r">${g.n}</td><td class="r">${g.lost}</td><td class="r ${g.avg >= 0 ? 'up' : 'down'}">${sR(g.avg)}</td><td class="r">${sR(g.early)} (${g.lostE} of ${g.nE} lost)</td><td class="r">${sR(g.late)} (${g.lostL} of ${g.nL} lost)</td></tr>`).join('')}</table></div>

<h2 id="s8">8. What to do with this</h2><ul>
<li><b>Expect the stop-out runs.</b> 10 or more losses in a row happened ${n10} times across the three bots. A run like that is the bots waiting for the next trend, not a sign they are broken.</li>
<li><b>Never cut the winners short.</b> The money is in trades held for weeks. Earlier studies found that every early-profit and close-all rule lowered the total.</li>
<li><b>Keep risk per trade small enough to sit through a 15-loss run.</b> At 2.5% per trade, 15 stops in a row cost about a third of the account.</li>
<li><b>One lead worth a proper test, not a rule today:</b> lower risk on shorts. It needs a walk-forward test on years it wasn't picked from.</li></ul>
<div class="note warn"><b>Limits.</b> Past prices only. The coins and rules were chosen on this same history, which flatters every year before they were picked. Trades come from the bot-tester run <code>${R.run}</code>: the bots' own code, VPS settings, today's rules for the whole period, simulated MEXC (fills at the next open plus slippage, today's contract sizes; order book depth, late wake-ups and manual trades not simulated). Sections 2, 3, 4, 5 and the month scatter describe what happened and use later prices; only section 6 and the point-in-time month check use nothing but past data. The run logged errors only for 4-hour closes before a coin was listed, which touch no trade. Not advice, and you can lose money.</div>
<p class="d">Files: every trade with its features (columns marked AT_ENTRY or HINDSIGHT) in <code>SB/research/win-loss-cases/trades.csv</code> · chart snapshots in <code>SB/research/win-loss-cases/snapshots/</code> (${snaps.length} charts, SVG and PNG) · code <code>analyze.js</code>, <code>build-report.js</code>.</p>
</div><div id="tip"></div>
<script>const tip=document.getElementById('tip');document.addEventListener('mousemove',e=>{const t=e.target.closest('[data-tip]');if(!t){tip.style.display='none';return}tip.textContent=t.getAttribute('data-tip');tip.style.display='block';const w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.min(innerWidth-w-8,e.clientX+14)+'px';tip.style.top=(e.clientY+h+20>innerHeight?e.clientY-h-10:e.clientY+14)+'px'});</script>
</body></html>`;
fs.writeFileSync(OUT, html);
fs.writeFileSync(path.join(SNAP, 'list.txt'), snaps.join('\n'));
console.log('wrote', OUT, html.length, 'bytes,', snaps.length, 'snapshots');
