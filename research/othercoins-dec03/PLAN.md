# Do the live rules work on coins the bots do not trade? Fixed before running (2026-12-03)
- Rules: today's BB-CORE v4 (x1.05), I-CORE, T-CORE, unchanged, engine `../replace-nov25/sim.js` (candles to 2026-11-24).
- Step 1, parity: on the live coins from 2024-01-01 the engine must reproduce the real-bot-code trades (`bot-tester/out/cur-2024`). Stop if it does not (guide: 95% of entries matched, R close).
- Coins: every coin in `candles/coins.json` that is in no live list (SOL ZEC NEAR ADA GALA ARB ETH SUI). No liquidity or performance filter.
- Measure: R per trade (v4 size weight applied), entries from 2024-01-01; also per year, and 2020-2023 for reference.
- Costs: fee 0.05% + slippage 0.02% per side + funding; then fee and slippage doubled.
- Range: month-block bootstrap of average R, 20,000 draws, seed 1, all coins of a month kept together.
- PASS per bot: the 90% range for 2024 onward is above zero at normal AND double costs.
- One run. No rule, coin or period changes after seeing results.
