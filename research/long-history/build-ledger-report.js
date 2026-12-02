// build-ledger-report.js: builds ledger/reports/long-term-tricore.html (static admin research report) from the saved study files in this folder
// and adds/updates its entry in ledger/reports/index.json. Run the longterm-*.js and cmp-real.js scripts first. Usage: node build-ledger-report.js
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../../../ledger/reports');
const j = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')), md = f => fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n');
const k30 = j('longterm-30k.json').sort((a, b) => b.A.final - a.A.final), r25 = Object.fromEntries(j('longterm-risk25.json').map(r => [r.coin, r]));
const n0 = v => Math.round(v).toLocaleString('en-US'), sgn = (v, d = 0) => (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(d);
const cls = v => (v > 0 ? 'pos' : v < 0 ? 'neg' : 'flat');
const mdRows = (f, from, to) => md(f).filter(l => l.startsWith('|')).map(l => l.split('|').slice(1, -1).map(s => s.trim().replace(/\*\*/g, '')));
const N = k30.length, START = 30000;
const T = k30.reduce((a, r) => ({ n: a.n + r.n, w: a.w + r.wins, A: a.A + r.A.final, B: a.A + r.A.final, p: a.p + r.A.pos, y: a.y + r.A.yrs, dd: Math.max(a.dd, r.A.dd), ddA: Math.max(a.ddA, r.A.dd) }), { n: 0, w: 0, A: 0, B: 0, p: 0, y: 0, dd: 0, ddA: 0 });
const lose = k30.filter(r => r.A.final < START).length, allpos = k30.filter(r => r.A.pos === r.A.yrs).map(r => r.coin);
const tbl = (head, rows, tot, num = []) => `<table><thead><tr>${head.map((h, i) => `<th${i ? '' : ' style="text-align:left"'}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}${tot ? `<tr class="tot">${tot.map((c, i) => `<td${i ? '' : ' style="text-align:left"'}>${c}</td>`).join('')}</tr>` : ''}</tbody></table>`;
const tr = cells => `<tr>${cells.map((c, i) => `<td${i ? '' : ' style="text-align:left"'}>${c}</td>`).join('')}</tr>`;
// table 1
const t1 = tbl(['#', 'Coin', 'Starts', 'Trades', 'Win rate', 'Years +', 'Final pesos (from ₱30,000)', 'Growth', 'Max drop'],
  k30.map((r, i) => tr([i + 1, `<b>${r.coin}</b>`, r.first, n0(r.n), r.win.toFixed(0) + '%', `${r.A.pos}/${r.A.yrs}`, `<b>₱${n0(r.A.final)}</b>`, `<span class="${cls(r.A.growth)}">${sgn(r.A.growth)}%</span>`, r.A.dd.toFixed(0) + '%'])),
  ['', `TOTAL (${N} coins)`, '', n0(T.n), (T.w / T.n * 100).toFixed(0) + '%', `${T.p}/${T.y}`, '₱' + n0(T.A) + ` (from ₱${n0(N * START)})`, `${sgn((T.A / (N * START) - 1) * 100)}%`, `worst ${T.ddA.toFixed(0)}%`]);
// table 2: by bot (parse LONGTERM-BYBOT.md table 2)
const b = mdRows('LONGTERM-BYBOT.md'), bi = b.findIndex(r => r[0] === 'Bot' && r[1].startsWith('Final pesos (sum)'));
const botRows = b.slice(bi + 2, bi + 6);
const t2 = tbl(['Bot', 'Final pesos (sum, from ₱41,000)', 'Growth', 'Coins where best', 'Coin-years positive', 'Coins above start', 'Worst coin drop'],
  botRows.slice(0, 3).map(r => tr([`<b>${r[0]}</b>`, '₱' + r[1], r[2], r[3], r[4], r[5], r[6]])), ['TOTAL', '', '', botRows[3] ? botRows[3][3] : '41', '', '', '']);
// table 3: yearly % (flat 2.5%, ₱1,000)
const YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], rk = Object.values(r25).sort((a, b) => b.final - a.final);
const yAvg = YEARS.map(y => { const v = rk.filter(r => y in r.pct); return v.length ? { a: v.reduce((s, r) => s + r.pct[y], 0) / v.length, p: v.filter(r => r.pct[y] > 0).length, n: v.length } : null; });
const t3 = tbl(['Coin', ...YEARS, 'Years +'], rk.map(r => tr([`<b>${r.coin}</b>`, ...YEARS.map(y => y in r.pct ? `<span class="${cls(r.pct[y])}">${sgn(r.pct[y])}%</span>` : ''), `${r.pos}/${r.yrs}`])),
  ['AVERAGE / coins +', ...yAvg.map(c => c ? `${sgn(c.a)}% / ${c.p} of ${c.n}` : ''), `${rk.reduce((s, r) => s + r.pos, 0)}/${rk.reduce((s, r) => s + r.yrs, 0)}`]);
// table 4: real vs research
const rv = mdRows('REAL-VS-RESEARCH.md').slice(2);
const t4 = tbl(['Bot', 'Coin', 'Real trades', 'Real R', 'Research trades', 'Research R', 'Real win %', 'Research win %'], rv.slice(0, -1).map(r => tr(r)), rv.at(-1).map((c, i) => i === 1 ? '' : c));
// ZIL
const zil = k30.find(r => r.coin === 'ZIL');
const zilMonths = mdRows('LONGTERM-BYBOT.md').filter(r => /^2026-\d\d$/.test(r[0]) || r[0] === 'TOTAL 2026');
const t5 = tbl(['Month', 'BB-CORE R', 'I-CORE R', 'T-CORE R', 'Trades', 'Mix R', 'Mix % (cumulative)'], zilMonths.map(r => tr(r.map((c, i) => i >= 1 && i !== 4 && i !== 6 ? `<span class="${cls(parseFloat(c))}">${c}</span>` : c))).slice(0, -1), zilMonths.at(-1));
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/icon.svg" type="image/svg+xml"><meta name="robots" content="noindex, nofollow, noarchive">
<title>Long-term TRI-CORE test since 2017 · Lucid'io</title>
<style>
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; background: #f8fafc; }
main { max-width: 1180px; margin: 0 auto; padding: 28px 20px 60px; }
h1 { font-size: 30px; margin: 0 0 6px; letter-spacing: -.4px; } h2 { font-size: 20px; margin: 34px 0 6px; } p, li { font-size: 14px; line-height: 1.6; } .sub { color: #64748b; margin: 0 0 14px; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin: 16px 0; } .kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; } .kpi .v { font-size: 24px; font-weight: 700; } .kpi .k { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: .4px; }
.wrap { overflow-x: auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; } table { width: 100%; border-collapse: collapse; font-size: 12.5px; } th { text-align: right; font-size: 10.5px; text-transform: uppercase; letter-spacing: .3px; color: #64748b; padding: 8px 8px; border-bottom: 1.5px solid #0f172a; white-space: nowrap; position: sticky; top: 0; background: #fff; }
td { text-align: right; padding: 6px 8px; border-bottom: 1px solid #eef2f7; font-variant-numeric: tabular-nums; white-space: nowrap; } tr.tot td { font-weight: 700; border-top: 1.5px solid #0f172a; background: #f1f5f9; }
.pos { color: #15803d; } .neg { color: #dc2626; } .flat { color: #64748b; } .note { background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 10px 14px; font-size: 13px; } .back { font-size: 13px; }
</style></head><body><main>
<a class="back" href="index.html">← All reports</a>
<h1>Long-term TRI-CORE test: ${N} coins, 2017 to Nov 30, 2026</h1>
<p class="sub">BB-CORE + I-CORE + T-CORE rules on 4h candles, ₱30,000 per coin (split 50/25/25), after fees, slippage and funding. Binance spot history is spliced in front of each coin's perpetual listing, so BTC and ETH start in Aug 2017. A test on past prices, not a promise; no bot changed.</p>
<div class="kpis">
<div class="kpi"><div class="v">₱${n0(T.B)}</div><div class="k">${N} coins × ₱30,000 = ₱${n0(N * START)} became (flat 2.5% risk)</div></div>
<div class="kpi"><div class="v">${(T.w / T.n * 100).toFixed(0)}%</div><div class="k">Win rate over ${n0(T.n)} trades: few big winners</div></div>
<div class="kpi"><div class="v">${allpos.join(' · ')}</div><div class="k">Positive in every year</div></div>
<div class="kpi"><div class="v">${lose} of ${N}</div><div class="k">Coins that end below ₱30,000</div></div>
<div class="kpi"><div class="v">${T.dd.toFixed(0)}%</div><div class="k">Worst drop (single coin)</div></div>
</div>
<div class="note"><b>How to read it.</b> Each coin was run alone, with its own ₱30,000. Every trade risks a flat 2.5% of that bot's balance, compounded, with no dollar cap and no risk steps. Before each coin's perpetual listing the test uses spot prices (no funding, a different market); trades open at the splice are dropped. Delisted coins are not included, which flatters the result.</div>

<h2>1. Every coin, from its start until today</h2><p class="sub">Sorted by final pesos. Win rate = share of closed trades that ended above zero after costs.</p>
<div class="wrap">${t1}</div>

<h2>2. Which bot does best</h2><p class="sub">Each bot alone at its full risk on all ${N} coins, ₱1,000 per coin, flat 2.5% risk per trade compounded (no risk steps). T-CORE makes the most (BTC and ETH), BB-CORE is steadiest and best on the most coins.</p>
<div class="wrap">${t2}</div>

<h2>3. Change of the capital per year</h2><p class="sub">₱1,000 per coin at the flat 2.5% risk. A blank means the coin was not trading yet; the first year is partial and 2026 runs to Nov 30. 2023 and 2025 were the hard years.</p>
<div class="wrap">${t3}</div>

<h2>4. The real bot code against the research engine</h2><p class="sub">The same coins from Jan 2020, R per bot and coin. The real bot code (rules v4, VPS settings) made about 8% more R than the research engine behind sections 1 to 3, so those tables are slightly conservative. Only the bots' own live coins can run on the real code.</p>
<div class="wrap">${t4}</div>

<h2>5. ZIL in 2026</h2><p class="sub">ZIL was positive in all ${zil.A.yrs} years (final ₱${n0(zil.A.final)}). MEXC lists ZIL_USDT futures, but turnover is only about $0.2M a day, too thin to trust the fills. 2026 made +3.7% at 2.5% risk, after a losing January to April (down 19% at the low).</p>
<div class="wrap">${t5}</div>

<h2>What this does not tell us</h2>
<ul><li>No dollar cap and no liquidity limit: large balances on thin coins would not fill like this. Use the R columns, not the peso totals, for comparing.</li>
<li>Spot history (2017 to early 2020) is a different market; funding does not exist there.</li>
<li>Sections 1 to 3 use the research engine; section 4 shows it is about 8% lower in R than the real bots. The "bot errors" count in the tester report (43,711) was not investigated.</li>
<li>Source files: <code>StrategyBacktester/research/long-history/LONGTERM-*.md</code>, <code>REAL-VS-RESEARCH.md</code>; rebuild with <code>node build-ledger-report.js</code>.</li></ul>
</main></body></html>`;
fs.writeFileSync(path.join(R, 'long-term-tricore.html'), html);
const idx = JSON.parse(fs.readFileSync(path.join(R, 'index.json'), 'utf8')).filter(e => e.slug !== 'long-term-tricore');
idx.unshift({ slug: 'long-term-tricore', title: 'Long-Term TRI-CORE Test: 41 Coins Since 2017', summary: `BB-CORE, I-CORE and T-CORE rules on Binance history from 2017 (spot spliced before each perpetual listing), ₱30,000 per coin after fees, funding and slippage. ₱${n0(N * START)} across ${N} coins became ₱${n0(T.B)} at a flat 2.5% risk; win rate about ${(T.w / T.n * 100).toFixed(0)}%; only ${allpos.join(' and ')} positive every year; ${lose} coins end below the start. Includes the best bot per coin, year-by-year results, the real bot code against the research engine, and ZIL in 2026. A test on past prices, not a promise.`, updated: 'Dec 2, 2026', kind: 'Research', file: '/reports/long-term-tricore.html' });
fs.writeFileSync(path.join(R, 'index.json'), JSON.stringify(idx, null, 2));
console.log('written', path.join(R, 'long-term-tricore.html'), (html.length / 1024).toFixed(0) + ' KB');
