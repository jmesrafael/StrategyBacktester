# Long-term TRI-CORE study (Dec 2 2026): index

Data: `candles/binance-spliced/{1h,4h}/<COIN>.json` (Binance spot from 2017 before each coin's perp listing + Binance USDT-M perp after), set marked in `candles/coins.json` group `longterm` (41 perp-backed coins; 7 spot-only left out). Rebuild with `node candles/spot-history.js`.
Rules tested: the TRI-CORE research engine in `../strat-hunt-nov6` (BB-CORE = BBX, I-CORE = P7, T-CORE = P14), 4h, fees 0.05% x2, slippage 0.02%, real funding (none before the perp). TRI = 50/25/25.
NOT tested: BB-CORE rules v4 (1.05x, Nov 25) and the real bot code (`bot-tester/`); this engine is the older re-implementation. Re-run with bot-tester before using any figure as a live forecast.

| File | What it holds |
|---|---|
| `LONGTERM-TRI.md` (+ `longterm-tri.json`, `longterm-run.js`) | 1,000 pesos per coin, 1% risk, years positive, per-year % |
| `LONGTERM-COMPOUND.md` | the same, flat vs compounded |
| `LONGTERM-BYBOT.md` (+ `longterm-bybot.js`, `mexc-contracts.json`) | each bot alone, best bot per coin, MEXC listing, ZIL 2026 by month |
| `LONGTERM-RISK25.md` (+ `longterm-risk25.json/.js`) | live 2.5% risk per bot, 1,000 pesos, per-year % |
| `LONGTERM-30K.md` (+ `longterm-30k.json/.js`) | 30,000 pesos, win rate, flat 2.5% vs the live risk steps (58 peso/USD assumed) |

Headline: only ADA (9/9) and ZIL (8/8) positive every year; win rate ~28% on every coin; 41 coins x 30,000 = 1.23M -> 8.63M flat 2.5% / 6.13M with live steps; 7 coins end below start (BCH ARPA TRX BAT KAVA ATOM MTL). ZIL is on MEXC but only ~$0.2M/day.
Rerun: `node longterm-run.js`, `node longterm-bybot.js`, `node longterm-risk25.js [pct]`, `node longterm-30k.js [start] [pesoPerUsd]`.

Real-bot check (Dec 2): bot-tester real code 2020-2026 on live coins: +2641R vs research engine +2442R on the same coins (REAL-VS-RESEARCH.md). Only the 8 live coins can run on real code (symbol allowlist); the other 33 long-term coins stay research-engine only.
