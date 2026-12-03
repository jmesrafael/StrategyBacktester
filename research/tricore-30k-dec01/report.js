// Builds REPORT.md and ledger/reports/tricore-30k.html: TRI-CORE with no $ risk cap, the actual past test (real bot code) and its probabilities.
//   node report.js        (needs out/nocap*.json from run.js; realism.js does the statistics)
'use strict';
const fs = require('fs'), path = require('path');
const R = require('./realism.js');
const { monthSummaryHtml, monthSummaryCss } = require('./month-summary.js');
const { peaksHtml, peaksCss } = require('./peaks.js');
const OUT = path.join(__dirname, 'out'), { PHP, START } = R, YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
const load = (n) => JSON.parse(fs.readFileSync(path.join(OUT, n + '.json'), 'utf8'));
const Y = {}; for (const y of YEARS) Y[y] = load(`nocap_${y}-01-01_${y === 2026 ? '2026-11-30' : y + 1 + '-01-01'}`);
const C = load('nocap_2020-01-01_2026-11-30'), F = load('nocap-flat_2020-01-01_2026-11-30');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NAME = { bbcore: 'BB-CORE', icore: 'I-CORE', tcore: 'T-CORE' };
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const dstr = (t) => { const d = new Date(t * 1000); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
const n0 = (v) => Math.round(v).toLocaleString('en-US');
const peso = (v) => (v < 0 ? '−₱' : '₱') + n0(Math.abs(v));
const short = (v) => { const a = Math.abs(v); return '₱' + (a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M' : a >= 1e4 ? Math.round(v / 1e3) + 'K' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : Math.round(v)); };
const gain = (v) => (v >= 0 ? '+' : '−') + '₱' + n0(Math.abs(v));
const pct = (v, d = 0) => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) + '%';
const fall = (v) => '−' + (v * 100).toFixed(1) + '%';
const chance = (v) => (v > 0 && v < 0.005 ? 'under 1%' : v > 0.995 && v < 1 ? 'over 99%' : Math.round(v * 100) + '%');
const num = (v, d = 2) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const winRate = (a) => (a.length ? Math.round((100 * a.filter((x) => x.R > 0).length) / a.length) + '%' : '-');

// ---- series ([time, pesos]) and calendar periods
const series = (r) => [...r.equity.map(([t, v]) => [t, v * PHP]), [r.to + 1, r.endUsd * PHP]];
function drop(s) { let hi = -Infinity, hiT = 0, best = { d: 0, from: 0, to: 0 }; for (const [t, v] of s) { if (v > hi) { hi = v; hiT = t; } const d = 1 - v / hi; if (d > best.d) best = { d, from: hiT, to: t }; } return best; }
function periods(s, key, trades) {
  const end = C.to, list = [];
  for (const [t, v] of s) { const k = key(t); if (!list.length || list.at(-1).k !== k) { if (list.length) { list.at(-1).end = v; list.at(-1).pts.push([t, v]); } if (t > end) break; list.push({ k, start: v, pts: [] }); } list.at(-1).pts.push([t, v]); }
  list.at(-1).end = s.at(-1)[1];
  for (const p of list) { p.gain = p.end - p.start; p.ret = p.end / p.start - 1; p.dd = drop(p.pts).d; if (trades) p.trades = trades.filter((x) => key(x.tExit) === p.k); }
  return list;
}
const yearKey = (t) => new Date(t * 1000).getUTCFullYear(), monthKey = (t) => iso(t).slice(0, 7);
const dd = (s) => { let hi = 0; return s.map(([t, v]) => { hi = Math.max(hi, v); return [t, (v / hi - 1) * 100]; }); };
const yl = (y) => (y === 2020 ? '2020*' : y === 2026 ? '2026**' : String(y));
const END = dstr(C.to);

// ---- 1) the outlook: probabilities built from the past test's own days
const BK = R.bootstrap(1), H1 = BK.horizons[0];
const Q = ['p5', 'p25', 'p50', 'p75', 'p95'];
const yrs = (h) => h.years + (h.years > 1 ? ' years' : ' year');
const T12 = { head: ['₱30,000 put in now', 'Bad luck (1 in 20 is worse)', 'Lower quarter', 'Middle result', 'Upper quarter', 'Good luck (1 in 20 is better)'],
  rows: BK.horizons.map((h) => [yrs(h), ...Q.map((k) => peso(h[k]))]), total: ['Total (3 years)', ...Q.map((k) => peso(BK.horizons.at(-1)[k]))] };
const CK = ['lose', 'half', 'x2', 'x5', 'dd30', 'dd50'];
const TEND = { head: ['Chance', 'Ends below ₱30,000', 'Ends below ₱15,000', 'Ends at ₱60,000 or more', 'Ends at ₱150,000 or more', 'Falls 30% on the way', 'Falls 50% on the way'],
  rows: BK.horizons.map((h) => [yrs(h), ...CK.map((k) => chance(h[k]))]), total: ['Total (3 years)', ...CK.map((k) => chance(BK.horizons.at(-1)[k]))] };

// ---- 2) 2026
const s26 = series(Y[2026]), m26 = periods(s26, monthKey, Y[2026].trades), e26 = Y[2026].endUsd * PHP;
const mName = (k) => MON[+k.slice(5) - 1] + (k === monthKey(C.to) ? ' (to Nov 30)' : '');
const T26 = { head: ['Month 2026', 'Gain / loss', 'Change', 'End balance', 'Worst fall', 'Trades', 'Wins'],
  rows: m26.map((m) => [mName(m.k), gain(m.gain), pct(m.ret, 1), peso(m.end), fall(m.dd), m.trades.length, winRate(m.trades)]),
  total: ['Total', gain(e26 - START), pct(e26 / START - 1, 1), peso(e26), fall(drop(s26).d), sum(m26, (m) => m.trades.length), winRate(Y[2026].trades)] };

// ---- 3) each year alone
const yr = YEARS.map((y) => { const a = series(Y[y]); return { y, a, end: a.at(-1)[1], dd: drop(a), trades: Y[y].trades }; });
const allT = yr.flatMap((r) => r.trades);
const TY = { head: ['Year (fresh ₱30,000)', 'End balance', 'Gain / loss', 'Return', 'Worst fall', 'Trades', 'Wins'],
  rows: yr.map((r) => [yl(r.y), peso(r.end), gain(r.end - START), pct(r.end / START - 1), fall(r.dd.d), r.trades.length, winRate(r.trades)]),
  total: ['Total (7 separate starts, ₱210,000 in)', peso(sum(yr, (r) => r.end)), gain(sum(yr, (r) => r.end - START)), pct(sum(yr, (r) => r.end) / (7 * START) - 1), fall(Math.max(...yr.map((r) => r.dd.d))), n0(allT.length), winRate(allT)] };
const yrDown = yr.filter((r) => r.end < START).length;

// ---- 4) why: evidence, trade statistics, costs, liquidity, checks
const bots = Object.keys(R.W);
const TS = R.tradeStats(C);
const stRow = (n, s) => [n, n0(s.n), Math.round(100 * s.win) + '%', '+' + num(s.avgWin) + 'R', num(s.avgLoss) + 'R', '+' + num(s.avg) + 'R', num(s.mid) + 'R', Math.round((100 * s.top) / s.tot) + '%', s.streak];
const TST = { head: ['Past test, 2020 to now', 'Trades', 'Wins', 'Average win', 'Average loss', 'Average trade', 'Middle trade', 'Net profit that came from the best 5% of trades', 'Longest losing run'], rows: bots.map((b) => stRow(NAME[b], TS[b])), total: stRow('Total', TS.all) };
const TCOST = { head: ['Costs in the compounded past test (already taken off)', 'Amount'], rows: [['Exchange fees (0.05% a fill)', peso(C.totals.fees * PHP)], ['Funding (minus = paid)', gain(C.totals.funding * PHP)], ['Slippage (grows with order size)', peso(C.slip.cost * PHP)]], total: ['Total costs', peso((C.totals.fees - C.totals.funding + C.slip.cost) * PHP)] };
const TLQ = { head: ['Coin', 'MEXC volume compared with Binance (last 4 months)'], rows: R.liq.map((l) => [l.coin, Math.round(100 * l.ratio) + '%']), total: ['Total (middle coin)', Math.round(100 * [...R.liq].sort((a, b) => a.ratio - b.ratio)[R.liq.length >> 1].ratio) + '%'] };
const chk = YEARS.map((y) => [y, R.history(1, y).at(-1)[1], Y[y].endUsd * PHP]);
const TCHK = { head: ['Check of the method: full past result rebuilt', 'Rebuilt by the statistics model', 'The real bot code', 'Difference'], rows: chk.map(([y, a, b]) => [yl(y), peso(a), peso(b), pct(a / b - 1, 1)]), total: ['Total', peso(sum(chk, (c) => c[1])), peso(sum(chk, (c) => c[2])), pct(sum(chk, (c) => c[1]) / sum(chk, (c) => c[2]) - 1, 1)] };

// ---- 5) compounded
const cs = { back: series(C) }, cy = { back: periods(cs.back, yearKey, C.trades) };
const cEnd = { back: cs.back.at(-1)[1] }, cDrop = { back: drop(cs.back) };
const TC = { head: ['End of year', 'Balance', 'Gain that year', 'Return', 'Worst fall', 'Trades', 'Wins'],
  rows: cy.back.map((p) => [p.k === 2026 ? 'Nov 30, 2026' : String(p.k), peso(p.end), gain(p.gain), pct(p.ret), fall(p.dd), p.trades.length, winRate(p.trades)]),
  total: ['Total', peso(cEnd.back), gain(cEnd.back - START), pct(cEnd.back / START - 1), fall(cDrop.back.d), n0(C.trades.length), winRate(C.trades)] };
const months = (id, title) => { const ms = periods(cs[id], monthKey); return { head: [title, ...MON, 'Year'],
  rows: cy[id].map((p) => [String(p.k), ...MON.map((_, i) => { const m = ms.find((x) => x.k === `${p.k}-${String(i + 1).padStart(2, '0')}`); return m ? pct(m.ret) : '-'; }), pct(p.ret)]),
  total: ['Total', ...MON.map((_, i) => { const a = ms.filter((x) => +x.k.slice(5) === i + 1); return `${a.filter((x) => x.ret > 0).length}/${a.length} up`; }), pct(cEnd[id] / START - 1)] }; };
const MB = months('back', 'Past test');

const readFirst = [
  `All figures are the actual past test: the real BB-CORE, I-CORE and T-CORE code on today's rules and coins, no dollar cap on risk, with fees, funding and slippage taken off.`,
  `Started January 2026, ₱30,000 became ${peso(e26)} by ${END}. Starting fresh each year, ${yrDown} of 7 years ended below ₱30,000.`,
  `For the year ahead, reshuffling the past test's own days gives a middle result of ${peso(H1.p50)}, a ${chance(H1.lose)} chance of ending below ₱30,000 and a ${chance(H1.dd50)} chance of a fall of half or more on the way.`];
const limits = [
  'The probabilities assume future days look like days from 2020 to 2026, reshuffled. A market unlike anything in those years is not covered.',
  'The coins and rules were chosen with 2020 to 2026 in view. Live results are the test of how much of this holds.',
  'Most trades lose a little and a few large winners pay for them, so short stretches can sit well below the average.',
  "The bots' drawdown halt is not applied in the statistics: in a bad stretch a bot would stop itself, which limits further loss and also stops any recovery until restarted.",
  'Not included: the 20% investor fee, taxes, peso exchange-rate changes (fixed at ₱58 a dollar), exchange outages, liquidation, deposits and withdrawals.'];
const method = [
  'Past test: the real code of BB-CORE, I-CORE and T-CORE (the copy on the work PC, taken as the live version) on a simulated MEXC account, one 4-hour candle at a time, with today\'s rules and coins, and no dollar limit on the risk of a trade.',
  '₱30,000 = $517.24, split 50 / 25 / 25, rebalanced every quarter. Each trade risks 2.5% of its bot\'s share, stepping down to 2.0% and 1.5% as the account grows.',
  'Costs: 0.05% fee on every fill, funding rates, and slippage of at least 0.02% that grows with the order size against daily volume (square-root rule).',
  'Probabilities: 20,000 possible futures, each built from 30-day blocks drawn at random from 2020 to 2026 (block bootstrap).',
  'Candles: Binance USDT-M futures; contract sizes are today\'s MEXC sizes. A live check on Nov 14 to Dec 1 matched 16 of 16 entries and 14 of 15 exits.',
  `* 2020: most coins were not listed yet (SOL and NEAR from late 2020, GALA from 2021, ARB and SUI from 2023). ** 2026 runs to ${END}.`];

// ---- markdown
const md = (t) => ['| ' + t.head.join(' | ') + ' |', '|' + t.head.map((_, i) => (i ? '---:' : '---')).join('|') + '|', ...t.rows.map((r) => '| ' + r.join(' | ') + ' |'), '| ' + t.total.map((c) => `**${c}**`).join(' | ') + ' |'].join('\n');
fs.writeFileSync(path.join(__dirname, 'REPORT.md'), ['# ₱30,000 on TRI-CORE, no risk cap: past test and outlook (to ' + END + ')', '', ...readFirst.map((c) => '- ' + c), '',
  '## 1. Outlook from here', '', md(T12), '', md(TEND), '', '## 2. Started January 2026', '', md(T26), '', '## 3. Each year starting fresh', '', md(TY), '',
  '## 4. How it was tested', '', md(TST), '', md(TCHK), '', md(TCOST), '', md(TLQ), '', ...limits.map((c) => '- ' + c), '', ...method.map((c) => '- ' + c), '',
  '## 5. All years compounded', '', md(TC), '', md(MB), ''].join('\n'));

// ---- html
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const sign = (c) => (/^\+[₱\d]/.test(c) ? ' up' : /^−[₱\d]/.test(c) ? ' down' : '');
const table = (t, wrap = false) => `<div class="card tw${wrap ? ' wrapt' : ''}"><table><tr>${t.head.map((h, i) => `<th${i ? ' class="r"' : ''}>${esc(h)}</th>`).join('')}</tr>${[...t.rows, t.total].map((r, j) => `<tr${j === t.rows.length ? ' class="tot"' : ''}>${r.map((c, i) => `<td${i ? ` class="r${sign(String(c))}"` : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
const heat = (t) => `<div class="card tw"><table class="heat"><tr>${t.head.map((h, i) => `<th>${i ? h : 'Year'}</th>`).join('')}</tr>${t.rows.map((r) => `<tr>${r.map((c, i) => { if (!i) return `<td>${c}</td>`; if (c === '-') return '<td class="na">·</td>'; const v = parseFloat(c.replace('−', '-').replace(/[+%,]/g, '')), a = Math.min(0.75, 0.12 + Math.abs(v) / (i === 13 ? 600 : 90)); return `<td style="background:rgba(${c.startsWith('−') ? '224,72,72' : '34,170,94'},${a.toFixed(2)})"${i === 13 ? ' class="yr"' : ''}>${c}</td>`; }).join('')}</tr>`).join('')}<tr class="tot">${t.total.map((c) => `<td class="${sign(String(c)).trim()}">${c}</td>`).join('')}</tr></table></div>`;
const paint = (s) => s.replace(/[+−]₱?\d[\d,]*(?:\.\d+)?[%KMB]?/g, (m) => `<span class="${m[0] === '+' ? 'up' : 'down'}">${m}</span>`);
const COL = { back: '#3987e5' }, LAB = { back: 'Past test' };
const S1 = (a) => [{ name: LAB.back, color: COL.back, pts: a }];
const legend = () => '';
const CHARTS = [];
function logTicks(lo, hi) { const t = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) t.push(10 ** e); if (t.length > 1 && hi < t.at(-1) / 3) t[t.length - 1] /= 3; return t; }
function line(list, { log = false, h = 300, fmt = short, ticks, label, xTick = 'year', bands = false, heads = null }) {
  const w = 920, L = 64, Rm = 78, T = heads ? 66 : 14, Bm = 26;
  const all = list.flatMap((s) => s.pts), t0 = Math.min(...all.map((p) => p[0])), t1 = Math.max(...all.map((p) => p[0]));
  let lo = Math.min(...all.map((p) => p[1])), hi = Math.max(...all.map((p) => p[1]));
  const f = log ? Math.log10 : (v) => v;
  if (!ticks) {
    if (log) ticks = logTicks(lo, hi);
    else { const raw = (hi - Math.min(0, lo)) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw); ticks = []; for (let v = Math.floor(Math.min(0, lo) / step) * step; v < hi + step; v += step) ticks.push(v); }
  }
  lo = Math.min(...ticks); hi = Math.max(...ticks);
  const x = (t) => L + ((w - L - Rm) * (t - t0)) / (t1 - t0), y = (v) => T + (h - T - Bm) * (1 - (f(v) - f(lo)) / (f(hi) - f(lo)));
  let g = ticks.map((v) => `<line x1="${L}" x2="${w - Rm}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"/><text x="${L - 7}" y="${(y(v) + 4).toFixed(1)}" class="ax" text-anchor="end">${fmt(v)}</text>`).join('');
  if (bands) {
    const jan = (yy) => Date.UTC(yy, 0, 1) / 1000, ys = YEARS.filter((yy) => jan(yy) < t1 - 5 * 86400 && jan(yy + 1) > t0 + 5 * 86400);
    ys.forEach((yy, i) => { const a = x(Math.max(t0, jan(yy))), b = x(Math.min(t1, jan(yy + 1))), top = heads ? 2 : T;
      if (i % 2) g += `<rect x="${a.toFixed(1)}" y="${top}" width="${(b - a).toFixed(1)}" height="${h - Bm - top}" class="band"/>`;
      g += `<line x1="${a.toFixed(1)}" x2="${a.toFixed(1)}" y1="${top}" y2="${h - Bm}" class="yline"/>` + (i === ys.length - 1 ? `<line x1="${b.toFixed(1)}" x2="${b.toFixed(1)}" y1="${top}" y2="${h - Bm}" class="yline"/>` : '') + `<text x="${((a + b) / 2).toFixed(1)}" y="${h - 8}" class="ax" text-anchor="middle">${yl(yy)}</text>`;
      if (heads) g += heads(yy, (a + b) / 2); });
  } else {
    for (let yy = 2019; yy <= 2027; yy++) for (let mm = 0; mm < 12; mm += xTick === 'year' ? 12 : 1) { const t = Date.UTC(yy, mm, 1) / 1000; if (t >= t0 && t <= t1) g += `<text x="${x(t).toFixed(1)}" y="${h - 8}" class="ax" text-anchor="middle">${xTick === 'year' ? yy : MON[mm]}</text>`; }
  }
  const data = list.map((s) => { const step = Math.max(1, Math.floor(s.pts.length / 700)); return { ...s, pts: s.pts.filter((_, i) => i % step === 0 || i === s.pts.length - 1) }; });
  const ends = data.map((s) => ({ s, y: y(s.pts.at(-1)[1]) })).sort((a, b) => a.y - b.y);
  if (ends.length === 2 && ends[1].y - ends[0].y < 15) { const mid = (ends[0].y + ends[1].y) / 2; ends[0].y = mid - 8; ends[1].y = mid + 8; }
  g += data.map((s) => `<path d="${s.pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`).join('');
  g += ends.map((e) => `<circle cx="${x(e.s.pts.at(-1)[0]).toFixed(1)}" cy="${y(e.s.pts.at(-1)[1]).toFixed(1)}" r="4" fill="${e.s.color}" class="ring"/><text x="${w - Rm + 9}" y="${(e.y + 4).toFixed(1)}" class="lbl">${fmt(e.s.pts.at(-1)[1])}</text>`).join('');
  const id = CHARTS.length;
  CHARTS.push({ L, R: w - Rm, w, t0, t1, kind: fmt === short ? 'peso' : 'pct', s: data.map((s) => ({ n: s.name, c: s.color, p: s.pts.map(([t, v]) => [t, Math.round(v * 1000) / 1000]) })) });
  return `<div class="card">${list.length > 1 ? legend() : ''}<div class="scroll"><svg viewBox="0 0 ${w} ${h}"${heads ? ' style="min-width:880px"' : ''} data-c="${id}" role="img" aria-label="${label}">${g}<line class="cross" y1="${T}" y2="${h - Bm}" x1="-9" x2="-9"/></svg></div></div>`;
}
// possible futures of one case: middle line, half of the outcomes (dark), 9 in 10 outcomes (light)
function fan(F5, color, label) {
  const w = 920, h = 320, L = 64, Rm = 78, T = 14, Bm = 26, n = F5.length - 1;
  const ticks = logTicks(Math.min(...F5.map((a) => a[0])), Math.max(...F5.map((a) => a[4]))), lo = ticks[0], hi = ticks.at(-1);
  const x = (i) => L + ((w - L - Rm) * i) / n, y = (v) => T + (h - T - Bm) * (1 - (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)));
  let g = ticks.map((v) => `<line x1="${L}" x2="${w - Rm}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"/><text x="${L - 7}" y="${(y(v) + 4).toFixed(1)}" class="ax" text-anchor="end">${short(v)}</text>`).join('');
  for (let i = 0; i <= n; i += 6) g += `<text x="${x(i).toFixed(1)}" y="${h - 8}" class="ax" text-anchor="middle">${i ? 'month ' + i : 'now'}</text>`;
  const area = (a, b, op) => `<path d="${F5.map((q, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(q[b]).toFixed(1)).join('')}${[...F5.keys()].reverse().map((i) => 'L' + x(i).toFixed(1) + ' ' + y(F5[i][a]).toFixed(1)).join('')}Z" fill="${color}" opacity="${op}"/>`;
  g += area(0, 4, 0.16) + area(1, 3, 0.3) + `<line x1="${L}" x2="${w - Rm}" y1="${y(START)}" y2="${y(START)}" class="ref"/><path d="${F5.map((q, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(q[2]).toFixed(1)).join('')}" fill="none" stroke="${color}" stroke-width="2"/>`;
  for (const k of [4, 2, 0]) g += `<text x="${w - Rm + 9}" y="${(y(F5[n][k]) + 4).toFixed(1)}" class="lbl">${short(F5[n][k])}</text>`;
  F5.forEach((q, i) => { g += `<rect x="${(x(i) - (w - L - Rm) / n / 2).toFixed(1)}" y="${T}" width="${((w - L - Rm) / n).toFixed(1)}" height="${h - T - Bm}" fill="transparent" data-tip="${i ? 'Month ' + i : 'Now'}\nGood luck (1 in 20): ${peso(q[4])}\nUpper quarter: ${peso(q[3])}\nMiddle: ${peso(q[2])}\nLower quarter: ${peso(q[1])}\nBad luck (1 in 20): ${peso(q[0])}"/>`; });
  return `<div class="card"><div class="legend"><span><i style="background:${color}"></i>${label}: middle line, dark band = half of outcomes, light band = 9 in 10 outcomes</span><span>Dashed: ₱30,000</span></div><div class="scroll"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Range of possible futures">${g}</svg></div></div>`;
}
function bars(rows) {
  const w = 920, h = 300, L = 64, Rm = 12, T = 30, Bm = 26;
  const hi0 = Math.max(...rows.map((r) => r.end)), mag = 10 ** Math.floor(Math.log10(hi0 / 4)), step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= hi0 / 4), hi = Math.ceil(hi0 / step) * step;
  const y = (v) => T + (h - T - Bm) * (1 - v / hi), gw = (w - L - Rm) / rows.length, bw = 40;
  let g = ''; for (let v = 0; v <= hi + 1; v += step) g += `<line x1="${L}" x2="${w - Rm}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'grid' : 'base'}"/><text x="${L - 7}" y="${y(v) + 4}" class="ax" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r, i) => { const c = L + gw * i + gw / 2, x = c - bw / 2, top = y(r.end), hh = y(0) - top, rr = Math.min(4, hh), col = r.end >= START ? '#3fce7c' : '#f47272';
    g += `<path d="M${x} ${y(0)}v${-(hh - rr)}q0 ${-rr} ${rr} ${-rr}h${bw - 2 * rr}q${rr} 0 ${rr} ${rr}v${hh - rr}z" fill="${col}" data-tip="${yl(r.y)}: ${peso(r.end)} (${pct(r.end / START - 1)})"/><text x="${c}" y="${top - 6}" class="val" text-anchor="middle">${short(r.end)}</text>`;
    g += `<text x="${c}" y="${h - 8}" class="ax" text-anchor="middle">${yl(r.y)}</text>`; });
  g += `<line x1="${L}" x2="${w - Rm}" y1="${y(START)}" y2="${y(START)}" class="ref"/>`;
  return `<div class="card"><div class="legend"><span><i style="background:#3fce7c"></i>Ended above ₱30,000</span><span><i style="background:#f47272"></i>Ended below</span><span>Dashed: ₱30,000</span></div><div class="scroll"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="End value of ₱30,000 in each year">${g}</svg></div></div>`;
}
const kpi = (k, v, s) => `<div class="card kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${paint(s)}</div></div>`;
const ul = (a) => `<ul>${a.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`;
const curves = yr.map((r) => `<h3>${paint(`${yl(r.y)}: ${peso(r.end)} (${pct(r.end / START - 1)})`)}</h3><p class="d">${paint(`Deepest fall: ${fall(r.dd.d)} (${dstr(r.dd.from)} to ${dstr(r.dd.to)}).`)}</p>${line(S1(r.a), { h: 260, xTick: 'month', label: `Account value in ${r.y}` })}`).join('\n');
const head = (y, cx) => `<text x="${cx.toFixed(1)}" y="15" class="lbl" text-anchor="middle">${yl(y)}</text>` + ['back'].map((k, i) => { const p = cy[k].find((q) => q.k === y); return `<text x="${cx.toFixed(1)}" y="${36 + i * 17}" class="val" text-anchor="middle">${short(p.end)} <tspan class="${p.ret >= 0 ? 'up' : 'down'}">${pct(p.ret)}</tspan></text>`; }).join('');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>₱30,000 on TRI-CORE · Lucid'io</title>
<style>
:root{--bg:#070b16;--panel:#0f1629;--line:#212c4d;--grid:#1c2644;--text:#e8ecf6;--muted:#8d9ac0;--blue:#338ced}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;color-scheme:dark}
.wrap{max-width:980px;margin:0 auto;padding:40px 16px 64px}
.eyebrow{font:700 11px/1 ui-monospace,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--blue)}
h1{font-size:clamp(27px,5vw,40px);line-height:1.12;margin:10px 0}h2{font-size:21px;margin:36px 0 4px}h3{font-size:15px;margin:22px 0 4px}
.lead,.d{color:var(--muted);margin:0 0 12px;max-width:790px}.d{font-size:13.5px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px;min-width:0;margin-top:12px}
.grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.grid4 .card{margin-top:0}
.kpi .k{font-size:12px;color:var(--muted)}.kpi .v{font-size:27px;font-weight:700;line-height:1.3}.kpi .s{font-size:12px;color:var(--muted);line-height:1.45}
ul{margin:6px 0 0;padding-left:20px}li{margin-bottom:5px}
.scroll,.tw{overflow-x:auto}.scroll svg{display:block;width:100%;min-width:640px}
svg .grid{stroke:var(--grid);stroke-width:1}svg .base{stroke:#47547c;stroke-width:1}svg .ref{stroke:var(--text);stroke-width:1;stroke-dasharray:4 4;opacity:.7}svg .band{fill:#fff;opacity:.028}svg .yline{stroke:#47547c;stroke-width:1;stroke-dasharray:3 4}svg tspan.up{fill:#3fce7c}svg tspan.down{fill:#f47272}svg .cross{stroke:var(--muted);stroke-width:1}svg .ring{stroke:var(--panel);stroke-width:2}
svg text{font-family:inherit}svg .ax{font-size:11.5px;fill:var(--muted);font-variant-numeric:tabular-nums}svg .val{font-size:11px;fill:var(--text)}svg .lbl{font-size:12px;fill:var(--text);font-weight:600}svg path[data-tip]:hover{filter:brightness(1.25)}
.legend{display:flex;flex-wrap:wrap;gap:16px;font-size:12.5px;color:var(--muted);margin-bottom:8px}.legend i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px;vertical-align:-1px}
table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}th{font-size:11.5px;color:var(--muted);font-weight:600;text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:bottom}th.r{text-align:right}
td{padding:6px 8px;border-bottom:1px solid #1a2442}.r{text-align:right;white-space:nowrap}td:first-child{min-width:110px}.wrapt .r{white-space:normal;text-align:left}tr.tot td{font-weight:700;border-top:1px solid #47547c;border-bottom:0}.up{color:#3fce7c}.down{color:#f47272}
table.heat{border-collapse:separate;border-spacing:2px;min-width:720px}table.heat th,table.heat td{text-align:center;border:0;border-radius:4px;padding:6px 3px;font-size:12px;min-width:0}table.heat td.na{color:var(--muted)}table.heat td.yr{font-weight:700}
.nav{display:flex;gap:16px;flex-wrap:wrap;font-size:13.5px}.nav a{color:var(--blue)}
#tip{position:fixed;display:none;pointer-events:none;background:#1b2543;border:1px solid #47547c;border-radius:8px;padding:6px 10px;font-size:12.5px;max-width:280px;z-index:9;white-space:pre-line}
@media(max-width:760px){.grid4{grid-template-columns:repeat(2,minmax(0,1fr))}.kpi .v{font-size:22px}}
${monthSummaryCss}
${peaksCss}
</style></head><body><div class="wrap">
<div class="eyebrow">Research · backtest, not a promise · Dec 1, 2026</div>
<h1>₱30,000 on TRI-CORE: the past test since 2020</h1>
<p class="lead">BB-CORE, I-CORE and T-CORE with no dollar limit on the risk of a trade: the real bot code on today's rules and coins, after fees, funding and slippage. The outlook, 2026, each year since 2020, and everything compounded. No bot was changed.</p>
<p class="nav"><a href="#s1">Outlook</a><a href="#s2">2026</a><a href="#s3">Each year</a><a href="#s4">How it was tested</a><a href="#s5">Yearly curves</a><a href="#s6">All years together</a><a href="#s7">Peaks by month</a></p>
<div class="grid4">
${kpi('Started Jan 2026', short(e26), `${pct(e26 / START - 1)} to ${END}`)}
${kpi('Compounded since Jan 2020', short(cEnd.back), `worst fall on the way ${fall(cDrop.back.d)}`)}
${kpi('Next 12 months: middle result', short(H1.p50), `9 in 10 between ${short(H1.p5)} and ${short(H1.p95)}`)}
${kpi('Chance of ending the year below ₱30,000', chance(H1.lose), `${chance(H1.dd50)} chance of a fall of half on the way`)}
</div>
<div class="card"><b>Read this first</b>${ul(readFirst)}</div>

<h2 id="s1">1. Outlook from here</h2><p class="d">₱30,000 put in now, nothing added or withdrawn. 20,000 possible futures, each built from 30-day stretches of the past test drawn at random.</p>
<h3>Range of possible futures over three years</h3>${fan(BK.fan, COL.back, 'Past test reshuffled')}
${table(T12)}${table(TEND)}

<h2 id="s2">2. Started January 2026 with ₱30,000</h2>
${line(S1(s26), { xTick: 'month', label: 'Account value in 2026' })}
${table(T26)}

<h2 id="s3">3. Each year starting fresh with ₱30,000</h2><p class="d">Each year is its own test: ₱30,000 put in on January 1, read on December 31. ${yrDown} of 7 years end below ₱30,000.</p>
${bars(yr)}${table(TY)}

<h2 id="s4">4. How it was tested</h2>
<h3>How the bots make money</h3><p class="d">Most trades lose a little; a few large winners pay for them. Missing or weakening those few changes the result a lot.</p>${table(TST)}
<h3>Does the statistics model agree with the real bot code?</h3><p class="d">With nothing removed, the model should rebuild each past year. Small differences are expected.</p>${table(TCHK)}
${table(TCOST)}<h3>How thin MEXC is</h3>${table(TLQ)}
<div class="card"><b>Limits</b>${ul(limits)}</div><div class="card"><b>How it was tested</b>${ul(method)}</div>

<h2 id="s5">5. Equity curve of each year, starting fresh with ₱30,000</h2><p class="d">Account value through each year. Each chart has its own scale, so compare the peso labels, not the heights.</p>
${curves}

<h2 id="s6">6. All years together: the bird's-eye view</h2><p class="d">One ₱30,000 account from January 2020, nothing withdrawn, each year carrying into the next. Vertical lines mark the years. Above each year: the balance at its end and that year's gain. Each step up the scale is ten times the one below. Late in the run single orders reach millions of dollars; slippage grows with order size, but orders that large on MEXC may fill worse than modelled.</p>
${line(S1(cs.back), { log: true, h: 430, bands: true, heads: head, label: 'Compounded account value since 2020, year by year' })}
<h3>Fall from the highest point so far, year by year</h3>${line(S1(dd(cs.back)), { h: 220, bands: true, ticks: [-100, -75, -50, -25, 0], fmt: (v) => Math.round(v) + '%', label: 'Fall from the high, year by year' })}
<h3>Compounded totals</h3>${table(TC)}
<h3>Every month</h3>${heat(MB)}
${monthSummaryHtml(MB.rows)}
${peaksHtml()}
</div><div id="tip"></div>
<script>
var C=${JSON.stringify(CHARTS)},tip=document.getElementById('tip'),M='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function show(e,t){tip.textContent=t;tip.style.display='block';var w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.max(4,Math.min(e.clientX+14,innerWidth-w-8))+'px';tip.style.top=Math.min(e.clientY+14,innerHeight-h-8)+'px'}
document.querySelectorAll('svg[data-c]').forEach(function(s){var c=C[s.dataset.c],x=s.querySelector('.cross');
s.addEventListener('pointermove',function(e){var b=s.getBoundingClientRect(),px=(e.clientX-b.left)*c.w/b.width;if(px<c.L||px>c.R)return;var t=c.t0+(px-c.L)/(c.R-c.L)*(c.t1-c.t0),d=new Date(t*1000);
var out=[M[d.getUTCMonth()]+' '+d.getUTCDate()+', '+d.getUTCFullYear()];c.s.forEach(function(r){var lo=0,hi=r.p.length-1;while(lo<hi){var m=(lo+hi+1)>>1;if(r.p[m][0]<=t)lo=m;else hi=m-1}var v=r.p[lo][1];out.push(r.n+': '+(c.kind==='peso'?'₱'+Math.round(v).toLocaleString('en-US'):v.toFixed(1)+'%'))});
x.setAttribute('x1',px);x.setAttribute('x2',px);show(e,out.join('\\n'))});
s.addEventListener('pointerleave',function(){tip.style.display='none';x.setAttribute('x1',-9);x.setAttribute('x2',-9)})});
document.querySelectorAll('[data-tip]').forEach(function(m){m.addEventListener('pointermove',function(e){show(e,m.dataset.tip)});m.addEventListener('pointerleave',function(){tip.style.display='none'})});
</script></body></html>
`;
fs.writeFileSync(path.join(__dirname, '..', '..', '..', fs.existsSync(path.join(__dirname, '..', '..', '..', 'ledger')) ? 'ledger' : 'LDGR', 'reports', 'tricore-30k.html'), html);
console.log(fs.readFileSync(path.join(__dirname, 'REPORT.md'), 'utf8'));
console.log('KPI', JSON.stringify({ H1, e26, cEnd, yrDown }));
