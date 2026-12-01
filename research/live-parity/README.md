# Live against the backtest (monthly parity record)

Started Dec 1, 2026 at the owner's request. Record: [PARITY.md](PARITY.md). Same method every month.

## When the owner asks for a month (run after that month has ended, UTC)

1. Live trades: run `bot-tester/live-trades.sql` on the production ledger database (read-only) and save the result as `bot-tester/data/live/live-trades.csv`. Keep the older rows.
2. Live money: add the month to `live-usd.json` from the ledger `closed_trades` (trades, result, fees, funding per bot).
3. Settings: check the dashboard heartbeats and events; if rules, coins or risk changed on the VPS, update `bot-tester/vps.json` (with the date) first.
4. Candles: `node bot-tester/run.js fetch`
5. Run: `node research/live-parity/parity.js 2026-12 --replay-from 2026-12-01`
6. Write the cause of every difference in `notes.json`, then `node research/live-parity/parity.js` to rebuild PARITY.md.

## Fixed, do not change between months

- `baseline-R.json`: backtest results of each bot, 2020-01-01 to 2026-11-30, frozen. Months from December 2026 are outside this data, so they are a real test.
- Pass marks (in `parity.js`): same entries and exits at least 90%, at most 0.2R gap per shared trade, chance since Oct 24 at least 5%. A failed mark stays marked even when the cause is known.
- A month is counted by the date a trade closed.
