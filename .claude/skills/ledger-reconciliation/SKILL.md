---
name: ledger-reconciliation
description: Reconcile the Lucid'io pool ledger (units, NAV, unit price, fees, high-water marks) against the MEXC wallet readings, explain a gap, and write a period close note. Use for "books vs MEXC", a paused NAV, a gap after deposits/withdrawals/transfers, a failed recon-check, month/period-end checks, or auditing a fee/settlement run.
---

# Ledger reconciliation (pool books vs MEXC)

> Paths are written from the `kb` folder: `SB/` = StrategyBacktester repo, `LDGR/` = ledger repo. Opened inside SB, drop the `SB/` prefix and use `../LDGR/`.

Adapted from the bank-reconciliation, balance-sheet-substantiation and month-end-close material in `finance-super-skill` and `openaccountant/skills`, rewritten for a unit-based USDT pool. The generic parts (GL/subledger, AR/AP, intercompany, SOX, journal-entry templates) were dropped on purpose.

## Ground truth lives in LDGR, not here
Read first, do not re-derive from memory: `LDGR/README.md`, `LDGR/docs/live-nav.md`, `docs/daily-recon.md`, `docs/accounting-model.md` (HWM fee engine; sections 3 and 7 are older), `docs/auto-settlement.md`. Where they disagree, README and live-nav win.

## The model in one screen
```
NAV         = all wallet equity (open trades included) - money waiting to join - payouts redeemed, not yet sent
unit price  = NAV / total units          (manager's units are inside total units)
person      = units x unit price
expected wallet equity = pool value + payouts redeemed not yet sent (+ queued deposits only if they wait in Futures) + open-trade profit
gap         = wallets - expected         tolerance = max(0.50 USDT, 0.05% of balance)
```
Books are append-only. A mistake is fixed by a new correcting entry (`reversed_of`), never an edit or delete.

## Invariants (what "the books are right" means)
1. `sum(ledger.units)` = `total_units` on the newest `pool_equity` row.
2. `equity_usdt` = `unit_price x total_units` (tolerance 0.0001).
3. No person has negative units.
4. All `fee_in` + `fee_out` units sum to zero (a fee only moves ownership; NAV, total units and price do not move).
5. Unit rounding 8 dp, USDT 6 dp; fee units round **down**.
6. HWM: deposit D -> H += D; fee = rate x max(0, E - H) only when positive; a shortfall is never reduced by withdrawing.

## Procedure
1. **Freshness.** Run `recon-check.cmd` (read-only; needs `backup.config.json`) or `node scripts/recon-check.mjs --file backups/ledger-<date>/ledger.json` on an export. Verdicts: `ok`, `review`, `not_fresh`, `no_data`. `no_data` is never an ok.
2. **Press Update Pool first** if the gap could be closed trades the pool value has not absorbed yet, then re-run.
3. **Classify the gap** (table below). Work top to bottom; stop at the first item that explains it to within tolerance.
4. **Check the invariants** on the export; any failure is a bug or a bad correcting entry, not a "timing" item.
5. **Write the note** (template below). Append the run to `backups/recon-log.jsonl` (the script does this).

| Gap cause | Looks like | Resolution |
|---|---|---|
| Closed trades not yet applied | Wallets above pool value by roughly recent PnL | Update Pool, re-run |
| Open-trade profit | Gap tracks open PnL | Expected; already in the formula, check the term is included |
| Deposit in transit | Pesos paid / USDT not yet in MEXC | Stays out of NAV until marked arrived (`arrived_at`); not an error |
| Peso top-up difference | Less USDT arrived than pesos/rate | Covered by fund manager's units (top-up rule); more arrived = manager's own money |
| Payout redeemed, not sent | Wallets higher than NAV by the payout | Included in expected; press Mark sent after sending |
| Spot/Futures move done by hand | Wallet split differs, total same | Not a ledger event; match MEXC by hand |
| Unregistered wallet (e.g. T-CORE not in `bot_wallets`) | Gap = that wallet's balance | Register it, or note the recon covers fewer wallets than `wallet_expected_count` |
| Stale/suspect snapshot | `not_fresh` | Bot stopped reporting; fix the bot, do not post by hand to force it |
| Unexplained | Gap beyond tolerance after all above | Stop. Price stays paused. No money step is priced until explained |

## Rules that bite
- Never fix a number to make the check pass. Pause, find it, correct with a new entry.
- A paused price keeps the last good price on screen; do not process deposits/withdrawals/transfers meanwhile.
- Investors never see pool size or other holders; keep any note you write for the manager only.
- Settlement is two-monthly (Jan/Mar/May/Jul/Sep/Nov 1, Manila time, 7-day window); a missed window is not settled late.

## Related skills
- `da-metric-reconciliation`: the same number differs between two places (dashboard vs ledger, report vs DB, monthly statement vs export). Its step "definition, scope, timezone first" matters here: Manila time vs UTC is a common cause.
- `da-data-quality-audit`: duplicates, nulls, freshness and value ranges on a ledger export or `exchange_snapshots` before trusting a recon (scripts are pandas, read-only, CSV in).
- `da-root-cause-investigation`: a gap or NAV move that the table above does not explain; decompose by wallet / bot / movement type.

## Close note template
```
LEDGER CLOSE - <period>, Manila time
NAV <usdt>   total units <u>   unit price <p>   books-vs-MEXC gap <g> (tol <t>)  verdict <ok|review|...>
Wallets used: <list>   expected count: <n>   snapshot age: <min>
Invariants 1-4: pass/fail (fail details)
Movements: deposits <n/usdt>  withdrawals <n/usdt>  transfers <n>  fees settled <units, usdt>
Open items: <item - owner - next step>
Corrections made: <reversed_of refs>
```
