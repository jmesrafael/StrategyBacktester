# Live rules on coins the bots do not trade (2026-12-03)

Verdict: **INFO. By the pass mark fixed in PLAN.md: BB-CORE passes only at normal costs; I-CORE and T-CORE fail.** So no bot passes both. Averages stay above zero, but are far below the live coins.

| 2024 to 2026-11-24, 82 coins | BB-CORE v4 | I-CORE | T-CORE |
|---|---|---|---|
| Trades | 11,864 | 7,288 | 7,440 |
| Avg R (90% range), normal costs | 0.113 (0.003 to 0.228) | 0.072 (-0.127 to 0.309) | 0.098 (-0.127 to 0.370) |
| Avg R (90% range), double costs | 0.081 (-0.029 to 0.196) | 0.038 (-0.161 to 0.275) | 0.066 (-0.159 to 0.337) |
| By year 2024 / 2025 / 2026 | 0.16 / 0.10 / 0.08 | 0.19 / 0.01 / 0.01 | 0.35 / -0.10 / 0.03 |
| Coins positive | 72% | 57% | 56% |
| Live coins, same engine | 0.361 | 0.867 | 0.860 |

Parity with the real bot code (live coins): entries matched BB 99.3%, I 99.6%, T 93.3% (under the 95% guide in PLAN.md; matched R 517 real vs 512 engine, unmatched -9R vs +7R, so the study went on).

Limits: includes thin coins, where real slippage would be worse; coins are those in today's candle library (dead coins mostly absent).

Re-test: only with new data (late Feb 2027). Run: `node --max-old-space-size=8192 othercoins-dec03/run.js` from `research/`; raw output in `out.txt`.
