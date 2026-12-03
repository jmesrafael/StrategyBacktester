# Does the running TRI-CORE have a real edge? (2026-12-03)

Verdict: **INFO. Evidence of an edge in past data for all three bots; size smaller than the headline backtest; not yet shown live.**

## Method
- New test: month-block bootstrap of average R per trade (20,000 draws, seed 1) on today's bot-tester trade files (`bot-tester/out/cur-2024`, `cur-2024-2xcost`; 2024-01 to 2026-11, current rules and coins). Fixed before running. Script: `node research/edge-check-dec03/boot.js <trades.csv>`.
- Everything else is quoted from earlier studies, not re-run.

## New: resampling, 2024-2026
| | Avg R | 90% range | Chance of <= 0 | Without ZEC: avg R (90%) | 2x costs: avg R (90%) |
|---|---|---|---|---|---|
| BB-CORE | 0.33 | 0.16 to 0.52 | 0.05% | 0.33 (0.14 to 0.54) | 0.30 (0.13 to 0.49) |
| I-CORE | 0.87 | 0.25 to 1.68 | 0.27% | 0.47 (0.10 to 0.95) | 0.83 (0.21 to 1.64) |
| T-CORE | 0.82 | 0.18 to 1.72 | 0.42% | 0.37 (0.09 to 0.71) | 0.79 (0.15 to 1.69) |
| All | 0.62 | 0.26 to 1.10 | 0.01% | 0.38 (0.19 to 0.60) | 0.59 (0.23 to 1.06) |

Without the best 5% of trades every bot is negative (all: -233R).

## Earlier evidence
| Test | Result | Source | Limit |
|---|---|---|---|
| Look-ahead truncation | pass, all three | `intel/reports/validation/` | Nov 16, 5 coins, older rules |
| Neighbouring settings +-20% | all positive (12/12, 16/16, 12/12) | same | same |
| Walk-forward parameter choice | pass | same | same |
| Random entries, same exits | real beat all 200 runs; median random R / real: BB 231/707, I 276/806, T 678/1105 | `replace-nov25/RESULTS.md` | v3 rules |
| Average coin vs live coins, R per coin 2024-26 | BB 27.7 vs 50.9; I 27.5 vs 71.9; T 49.9 vs 94.2 | `coin-fit-nov27/RESULTS.md` | |
| Live vs same code | too few trades (27 / 7 / 4 closed; 150 needed) | `review-dec03/RESULTS.md` | |

## Not covered
- No correction for the number of variants and coins tried (the bootstrap chances are therefore optimistic).
- Entries one bar late: not run on the current rules.
- The older checks were not repeated on today's rules (v4) and coins.

## What would justify a re-test
150 live trades per bot or late Feb 2027; any rule or coin change.

## Update, same day
The other-coins test (`../othercoins-dec03/RESULTS.md`) is much weaker than the evidence above: on 82 untraded coins no bot passes at both cost levels. Read the verdict here with that.
