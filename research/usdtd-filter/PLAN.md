# USDT.D as a confirmation filter for TriCore: frozen rules (written 2026-12-04, before any filtered result)

**Baseline.** `node bot-tester/run.js --from 2020-01-01 --capital 1000 --no-halt` (real bot code, vps.json settings).

**USDT.D.** USDT supply (DeFiLlama, daily, previous day's value) / total crypto market cap (CoinMarketCap, hourly points).
Not the TradingView series: levels differ slightly. A 1h/4h/1D bar is built only from points inside it and is usable
only after the bar's end.

**Stage 1 (screen).** Tag each baseline trade with the USDT.D state known at its entry time and drop or resize trades.
Rules are written for LONG (USDT.D bearish = allow); SHORT is the mirror.
Variants: close vs EMA (1D 20/50/200, 4h 50/200, 1h 50); EMA20 vs EMA50 (1D, 4h); swing break state BOS (1h, 4h, 1D;
pivots 5 bars each side, confirmed 5 bars later); fresh CHoCH (4h, last 12 bars); fresh break (4h, 6 bars); liquidity
sweep (4h, 6 bars); rejection from 1D EMA50 (4h, 6 bars); 4h RSI14 side of 50; veto when 4h RSI is exhausted (<30 / >70);
score of 4 (1D EMA50, 4h EMA50, 4h BOS, 4h RSI50) with minimum 1, 2, 3; score used as size (0.5x to 1.5x).

**Controls.** (a) The same variants built on inverted BTC price (1/BTCUSDT): does USDT.D add anything beyond BTC trend?
(b) Random removal of the same number of trades, 2000 draws. (c) USDT.D one hour and four hours later than it was.
**Split.** Choose on 2020-2023. Judge once on 2024-2026.
**Pass rule (all).** Both periods: average R above baseline and total R / max drawdown above baseline; at least 50% of
trades kept; 2024-2026 above the 95th percentile of random removal and above the BTC twin; survives 4h lag.
**Stage 2.** Only a variant that passes is wired into the bot code (off by default) and re-run in bot-tester.
**Not tested.** Delaying an entry until USDT.D confirms (changes entry price and stop; needs a bot change first).

## Addendum: USDT.D as the PRIMARY signal (frozen 2026-12-04, before any result)
Signals come from USDT.D only; a coin goes LONG on a bearish USDT.D signal and SHORT on a bullish one, at the next 4h open.
- Signals (10): 4h BOS, 4h CHoCH, 1D BOS flip, 4h close crosses EMA50, 1D close crosses EMA50, 4h EMA20/50 cross,
  4h liquidity sweep, 4h RSI14 back inside from 70/30, rejection from 1D EMA50, 4h close beyond the prior 20-bar high/low.
- Filters (3): none; 1D USDT.D on the same side of its EMA50; the coin on the trade's side of its 4h EMA200.
- Exits (4): stop 2 ATR14(4h) with target 2R; target 4R (both: 30 days maximum); 3 ATR trail; exit on opposite signal.
- 120 configs. One position per coin. Fee 0.05% + slippage 0.02% a side, real funding, stop first if a bar hits both.
- Selection coins = the bots' 8. Pick on 2020-2023 by total R / max DD (trades >= 200, average R > 0).
- Pass rule on 2024-2026: average R > 0.05, better than the BTC twin, above the 95th percentile of random entries,
  still positive with double costs and one bar late, positive on the other coins (BTC BNB XRP DOGE LINK AVAX DOT LTC).

## Addendum 2: refine TriCore entries with USDT.D + BTC.D (frozen 2026-12-04, baseline not yet finished)
Added to the stage 1 screen. BTC.D = CoinMarketCap hourly btcDominance.
- BTC.D alone, 4 states (1D EMA50, 4h EMA20/50, 4h BOS, 4h RSI50), in both readings (long wants BTC.D falling / rising).
- USDT.D + BTC.D: block only when both oppose the trade; require USDT.D agreeing and BTC.D falling for alt longs
  (BTC and ETH trades use USDT.D only), each on 4h EMA20/50 and on 1D EMA50.
- Loss reduction by size instead of blocking: half size when USDT.D 4h EMA20/50, 4h BOS or 1D EMA50 opposes.
- Same split, controls and pass rule. "Beats TriCore" = the pass rule, then confirmed in bot-tester.
- Pairing: TriCore trades plus the USDT.D primary strategy at 0.25x, 0.5x, 1x risk; weight chosen on 2020-2023 by R/DD.
