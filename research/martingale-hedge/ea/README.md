# ZoneRecoveryMTF (MT5 Expert Advisor)

MQL5 port of the martingale / zone-recovery study engine (`../lib.js`: `signal()`, `plan()`, `simCoin()`; frozen plan in `../PLAN.md`). Built so live and Strategy Tester results can be compared with the JS backtest.

**WARNING: the research behind this EA REJECTED the strategy (see `../RESULTS.md`).** 14,400 configurations were tested; none had a positive edge in-sample that held out-of-sample, on hold-out coins, and at 2x costs. Ladders win 95-99.9% of baskets and still lose money, because the rare full-ladder stop costs more than all the small wins. The EA exists to reproduce and forward-check the research on a demo account. By default it **refuses to start on a real account** (`InpAllowRealAccount = false`).

## What it does
1. On each new closed signal-TF bar (default M15) it reads closed-bar (shift 1) values only, evaluates the entry type and filter, and if there is a signal and no basket is open, enters at market (= next bar open in the backtest).
2. Leg 1 is in the signal direction. Levels: long start U = entry, D = U - Z; short start D = entry, U = D + Z. Legs alternate direction; long legs trigger at U, short legs at D, up to MaxLegs.
3. Next leg is armed as a pending BUY STOP / SELL STOP at its level (exact level fill, survives EA downtime; if price already crossed the level it opens at market instead).
4. Basket closes (all legs) when net floating P/L (profit + swap + commission) >= target G = leg-1 profit at distance T. Basket stop: when MaxLegs are open and price reaches the next trigger level (monitored per tick by the EA, not a server-side stop). Optional time stop, equity-DD kill switch.
5. Sizing: MULTIPLIER (each leg = previous x multiplier) or CALC (port of `plan()`: leg solved so the basket nets G at that side's TP, after fee/slip estimates). Base size: fixed lots, or % of equity risked at the ladder worst case (leg 1 sized so that worst case, all legs filled then stopped, equals RiskPercent). Lots are rounded to the symbol step; if any leg is outside min/max/step, volume limit, or margin is insufficient, no basket is opened (and it is logged). If a later leg cannot be opened, the basket is closed.
6. One basket per symbol and magic. State (U/D/Z/T/G/leg lots) is stored in terminal GlobalVariables and rebuilt from open positions after a restart. Positions with the magic but no saved state are closed.
7. Every basket is appended to `MQL5/Files/ZoneRecovery_<symbol>_<magic>.csv` (open time, close time, dir, legs, lot1, Z, T, target, profit, reason). Reasons: tp, stop, time, killswitch, margin, size_fail, closed_external, closed_offline, unrecoverable_state.

**Requires a HEDGING account.** On netting/exchange accounts the EA refuses to start (long and short legs would merge into one net position). Tester: pick a hedging account type in the tester settings.

## Parameters (defaults)
Defaults = the highest-win-rate configuration from the study (RSI cross-back + 15m BB squeeze + volume, zone 3 ATR, TP 1x zone, calc sizing, 8 legs, 1% equity at the ladder worst case). It won 99.9% of baskets and was flat (+0.0004R per basket) out-of-sample, negative at 2x costs. It is the least-bad tested setting, not a profitable one.

| Group | Input | Default |
|---|---|---|
| Signal | InpSignalTf / InpTfH1 / InpTfH4 | M15 / H1 / H4 |
| | InpEntry | ENTRY_RSI_CROSS_BACK (also ENTRY_RSI_INTO_ZONE, ENTRY_SWEEP, ENTRY_BREAKOUT, ENTRY_BB_RSI) |
| | InpRsiPeriod / InpRsiOs (OB = 100 - OS) | 14 / 30 |
| | InpBbPeriod / InpBbDev | 20 / 2.0 |
| | InpSwingK | 5 |
| Filters | InpFilter | FILTER_SQUEEZE (also NONE, EMA_H1, EMA_H4, ICHI_H4, IN_CLOUD_H4) |
| | InpUseVolume / InpVolMult | true / 1.5 (tick volume > mult x 20-bar mean) |
| Zone | InpZoneMode | ZONE_ATR (or ZONE_RANGE) |
| | InpAtrPeriod / InpZoneAtrMult | 14 / 3.0 |
| | InpZoneRangeFrac | 0.3 (RANGE: frac x swing range, clamp 0.5..6 ATR, fallback 2 ATR) |
| | InpTpRatio | 1.0 (T = ratio x Z) |
| Ladder | InpMaxLegs | 8 (1..20) |
| | InpSizing / InpMultiplier | SIZE_CALC / 2.0 (or SIZE_MULTIPLIER) |
| | InpFeeRate / InpSlipRate | 0.0005 / 0.0002 (per side, used only by CALC and the worst-case risk model) |
| | InpBase | BASE_RISK (or BASE_LOTS) |
| | InpBaseLots / InpRiskPercent | 0.01 / 1.0 |
| | InpCheckMargin | true |
| Exit / protection | InpCommBothSides | true (open commission counted twice in basket P/L) |
| | InpTimeStopHours | 0 (off) |
| | InpKillDdPercent / InpClearKill | 10 / false |
| | InpMaxSpreadPts | 0 (off) |
| | InpUseHours / InpStartHour / InpEndHour | false / 0 / 24 (server time) |
| General | InpMagic / InpDeviation / InpWriteCsv | 20261204 / 20 / true |
| | InpAllowRealAccount | false (refuses real accounts) |

Kill switch: when equity falls InpKillDdPercent below its peak, everything is closed and trading stops (flag persists). To re-enable, start the EA once with InpClearKill = true (resets flag and peak), then set it back to false.

## Backtest in the MT5 Strategy Tester
- Expert: ZoneRecoveryMTF, symbol e.g. BTCUSD / any CFD, Period = signal TF (M15).
- Modelling: **Every tick based on real ticks** (the ladder depends on intrabar order and exact level fills).
- Account: **hedging** (Settings: Account type / Deposit with hedging leverage), realistic leverage and deposit.
- Date range: match the study (IS 2020-2023, OOS 2024 on).
- Compile first in MetaEditor (F7); this file was written without a compiler available.

## Known differences vs the JS backtest
- JS fills at modelled levels with a fixed slippage and 5m paths; MT5 uses real spread/commission and real ticks.
- Entry price is the actual ask/bid at the new bar (JS: bar open); levels U/D are set from the real fill.
- Funding is not modelled by the EA; swap is (included in basket P/L).
- Ichimoku cloud is computed in code from closed H4 highs/lows (no indicator handle) to match `lib.js` exactly.
