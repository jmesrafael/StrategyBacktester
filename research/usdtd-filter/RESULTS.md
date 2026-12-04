# USDT.D / BTC.D and TriCore (2026-12-04)
Rules: `PLAN.md`. Data: `fetch.js`. Tables: `out/screen.md`, `out/primary.md`, `out/pair.md`. Bot code was not changed.

**Verdict.** TriCore filters: REJECTED (none of the variants met the pass rule). USDT.D primary strategy: LEAD, paper only.
BTC.D RSI reading: LEAD for a new, separately frozen test.

## 1. Filters on TriCore's trades (bot-tester baseline 2020-01 to 2026-11, 3,785 trades, no halt)
| | 2020-23 avg R | R/DD | 2024-26 avg R | R/DD | trades kept |
|---|---|---|---|---|---|
| TriCore, no filter | 0.764 | 21.9 | 0.636 | 24.2 | 100% |
| veto against fresh USDT.D CHoCH (best on 2020-23) | 0.851 | 30.2 | 0.471 | 15.4 | 90-91% |
| score >= 3 of 4 | 0.831 | 28.1 | 0.385 | 13.6 | 76% |
| veto when USDT.D 4h RSI exhausted | 0.743 | 18.8 | 0.699 | 25.7 | 82-83% |
| BTC.D rising = long (4h RSI50) | 1.226 | 21.8 | 1.094 | 24.8 | 42-45% |

The USDT.D filters that helped on 2020-23 mostly removed better-than-average trades in 2024-26. This screen drops trades from a
finished run; it does not model the slot a blocked trade frees. Waiting for USDT.D before entering was not tested.

## 2. BTC.D lead
Long when 4h BTC.D RSI14 > 50, short when below. Average R beat the baseline and 100% of random removals in both periods.
It fails the rule: keeps under 50% of trades, total R falls (1,219 to 938 in 2024-26), R/DD only level, and it was weaker than the
baseline in 2022 and 2024. It is one of about 40 variants, and the reading (BTC.D rising favours alt longs) is the opposite of the
usual one. Do not size on it until a new frozen test, including on coins the bots do not trade.

## 3. USDT.D as the primary signal
4h EMA20/50 cross on USDT.D, coin on the same side of its 4h EMA200, stop 2 ATR, exit on the opposite cross. 2024-26: 509 trades,
+0.40R, +202R, DD 35R. Same rules on inverted BTC price: +0.53R. Best of 120 configs.
Pairing with TriCore: monthly correlation 0.26; R/DD 2024-26 24.2 alone, 24.9 / 24.6 / 24.0 with 0.25x / 0.5x / 1x. The weight
chosen on 2020-23 (1x) did not improve 2024-26.

## Limits
USDT.D is rebuilt (DeFiLlama supply / CoinMarketCap total cap), not TradingView's series. CoinMarketCap's feed is unofficial and
its publication delay is unknown (4h lag tested). Bot-tester "errors" in the baseline are closes before a coin was listed.

## Re-test if
A new frozen BTC.D test; a bot change that allows delayed entries; or a USDT.D source with its own OHLC.
