# Live against the backtest (monthly parity record)

## Monthly, without an AI: double-click run-month.cmd

Run it once a month, after the month has ended (UTC). Double-click `research/live-parity/run-month.cmd` (it checks the previous month), or in a terminal: `run-month.cmd 2026-12`. It pauses at the end so you can read the result.

Needs: Node (already installed), internet, and for the money figures the ledger backup key in `D:\testing\Strat\ledger\backup.config.json` (the same file the nightly ledger backup uses; or a backup folder made by `ledger\backup-ledger.cmd`).

What it does by itself: step 2 (live money into `live-usd.json`, from the ledger export's `closed_trades`), step 4 (candles), step 5 (replay and comparison), then rebuilds `PARITY.md` and prints PASS/CHECK per pass mark, how many differences have no written cause, and the path of `PARITY.md`.

What you do by hand:
1. Before the first run of the month: save the live trades. The bots' entries and exits are only in the dashboard database (`bot_events`), which neither the ledger backup nor the public key can read. In the Supabase SQL editor of the production project run `bot-tester/live-trades.sql`, export the result as CSV, then run `run-month.cmd 2026-12 --live-csv "C:\path\to\export.csv"` (it installs the file for you). If you skip this, the command tells you so and stops before the replay.
2. If you changed coins, risk or rules on the VPS this month, update `bot-tester/vps.json` first (with the date). The command only reminds you.
3. Read the result. "Parity holds" = nothing to do. "CHECK: ..." = a pass mark failed; it stays marked even when the cause is known. Differences with no cause are listed as "unexplained (no note)": open `PARITY.md`, work out why (hand close? coin or rule change? missed candle?), add a note, and run the command again for the same month.

Writing a note: `notes.json`, per month, a list. Text items are general remarks. An object explains one difference: `match` is any part of the difference line as shown in `PARITY.md` (capitals do not matter), `cause` is your sentence.

```json
{
 "2026-12": [
  { "match": "BB-CORE exit SOL 2026-12-09", "cause": "I closed it by hand on MEXC at +2R." },
  "General remark shown under Known causes."
 ]
}
```

Options: `--live-csv file`, `--skip-fetch` (candles already fresh), `--ledger-dir folder` (default `..\ledger`), `--use-existing-csv` (run even though the trades file is older than the month end; the result is then not trustworthy). Exit code 0 = parity holds, 1 = CHECK, 2 = stopped. Tests: `node --test research/live-parity/test/ledger-month.test.mjs`.

## The same steps by hand (what the command does)


(Started Dec 1, 2026 at the owner's request. Record: [PARITY.md](PARITY.md). Same method every month.)

Run after the month has ended, UTC:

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
