---
name: trading-projections
description: Project forward results for the pool and for one investor (growth ranges, drawdown odds, time to a goal, after performance fee, in USDT or pesos) from backtest or live trade history. Use for "what could 30,000 pesos become", "chance of a 50% fall", scenario tables, deposit/withdrawal plans, or investor-facing growth illustrations.
---

# Trading projections

> Paths are written from the `kb` folder: `SB/` = StrategyBacktester repo, `LDGR/` = ledger repo. Opened inside SB, drop the `SB/` prefix and use `../LDGR/`.

Adapted from the cash-flow-forecast, runway, financial-goals and scenario (bear/base/bull) material in `openaccountant/skills` and `finance-super-skill`. A 3-month moving average of "income" is the wrong tool for trading; this skill uses resampled trade results and shows ranges. The XGBoost revenue model and GL feature engineering were dropped (too little data, high overfit risk).

## Principle
A projection is a **range with odds, not a forecast**. Never show a single line as the expected future. Always show the middle case, a bad case, the chance of loss, and the chance of a deep fall, next to what the same method would have said about the past.

## Inputs
- Trade list in R (and USD where available): from `bot-tester/out/<run>/trades.csv`, or live closed trades (`LDGR/lib/perf.js` shape: `r`, `exit_ts`, `usd`, `symbol`).
- Sizing rule: risk % per trade, per-bot split (TRI-CORE shares 50/25/25), any US$ risk cap, rebalance dates (1 Jan/Apr/Jul/Oct).
- Fee rule: investor pays rate x gains above their high-water mark (default 20%), settled in units every two months; show **net of fee** for investors.
- FX: peso view uses live USD/PHP with USDT = 1 USD; the rate does not change units or USDT return.

## Method
1. **Realism haircut first.** Backtest averages overstate the future (coins picked in hindsight, today's contract sizes, no depth/partial fills). The planning case in `SB/research/tricore-30k-dec01/` keeps about 36% of the backtest average result (typical-coin ratio from coin-fit-nov27). Use that as the stated planning case and show the unhaircut "past repeats" case beside it, labelled as such.
2. **Block bootstrap** the trade (or monthly return) series, not iid draws, to keep streaks: sample blocks of consecutive trades/months, build 10,000+ paths over the horizon, compounding on the stated sizing rule. Fixed seed; state it.
3. **Per path record**: end value, min value (max drawdown), months underwater, time to hit goal.
4. **Report** percentiles (10 / 25 / 50 / 75 / 90), P(loss at horizon), P(fall of 30% / 50% at any point), P(reach goal), median time to goal.
5. **Apply the fee** per investor path (HWM) before quoting investor numbers; show gross pool and net investor separately.
6. **Contributions.** For monthly deposits, treat each as a new lot at that path's unit price; do not add contributions to "profit".
7. **Runway view (ported from runway-calculator).** For a risk-of-ruin line: starting capital / worst plausible drawdown speed. Use P(fall >= X%) and typical months-underwater, not "months of cash".

## Scenarios (bear / base / bull)
Define each as a rule change, not a feeling: costs x2 and fills 1 bar late (bear), planning haircut (base), unhaircut backtest (bull/"past repeats"). Weights only if the user supplies them; do not invent probabilities.

## Sanity gates before showing anything
- Horizon no longer than the span of data / 2; flag anything over 12 months as illustration.
- Compounded multi-year figures from a high-growth backtest (e.g. 311M from PHP 30,000) are arithmetic, not advice: show the 12-month planning view first and the long compounding only with the caveat.
- Check the bootstrap on the past: run it on years 1-4 and compare its range with years 5-6 actuals.
- Check end value against the books invariants (units x price) if reconciling to ledger numbers.
- No investor, unit or pool-size data in prompts to free/external models (matches `perf-analysis.js`); use bot-level numbers only.

## Related method skills (ml4t-*, method only; bots are JS, ignore their Python imports)
- `ml4t-risk-metrics`: drawdown, VaR/CVaR, tail measures for the path statistics in step 3-4.
- `ml4t-position-sizing`: volatility targeting and risk budgets; compare with the bots' real sizing before changing step 2 inputs.
- `ml4t-stress-test`: replay named crises (e.g. the Nov 2026 dump in `LDGR/reports/nov-2026-dump-playbook.html`) as a hard scenario next to the bootstrap.
- `ml4t-kill-switch`: the bots already have a drawdown halt; use this to describe/limit it, and model it with `bot-tester --no-halt` vs default.
- `ml4t-regime-awareness`: regimes scale risk, they are not timing signals.
- `da-time-series-analysis`: fine for decomposition, seasonality and anomaly flags on equity or funding series. **Do not use its ARIMA forecast for price or equity projection**; use the bootstrap above.
- `bg-statistical-analyst`: intervals and "how many months/trades before a difference is real".
- `da-analysis-qa-checklist`: run before any investor-facing illustration.

## Output
Local file only (md/html in the study folder; investor-facing illustrations go in `LDGR/reports/`). Include: assumptions table (sizing, costs, haircut, fee, FX, seed, paths), percentile table, odds table, the past-check, and a one-line disclaimer that results are illustrations from past tests and can be lost. Add a row to `SB/research/TESTED-STRATEGIES.md` (ILLUSTRATION) when it is a new study.
