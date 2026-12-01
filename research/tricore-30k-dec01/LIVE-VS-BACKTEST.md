# Live Oct 24 - Nov 30, 2026 against the backtest (Dec 1, 2026)

Sources: ledger `closed_trades` (MEXC dollar results) and `bot_events` (entries, exits, R), production Supabase, read-only.
Replays: `node live-check.js`, bot-tester `verify` from Oct 24, Nov 1 and Nov 14 (MEXC candles, seeded with the live open positions).

## Live results (closed trades, MEXC figures)

| Month | Bot | Trades | Wins | R | USD | Fees | Funding |
|---|---|---:|---:|---:|---:|---:|---:|
| Oct (from Oct 24) | BB-CORE | 5 | 0 | -5.15 | -$21.10 | -$0.56 | -$0.01 |
| Nov | BB-CORE | 22 | 11 | +10.35 | +$50.87 | -$4.53 | +$0.53 |
| Nov | I-CORE | 6 | 3 | +3.24 | +$9.37 | -$0.25 | +$0.06 |
| Nov | T-CORE | 4 | 1 | -2.21 | -$4.61 | -$0.38 | -$0.09 |
| **Total** | | **37** | **15 (41%)** | **+6.23** | **+$34.53** | **-$5.72** | **+$0.49** |

Open on Nov 30 (not in the table): I-CORE +$7.37, T-CORE +$70.49 (6 trades running since Nov 8-14), BB-CORE flat.

## Same method? (replay of the live period with the real bot code)

| Replay start | Live entries | Same trade in the replay | Live exits | Same exit |
|---|---:|---:|---:|---:|
| Nov 14 (rules v3, today's coins) | 16 | 16 | 15 | 14 (the other: owner's hand-set SOL target) |
| Nov 1 | 40 | 19 | 32 | 14 |
| Oct 24 | 48 | 22 | 37 | 14 |

Before Nov 14 the bots ran older rule versions and coin lists (BB-CORE still had its 1:4 target and 5% risk on Oct 24, ARB from Nov 12, T-CORE live from Nov 7, rules v3 from Nov 14), so today's code cannot reproduce that stretch. Where the same trade exists, results agree: BB-CORE ZEC +4.37R live / +4.46R replay, I-CORE ZEC +3.47 / +3.95, I-CORE GALA +2.90 / +3.12, BB-CORE NEAR +1.29 / +1.27, GALA +1.87 / +1.92. Fill gaps from Nov 14: 0.01% to 0.24%.

## Is the live result normal for the backtest? (50,000 draws of the same number of trades from that bot's 2020-2026 trades)

| Bot | Closed live trades | Live R | Backtest: middle (9 in 10 range) | Chance backtest does this badly or worse |
|---|---:|---:|---:|---:|
| BB-CORE | 27 | +5.2 | +9.3 (-8.4 to +38.1) | 37% |
| I-CORE | 6 | +3.2 | +1.0 (-6.1 to +29.1) | 62% |
| T-CORE | 4 | -2.2 | -0.6 (-4.1 to +21.9) | 30% |
| **Total** | **37** | **+6.2** | normal for the backtest | |

Per-trade spread is about 4.1R against a backtest average of +0.67R a trade, so a month of live trades (37) is too few to prove or disprove the backtest; every bot is inside its normal range.
