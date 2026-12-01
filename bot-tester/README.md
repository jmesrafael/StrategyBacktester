# Bot tester: the real VPS bots on a simulated MEXC

Runs the **actual bot code** (`../../bb-core`, `../../i-core`, `../bb-trail` + its live patch) one 4h close at a time, with the settings of the
VPS (`vps.json`). Only the exchange and the clock are replaced. All network access is blocked while the bots run, and no key or `.env` file is
copied, so nothing can reach MEXC, Telegram, the dashboard or the ledger.

## Use

Run from `StrategyBacktester`:

```bash
node bot-tester/run.js                                     # three bots, last 12 months of the local candle library
node bot-tester/run.js --from 2024-01-01 --to 2025-01-01   # any period the candles cover
node bot-tester/run.js --bots tcore --capital 500          # one bot (shared sizing is then off)
node bot-tester/run.js fetch --from 2026-08-01             # MEXC candles + contract specs (public, no key)
node bot-tester/run.js --source mexc --from 2026-10-01     # on MEXC candles
node bot-tester/run.js verify                              # compare with the trades the VPS really made
node --test bot-tester/test/*.test.js                      # tests, about 3 minutes
```

Options: `--rules now` (default: today's rules for the whole period) or `deployed` (switched on at their VPS dates), `--no-rebalance`,
`--no-halt` (ignore the bots' drawdown halt), `--fee 0.0005`, `--slip 0.0002`, `--name myrun`, `--keep` (keep the sandbox with each bot's
`state/` and `bot.log`). About 25 seconds per month of history per run of three bots.

Results go to `out/<name>/`: `report.md`, `trades.csv`, `equity.csv`.

## What is the bot's own behaviour

Signals, stops, trailing, time exits, cool-down, rules v4, risk steps, shared sizing, whole contracts, margin checks, the drawdown halt,
BB-CORE's between-candles close watcher: all of it is the bot's code.

## What the simulator assumes

| Topic | Assumption |
|---|---|
| Market order | fills at the new candle's open, plus 0.02% slippage and 0.05% fee |
| Stop | triggered by the candle's high or low; a gap fills at the open |
| Funding | Binance settled rates, also on MEXC candles |
| Free margin | open profit on isolated positions cannot be used for new entries |
| Wallets | three sub-accounts, 50 / 25 / 25, cash rebalanced 1 Jan, Apr, Jul, Oct (a manual step on the VPS) |
| Not simulated | order book depth, partial fills, liquidation, MEXC errors, late wake-ups, P and Extend buttons, manual trades |
| History | today's contract sizes, applied to every year |

## Keeping it the same as the VPS

1. Pull the bot repos. The tester reads their files on every run (the report shows the commit and a source hash).
2. If the VPS settings changed, edit `vps.json` (each value's source is listed there; some are assumed, not read from the VPS).
   To read the real ones, on the VPS: `sudo cat /opt/lucidio/bot-config.json /opt/icore/bot-config.json /opt/tcore/bot-config.json`
   (use the paths on your server; these files hold settings, not keys).
3. Refresh the live trades with `live-trades.sql`, then `node bot-tester/run.js fetch` and `verify`.
4. Web app copies of the engines: `npm run bbcore:sync`, `icore:sync`, `tcore:sync`.

`data/` (MEXC candles, live-trade export) and `out/` are not committed.
