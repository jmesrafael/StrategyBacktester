# BTC.D gate on TriCore: frozen rules (written 2026-12-04, before these runs)
**Origin.** One of ~40 variants in `../usdtd-filter` looked better on both periods. That was found by searching, on the bots' own coins.
**Rule, not to be changed.** At the entry's 4h close, BTC.D = CoinMarketCap hourly btcDominance, 4h bars, RSI14.
RSI > 50: BTC.D "up", longs agree. RSI < 50: "down", shorts agree. Otherwise opposed.
**Part A, coins the bots do not trade** (BTC BNB XRP DOGE LINK AVAX DOT LTC): real bot code, each bot given these 8 coins,
2020-01 to 2026-11, no gate; trades then tagged. Pass: in 2020-23 AND 2024-26, avg R of agreeing trades is above all
trades and above opposed trades, and above 95% of random same-size picks. Also reported: RSI 10 and 21, 4h later data.
**Part B, bot coins, inside the bot code** (a blocked entry frees its slot and margin): variants none; block opposed;
half size opposed; all trades x0.75 and x0.5 (risk controls). Periods 2020-22 and 2023-Nov 2026, fresh $1000, costs 1x, 2x.
No drawdown halt in any run. Pass: a gate variant has higher CAGR / worst drop than no gate in all 4 cases, and higher
growth than the all-trades control with the nearest worst drop in both periods.
**Overall.** Both parts must pass. The bots' coins were already seen, so part A carries the weight.
