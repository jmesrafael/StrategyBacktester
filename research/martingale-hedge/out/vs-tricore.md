# TRI-CORE vs this study's strategies, PHP 30,000, bots' 8 coins, to Nov 30, 2026

TRI-CORE: saved real-bot-code run (research/tricore-30k-dec01, "capped" = USD 500 risk cap, made Dec 1; vps.json risk steps changed Dec 3, not re-run).
Others: yearly.js (PHP 1,000 result x 30).

## Each year starting fresh with 30,000 (end balance)
| year | TRI-CORE | Martingale 1h RSI x2 5 legs 4R | Martingale 15m high win rate | Martingale 15m best 2020-23 | 4h breakout (no martingale) |
|---|---|---|---|---|---|
| 2020 | 66,712 | 29,610 | 29,790 | 30,450 | 54,120 |
| 2021 | 435,845 | 29,160 | 30,180 | 30,270 | 26,970 |
| 2022 | 108,583 | 30,240 | 30,150 | 30,540 | 58,800 |
| 2023 | 217,540 | 28,320 | 29,550 | 29,460 | 43,470 |
| 2024 | 127,402 | 28,980 | 29,880 | 29,700 | 46,950 |
| 2025 | 229,046 | 30,690 | 29,910 | 29,100 | 40,410 |
| 2026 | 235,748 | 26,670 | 29,880 | 28,980 | 37,590 |
| total of 7 (210,000 in) | 1,420,876 | 203,670 | 209,340 | 208,500 | 308,310 |

## Compounded from 30,000 (end of year)
| year | TRI-CORE | Martingale 1h RSI | Martingale high win | Martingale best | 4h breakout |
|---|---|---|---|---|---|
| 2020 | 66,201 | 29,460 | 29,790 | 30,420 | 49,410 |
| 2021 | 828,650 | 28,830 | 29,970 | 30,720 | 46,050 |
| 2022 | 1,827,204 | 28,800 | 30,120 | 31,260 | 98,340 |
| 2023 | 7,823,805 | 27,270 | 29,670 | 30,690 | 124,050 |
| 2024 | 14,728,292 | 26,160 | 29,580 | 30,720 | 216,900 |
| 2025 | 31,160,246 | 26,700 | 29,490 | 29,460 | 279,000 |
| 2026 | 43,217,652 | 24,060 | 29,370 | 28,500 | 362,340 |

Not like for like: TRI-CORE risks 2.5% of each bot's wallet, models whole contracts, size-dependent slippage and marked-equity drawdown
(worst 41.9% compounded, 36.7-53.5% by year). The others risk 1% of equity at the basket's worst case, fixed 0.02% slippage, no minimum
order size, closed-trade drawdown (worst: 24.7% / 3.1% / 9.6% / 32.7%).
