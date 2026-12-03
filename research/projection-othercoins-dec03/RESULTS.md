# ₱30,000 on TRI-CORE for 12 months, if the edge is only as large as on other coins (2026-12-03)

Illustration from past tests, not a forecast; the money can be lost. For the owner, not for investors.

## Assumptions
- Model of `../tricore-30k-dec01/realism.js`: daily results of the no-cap run 2020 to Nov 30 2026, 30-day blocks, 20,000 paths, seed 20261201, risk steps and size-dependent slippage, ₱58 per US$.
- "Keeps" = share of the average daily result kept (volatility unchanged), weighted by each bot's earnings. Other coins: per-bot avg R on untraded coins / live coins from `../othercoins-dec03/RESULTS.md` (2024-26).
- Investor columns: 20% of gains above the high-water mark, taken every 61 days (approximation).
- MEXC volume ratios are the printed Dec 1 ones (raw files not on this PC). Rebuild check: middle 173,326, loss 5%, 50% fall 35% vs Dec 1: 169,594, 6%, 36%.
- Not included: the bots' drawdown halt, entries one candle late (the skill's bear case), minimum order sizes, taxes, exchange failures.

## Risk 2.50% per trade
| Case | Keeps | Bad (1 in 10) | Lower quarter | Middle | Upper quarter | Good (1 in 10) | Loss | Below half | Fall 30% | Fall 50% | Investor after fee: bad / middle / good |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Past repeats | 100% | 44,380 | 87,726 | 173,326 | 316,088 | 526,514 | 5% | 1% | 92% | 35% | 39,813 / 131,257 / 345,575 |
| Old planning case | 36% | 7,544 | 15,388 | 37,213 | 90,059 | 172,254 | 44% | 24% | 100% | 87% | 7,420 / 33,874 / 130,440 |
| Like other coins | 19% | 4,734 | 9,684 | 23,105 | 58,111 | 121,960 | 57% | 37% | 100% | 94% | 4,682 / 21,878 / 96,756 |
| Other coins, 2x costs | 13% | 4,024 | 8,252 | 19,626 | 49,893 | 107,860 | 62% | 42% | 100% | 95% | 3,989 / 18,734 / 86,710 |
| No edge | 0% | 2,841 | 5,809 | 13,819 | 35,214 | 79,323 | 71% | 52% | 100% | 97% | 2,828 / 13,327 / 66,036 |

## Risk 1.75% per trade
| Case | Keeps | Bad (1 in 10) | Lower quarter | Middle | Upper quarter | Good (1 in 10) | Loss | Below half | Fall 30% | Fall 50% | Investor after fee: bad / middle / good |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Past repeats | 100% | 44,320 | 70,818 | 122,865 | 194,800 | 286,795 | 4% | 0% | 68% | 10% | 40,394 / 97,006 / 201,124 |
| Old planning case | 36% | 12,925 | 21,396 | 39,709 | 73,619 | 123,623 | 38% | 13% | 98% | 63% | 12,759 / 36,387 / 97,701 |
| Like other coins | 19% | 9,378 | 15,476 | 28,651 | 54,334 | 95,477 | 52% | 24% | 99% | 76% | 9,291 / 27,171 / 77,953 |
| Other coins, 2x costs | 13% | 8,389 | 13,843 | 25,605 | 48,850 | 85,866 | 57% | 28% | 99% | 80% | 8,317 / 24,454 / 71,238 |
| No edge | 0% | 6,582 | 10,854 | 20,070 | 38,230 | 68,422 | 66% | 38% | 100% | 87% | 6,552 / 19,433 / 58,610 |

past check: from 2020-23 only, 10/50/90: 45,894 162,892 484,144

Past check: using 2020-23 days only, the 10 / 50 / 90% range is above. Actual fresh-start years 2024 (127,402), 2025 (229,046), 2026 to Nov (235,748) fall inside it. This is not a true out-of-sample test: rules and coins were chosen with those years in view.
