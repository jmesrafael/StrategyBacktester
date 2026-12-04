# Martingale / zone-recovery hedge study: frozen plan (written before any result was seen, 2026-12-04)

Brand-new strategy idea, so it uses its own engine (`lib.js`), not `bot-tester` (that is only for the live bots).
Everything for this study lives in this folder.

## Question
Does a multi-timeframe signal (15m RSI + swing range, 1h/4h confluence) combined with a zone-recovery
martingale (alternate LONG/SHORT at two fixed levels, growing size, close the whole basket at a target)
have positive risk-adjusted expectancy after costs, out of sample, on coins not used to pick it?

## Data
- 5m Binance USDT-M klines (`data/<COIN>-5m.json`, fetched by `fetch5m.js`, closed bars only).
  15m / 1h / 4h bars are built from them, so every timeframe comes from the same source.
- Funding: shared library `candles/binance-futures/funding`.
- Selection coins (used to pick parameters): BTC ETH SOL BNB XRP ADA DOGE LINK.
- Hold-out coins (never used to pick): AVAX DOT LTC NEAR.

## Split
- In-sample (IS, picking): 2020-01-01 .. 2023-12-31.
- Out-of-sample (OOS, judged once): 2024-01-01 .. end of data (Dec 2026).

## Point-in-time rules
- Decide on a CLOSED 15m bar; enter at the next 15m bar's open.
- 1h/4h values are the last bar that had closed by the 15m bar's close.
- Swing highs/lows are fractal pivots (k bars each side), usable only k bars after the pivot.
- Intrabar order inside each 5m bar: green bar O-L-H-C, red bar O-H-L-C (default);
  robustness re-run with "adverse first" (always the worse path for the open basket).
- Gaps: a level jumped over at the bar open fills at the open.

## Strategy space (grid, every cell counted as one trial)
- Entry signal (15m): `rsi` (RSI crosses into 30/70), `rsix` (RSI crosses back out of 30/70),
  `sweep` (wick through the last swing low/high, close back inside, RSI < 40 / > 60),
  `bo` (close breaks the last swing high/low, RSI > 55 / < 45), `bbrsi` (close outside BB(20,2) and RSI in 30/70 zone).
- Higher-TF filter: none, `ema1h` (with 1h EMA200), `ema4h` (with 4h EMA200), `ichi4h` (with 4h Ichimoku cloud),
  `incloud4h` (only when 4h price is inside the cloud = range), `squeeze` (15m BB width below its 200-bar mean).
- Volume: off / on (15m volume > 1.5x its 20-bar mean).
- Zone width Z: 1, 2, 3 x ATR(14, 15m), or 0.3, 0.6 x the current swing range (clamped 0.5..6 ATR).
- Take-profit distance T = 1, 2, 3 x Z beyond the level of the leg that is in the money.
- Sizing: multiplier 1.5, 2, or `calc` (each leg sized so that reaching its TP nets the basket target after costs).
- Basket exit: close everything when net basket PnL (after estimated closing costs) >= target G = first leg size x T.
- Max legs N: 1 (no martingale: single trade, stop at the zone's far side), 2, 3, 4, 6, 8.
  When all N legs are open and price reaches the next trigger level, close everything (basket stop).
- One basket at a time per coin.

## Costs
Taker fee 0.05% per side + slippage 0.02% per side on every leg open and close; real funding on each leg
(long pays a positive rate, short receives); re-run at 2x costs. Margin: Binance hedge mode margins each leg
separately; the report gives the gross leverage the ladder needs at a stated risk per basket.

## Units
1R = the ladder's planned worst-case loss (all N legs filled, then the basket stop), costs included, fixed at basket open.
Headline = average R per basket. Dollars: on a stated account with a fixed % risked per basket.

## Controls
- N = 1 (same entries, no martingale) for every signal: does the recovery ladder add anything?
- Random-entry control: same ladder, random time and direction, same number of baskets.
- Neighbour test, hold-out coins, 2x costs, entries one bar late, adverse-first intrabar order, ex-best-3 baskets, by-year.

## Pass rule (for "worth paper trading")
On OOS (selection coins) AND on hold-out coins: avg R > 0 at 1x and at 2x costs, PF > 1.2, positive in at least 2 of the
3 OOS years, still positive without the best 3 baskets, better than its N = 1 baseline and the random control,
and needed gross leverage <= 20x at 1% equity risk per basket. Anything less: REJECTED or INFO.

## Addendum: higher-timeframe-only runs (written before any 1h/4h result was seen)
Same grid, costs, coins, split and pass rule; fills still on the 5m path. Only the timeframes change (env TF):
- TF=h1: signals/ATR/swings on 1h; the "ema1h" filter slot uses 4h EMA200, "ema4h" / "ichi4h" / "incloud4h" use 1d.
- TF=h4: signals on 4h; "ema1h" slot uses 12h EMA200, the other three use 1d.
These are 28,800 extra trials (43,200 total), and the 2024-26 period was already looked at once with 15m entries.

## Addendum 2: SOL only, take profit = 4 x zone ("4R"), written before running
SOL, TF m15 / h1 / h4. TP T = 4Z; all entries, filters, volume, zones, sizing, N = 1,2,3,4,6,8. N=1 is a true 4R trade (stop 1Z).
Pick on IS (2020-09..2023) by TP hit rate and by avg R (>= 50 baskets), then read the same config OOS (2024..2026). One coin: a lead at most.
