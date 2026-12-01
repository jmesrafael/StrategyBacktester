# Live against the backtest, month by month

Same method every month: `node research/live-parity/parity.js YYYY-MM` (steps in README.md).

## Running record

| Month | Replay from | Same entries | Replay-only entries | Same exits | Replay-only exits | Live R (shared trades) | Replay R (shared trades) | Live closed trades | Live R | Chance backtest does this badly or worse | Verdict |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2026-11 | 2026-11-14 | 16 of 16 | 0 | 14 of 15 | 1 | +14.68 | +15.48 | 32 | +11.38 | 48% | CHECK: exits |
| **Total** | **2026-11-14** | **16 of 16** | **0** | **14 of 15** | **1** | **+14.68** | **+15.48** | **37** | **+6.23** | **31%** | **0 of 1 months hold** |

The Total row's last three number columns cover every live closed trade since 2026-10-24.

Pass marks (fixed Dec 1, 2026): same entries and same exits at least 90% (an exit only the replay made counts against it); live and replay differ by at most 0.2R per shared trade; since 2026-10-24, the chance of a result this low is at least 5%.

## 2026-11: CHECK: exits

### Same trades (replay 2026-11-14 to 2026-11-30)

| Bot | Live entries | Replay made the same | Replay-only entries | Live exits | Same exit | Replay-only exits |
|---|---:|---:|---:|---:|---:|---:|
| BB-CORE | 10 | 10 | 0 | 11 | 10 | 0 |
| I-CORE | 4 | 4 | 0 | 3 | 3 | 1 |
| T-CORE | 2 | 2 | 0 | 1 | 1 | 0 |
| **Total** | **16** | **16** | **0** | **15** | **14** | **1** |

### Same results (same window)

| Bot | Trades closed on both | Live R | Replay R | Gap | All live closed | All live R | All replay closed | All replay R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| BB-CORE | 11 | +7.34 | +8.13 | −0.79 | 11 | +7.34 | 11 | +8.13 |
| I-CORE | 3 | +6.44 | +6.45 | −0.02 | 3 | +6.44 | 4 | +12.89 |
| T-CORE | 1 | +0.91 | +0.90 | +0.01 | 1 | +0.91 | 1 | +0.90 |
| **Total** | **15** | **+14.68** | **+15.48** | **−0.79** | **15** | **+14.68** | **16** | **+21.92** |

### Is 2026-11 normal for the backtest?

| Bot | Closed live trades | Live R | Backtest middle | 9 in 10 range | Chance backtest does this badly or worse |
|---|---:|---:|---:|---:|---:|
| BB-CORE | 22 | +10.35 | +7.27 | −8.35 to +33.69 | 60% |
| I-CORE | 6 | +3.24 | +1.14 | −6.09 to +28.69 | 61% |
| T-CORE | 4 | −2.21 | −0.60 | −4.11 to +22.73 | 31% |
| **Total** | **32** | **+11.38** | **+12.40** | **−9.27 to +62.39** | **48%** |

### All live trades since 2026-10-24, to the end of 2026-11

| Bot | Closed live trades | Live R | Backtest middle | 9 in 10 range | Chance backtest does this badly or worse |
|---|---:|---:|---:|---:|---:|
| BB-CORE | 27 | +5.20 | +9.25 | −8.39 to +38.09 | 37% |
| I-CORE | 6 | +3.24 | +1.09 | −6.11 to +28.77 | 62% |
| T-CORE | 4 | −2.21 | −0.61 | −4.12 to +21.65 | 31% |
| **Total** | **37** | **+6.23** | **+14.54** | **−9.05 to +65.83** | **31%** |

### Live money (ledger closed trades, MEXC figures)

| Bot | Trades | Result | Fees | Funding |
|---|---:|---:|---:|---:|
| BB-CORE | 22 | +$50.87 | −$4.53 | +$0.53 |
| I-CORE | 6 | +$9.37 | −$0.25 | +$0.06 |
| T-CORE | 4 | −$4.61 | −$0.38 | −$0.09 |
| **Total** | **32** | **+$55.63** | **−$5.16** | **+$0.50** |

### Differences

- BB-CORE exit SOL 2026-11-17: live target +3.55R, replay time +4.28R (cause: the owner set the target by hand on MEXC, so live closed at +3.55R and the replay (no hand actions) at +4.28R.)
- I-CORE exit SOL 2026-11-23: replay closed it (stop +6.44R), live has no exit (cause: I-CORE SOL short opened Oct 29 at 99.79 sits in T-CORE's MEXC account after the Nov 2 account swap, so I-CORE does not manage it. The replay, which does manage it, closed it on Nov 23 for +6.44R. Live has no exit booked.)

2 of 2 differences have a written cause; 0 unexplained.

### Known causes

- Nov 1 to 13 is left out of the same-trades replay: the bots then ran older rules and coin lists. It is still counted in the result tables.
