# Current bots: backtest overview, without-ZEC test, live vs backtest (2026-12-03)

Verdict: **INFO.** The three live bots behave in the backtest as designed and survive double costs. A large share of the profit is ZEC. Live history is far below the 150 trades the bots' own rules need before any judgment.

## Question
How do the current live bots (BB-CORE v4, I-CORE, T-CORE, VPS settings of 2026-12-01) look over 2024 to now, how much depends on ZEC, and how do the live trades compare with the same code run over the live window?

## Frozen before looking
- Code: real bot code in `TRIBOT/` (commit 82f49f0), `bot-tester/vps.json` as is (only the three `repo` paths were changed from `../../tricore-bot/` to `../../TRIBOT/` because the repo moved).
- Run A: `node bot-tester/run.js --from 2024-01-01 --name cur-2024` (rules as on the VPS today for the whole period, US$1,000, 50/25/25, quarterly rebalance, fee 0.05%, slippage 0.02%, Binance candles to 2026-11-30 20:00 UTC).
- Run B: same with `--fee 0.001 --slip 0.0004` (double costs): `cur-2024-2xcost`.
- Run C: `--from 2026-10-23 --rules deployed --name live-window` (rules switched on at their VPS dates), compared with the live trades from the dashboard (`/api/data?mode=live`, fetched 2026-12-03).
- Without-ZEC test: the trade file of run A with every ZEC trade removed (R sums, not a re-run, so sizing and trade overlap are not re-simulated).
- No parameter was changed after seeing results, so this is one test, not a search.
- Not done: walk-forward, neighbour test, other-coin test, shuffle control, block bootstrap. The coins were picked with hindsight (see TESTED-STRATEGIES coin-fit rows).

## Backtest, 2024-01-01 to 2026-11-30 (run A)
| | Trades | Win rate | R | Avg R | Max drop (R) | Longest losing run | Worst account drop |
|---|---|---|---|---|---|---|---|
| BB-CORE | 846 | 39% | +283 | 0.33 | 25.6 | 13 | -39.3% |
| I-CORE | 481 | 31% | +417 | 0.87 | 30.4 | 18 | -59.8% |
| T-CORE | 610 | 39% | +503 | 0.82 | 25.8 | 12 | -76.7% |
| All | 1,937 | 37% | +1,203 | 0.62 | 57.6 | 28 | -40.1% |

Profit factor 2.0. Positive months 24 of 35. Fees US$3,097, funding -US$606 on US$67.7k closed P&L.
Compared with the bots' stop lines in `LDGR/lib/perf.js`: BB-CORE 25.6R is past `dd_warn` 18R and near `dd_stop` 26R; I-CORE 30.4R equals its `dd_stop` 30R. Both are backtest figures, so they say a drop of that size happens, not that the bot is broken.

R by year: 2024 +238 (avg 0.35), 2025 +536 (0.83), 2026 +428 (0.70).
R by bot and year: 2024 BB 78 / I 71 / T 89; 2025 BB 78 / I 186 / T 272; 2026 BB 127 / I 159 / T 142.

Double costs (run B): +1,137R (-5%), avg 0.59R, 2024 +217, 2025 +516, 2026 +405. Survives.

## Money (simulated: US$1,000 on 2024-01-01, shared 50/25/25 pool, closed-trade compounding, before any profit share)
| | Normal costs | Double costs |
|---|---|---|
| End of 2024 | US$3,415 | US$3,067 |
| End of 2025 | US$16,381 | US$13,557 |
| 2026-11-30 | US$76,329 (x76) | US$55,228 (x55) |
| Worst fall from a high | -40.1% | -43.5% |
| Fees / funding | US$3,097 / -US$606 | US$4,994 / -US$491 |
Worst months: 2024-01 -24%, 2026-10 -25.5%. Best: 2024-11 +123%, 2025-10 +123%. 11 of 35 months lost money. A compounding line this steep is mostly one stretch (2025-10 to 2025-11 took US$5.2k to US$17.6k). The bots' own risk cap (`maxRiskUsd` 500 in `vps.json`) is part of the code that ran, but the simulation does not model order-book depth or partial fills (README), so very large balances are less certain than small ones.

### Compounded vs not compounded (same 1,937 trades, same +1,203R)
Not compounded = every trade's R times the starting risk dollars (BB-CORE US$12.50, I-CORE and T-CORE US$6.25, i.e. 2.5% of the 50/25/25 starting wallets), summed in exit order. This is my approximation; the real bots step risk down to 2% / 1.5% at higher balances and cap it at US$500.

| | Compounded (bots) | Not compounded |
|---|---|---|
| End of 2024 | US$3,415 | US$2,979 |
| End of 2025 | US$16,381 | US$6,819 |
| 2026-11-30 | US$76,329 (x76) | US$10,286 (x10) |
| Profit by year | n/a | 2024 +1,979, 2025 +3,840, 2026 +3,468 |
| Double costs, end | US$55,228 | US$9,711 |
| Worst fall from a high | -40.1% | -49.1% (closed-trade basis) |

Trade file check: each trade's `usd` equals R times its `riskUsd` (ratio 1.000), so R is already net of fees and funding.

## Concentration
| Cut | R | Share |
|---|---|---|
| ZEC | +576 (284 trades, avg 2.03R) | 48% |
| ETH +96, GALA +116, NEAR +109, ADA +102, SOL +94, ARB +80, SUI +31 | 0.3 to 0.6R per trade | each 3 to 10% |
| Long trades | +941R (avg 1.06R) | 78% |
| Short trades | +262R (avg 0.25R) | 22% |

HHI by coin 2,715 (moderate to concentrated); by bot 3,503; by year 3,648; by side 6,594.
Best 3 trades are all ZEC (+254R T-CORE 2025-11-29, +156R I-CORE 2025-11-25, +54R I-CORE 2026-09-29). Without them: +739R. Without the best 10: +536R.
ZEC by year: 2024 +32, 2025 +417, 2026 +127. In 2025, **+410R of ZEC came between 2025-11-20 and 2025-12-05**, one two-week move. ZEC shorts net -14R; ZEC longs +590R.

## Without ZEC
| | Trades | R | Avg R | 2024 | 2025 | 2026 | Max drop (R) | Positive months | Ex best 3 |
|---|---|---|---|---|---|---|---|---|---|
| All, ZEC removed | 1,653 | +627 | 0.38 | +206 | +120 | +301 | 56.2 | 24 of 35 | +525 |
| BB-CORE | 709 | +235 | 0.33 | +75 | +61 | +99 | 25.4 | 21 of 35 | +189 |
| I-CORE | 409 | +193 | 0.47 | +66 | +29 | +98 | 28.7 | 20 of 35 | +106 |
| T-CORE | 535 | +198 | 0.37 | +65 | +29 | +104 | 24.8 | 19 of 35 | +121 |

Positive in every year without ZEC, but about half the R, and I-CORE / T-CORE drop from 0.8R to 0.4R per trade. Plan on the ZEC-free numbers as the safer case. BB-CORE barely changes (it barely uses ZEC).

## Live to 2026-12-03 (dashboard, since 2026-10-23, about 5 weeks)
| | Trades | Win rate | Avg R | Total R | Expected avg R (perf.js) | Open |
|---|---|---|---|---|---|---|
| BB-CORE | 27 | 41% | 0.19 | +5.2 | 0.35 | 0 |
| I-CORE | 7 | 43% | 0.32 | +2.2 | 0.87 | 3 |
| T-CORE | 4 | 25% | -0.55 | -2.2 | 1.03 | 6 to 7 |

- Wallet US$714.09 against US$704.35 deposited (about +1.4%); open P&L US$6.74 (I-Core) and US$64.20 (T-Core). Whether the wallet figure already counts the open P&L was not checked.
- Entry slippage averages 0.02% to 0.10%, about 0.01R; entry delay about 10 s. No execution problem.
- BB-CORE live: 26 of 27 trades are shorts. The sample is a short-friendly market.
- All three bots show the stop-line "live vs backtest: mismatch twice in a row". Reasons in the next section. A rule not met is a reason to look, not an action.
- Judged after 150 trades per bot: none is close. No conclusion about edge is possible.

## Live window vs the same code (run C, 2026-10-23 to 2026-11-30)
| | Live trades / R | Backtest trades / R | Matched trades |
|---|---|---|---|
| BB-CORE | 27 / +5.2 | 28 / +18.3 | 12 |
| I-CORE | 7 / +2.2 | 11 / +22.4 | 4 |
| T-CORE | 4 closed / -2.2 (6 to 7 open) | 6 closed / -6.1 (6 to 8 open) | n/a (all stops) |

- Matched trades agree closely: BB-CORE 12 pairs differ by about 0.01R to 0.26R (ZEC short 4.37R live vs 4.11R backtest, ADA 2.64 vs 2.69, NEAR 1.29 vs 1.27). I-CORE 4 pairs differ by 0.04R to 0.48R. The simulator reproduces the bots' fills well.
- The gap in total R is not execution. It is trades that exist on one side only: BB-CORE 15 live-only and 16 backtest-only; I-CORE 3 live-only and 7 backtest-only (the largest I-CORE backtest-only trades are SOL +9.6R, NEAR +5.2R and ETH +5.2R on 2026-10-23 and 2026-11-05). The simulation starts flat on Oct 23 while the live bots started with earlier rules, an older BB-CORE (target build until Oct 29), earlier positions and cool-downs, and rules v3 / v4 / shared sizing switching on later. One different early trade changes the "one trade per coin" and cool-down chain afterwards. So the comparison is partly path-dependent and cannot be split cleanly into edge versus path.
- Statistical weight: BB-CORE avg R 0.19 live vs 0.65 backtest on 27 to 28 trades is about 1 standard error apart (single-trade spread roughly 1.5R). Not significant.
- T-CORE: all closed trades are stops in both (the trail bot pays on a few large winners), so negative closed R this early is the normal shape. Live known gap: **19 SOL SHORT signals were blocked** because MEXC holds a SOL position the bot did not open (I-CORE's old SOL short, Nov 2 account swap, see `vps.json` `foreignPositions`). Historically SOL is about +240R of T-CORE's +1,136R (registry row 2026-11-26). Closing or moving that position would remove this live-vs-backtest gap.
- One BB-CORE signal was refused by MEXC (NEAR short 2026-11-02, code 6002 "futures position-opening has been restricted"). Check the MEXC email.

## Anomaly checks
- Candles run to 2026-12-01 20:00 UTC (library). Run A used them to 2026-11-30 20:00. The known bad window (2024-10-28 20-22 UTC) lies inside run A and was not removed; not checked for effect.
- No bot errors in any run (0 in the report).
- Backtest uses today's contract sizes for the whole period (README).

## Verdict
INFO. Not a new strategy; no registry change to LIVE/PAPER status.
- Backtest: positive every year, survives 2x costs, about half the R without ZEC.
- Live: too early; execution looks clean; the open mismatch items are the blocked SOL entries and the one MEXC refusal.

## What would justify a re-test
- After 150 live trades per bot, or by late Feb 2027 (the same review date as the paper bots).
- If the foreign SOL position is closed (re-check T-CORE live vs backtest).
- If ZEC leaves the coin list, or a ZEC-free re-run with full re-simulation (the R-sum cut above does not re-simulate sizing).

## Files
`SB/bot-tester/out/cur-2024`, `cur-2024-2xcost`, `live-window` (report.md, trades.csv, equity.csv). Live data from the dashboard API, fetched 2026-12-03 (not saved to the repo).
