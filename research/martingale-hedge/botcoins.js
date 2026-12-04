// botcoins.js: the 4h breakout (+volume, stop 2 ATR, TP 8 ATR, no martingale; rules unchanged) on the live bots' coins (bot-tester/vps.json)
'use strict';
process.env.TF = 'h4';
const fs = require('fs'), L = require('./lib.js');
const V = require('../../bot-tester/vps.json').bots, COINS = [...new Set(Object.values(V).flatMap((b) => b.config.coins))];
const cfg = { zMode: 'atr', z: 2, tr: 4, sizing: 1, N: 1 }, O = L.OOS_FROM;
const trades = (c, x = {}) => { const k = L.load(c); return L.simCoin(k, L.signal(k, 'bo', 'none', true), { ...cfg, ...x }); };
const T = {}, T2 = {}, TL = {}; for (const c of COINS) { T[c] = trades(c); T2[c] = trades(c, { cm: 2 }); TL[c] = trades(c, { delay: 1 }); }
const row = (name, bs) => { const s = L.stats(bs), longest = Math.max(0, ...bs.map((b) => (b.t1 - b.t0) / 86400)); return `| ${name} | ${s.n} | ${(s.win * 100).toFixed(1)}% | ${s.avgR.toFixed(3)} | ${s.pf.toFixed(2)} | ${s.sumR.toFixed(1)} | ${(s.sumR * 10).toFixed(0)} | ${s.dd.toFixed(1)} | ${s.ex3.toFixed(1)} | ${longest.toFixed(0)} | ${[2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => (s.years[y] === undefined ? '-' : s.years[y].toFixed(0))).join(' / ')} |`; };
const H = '| set | trades | win | avg R | PF | total R | USDT at 10/trade | max DD R | ex-best-3 R | longest trade days | R by year 2020..2026 |\n|---|---|---|---|---|---|---|---|---|---|---|\n';
const oos = (a) => a.filter((b) => b.t0 >= O);
const set = (src, cs) => cs.flatMap((c) => src[c]);
let md = `# 4h breakout on the bots' coins (${COINS.join(' ')})\n\n## Per coin, all history\n${H}${COINS.map((c) => row(c, T[c])).join('\n')}\n\n## Per coin, 2024-26 only\n${H}${COINS.map((c) => row(c, oos(T[c]))).join('\n')}\n\n## Combined\n${H}`;
const sets = [['all 8 coins', COINS], ['all except SOL (SOL was used to pick the rules)', COINS.filter((c) => c !== 'SOL')], ...Object.values(V).map((b) => [b.label + ' coins', b.config.coins])];
for (const [n, cs] of sets) md += [row(n + ', all', set(T, cs)), row(n + ', 2024-26', oos(set(T, cs))), row(n + ', 2024-26, 2x costs', oos(set(T2, cs))), row(n + ', 2024-26, 1 bar late', oos(set(TL, cs)))].join('\n') + '\n';
fs.writeFileSync('out/botcoins.md', md); console.log(md);
