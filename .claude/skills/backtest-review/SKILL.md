---
name: backtest-review
description: Design, run and judge backtests of the trading bots (BB-CORE, I-CORE, T-CORE and new strategy ideas) and compare live vs backtest. Use for any "test this strategy", "did it hold up", walk-forward, overfitting check, per-year/per-coin breakdown, drawdown or concentration question, or reading an existing report.
---

# Backtest review

> Paths are written from the `kb` folder: `SB/` = StrategyBacktester repo, `LDGR/` = ledger repo. Opened inside SB, drop the `SB/` prefix and use `../LDGR/`.

Adapted from the variance-analysis and anomaly-detection material in `finance-super-skill` and the concentration, seasonality and profit-by-segment skills in `openaccountant/skills`. Budget-vs-actual became backtest-vs-live; client concentration became PnL concentration by coin/bot/trade. Generic ML revenue forecasting, DCF, SOX and the Perplexity market-data tools were dropped.

## Two rules that come before everything else
1. **Backtest with the bots as they run today.** Any study of the live bots (BB-CORE, I-CORE, T-CORE) uses the real bot code: `node SB/bot-tester/run.js` (VPS settings in `vps.json`, rules v4, shared sizing, whole contracts). Do not use the `intel/` engine, `research/divergence-nov26/sim.js` or other research re-implementations for that: they lack rules v4 and differ from what is live. Use them only for brand-new strategy ideas, and say so in the report. If an old study used them, re-run on the bot-tester before quoting its numbers as "the bots".
2. **No peeking at future price action.** Every backtest is strictly point-in-time, with zero hindsight or look-ahead bias:
   - A signal, filter or feature may only use candles that had closed at the moment of the decision. Fill at the next candle's open, never at the signal candle.
   - Indicators, averages, percentiles, terciles and "normal" levels are computed from past data only (rolling or expanding), never from the whole period.
   - Thresholds and parameters are chosen on earlier years and judged on later ones. A cut point picked on the full history is hindsight and must be labelled as such.
   - Never decide a trade with data from after its entry (its later high/low, the month's result, the trend that followed).
   - Descriptions of what happened after entry ("the price then trended") may appear in a report only as a clearly labelled explanation, never as a rule or a signal.
   - Before publishing, run the look-ahead check (`ml4t-lookahead-bias`): shift every feature one candle later; a result that changes a lot was peeking.

## Step 0: do not repeat work
1. Search `SB/research/TESTED-STRATEGIES.md` for the idea. If it is there, do not re-test unless the new test changes what its "what would justify a re-test" column says.
2. Look up past results with `python SB/report-index/rq.py search "<topic>"`, not by grepping report files.
3. Use the local candle library (`SB/candles/candles.js`: `load('SOL','4h')`, 1m/1h/4h + funding, Binance USDT-M, closed bars). Do not write new fetchers; refresh with `node candles/update.js`.
4. "What would the live bots do" = `node SB/bot-tester/run.js` (real bot code, VPS settings in `vps.json`, simulated MEXC). The `intel/` and research engines re-implement rules and lack rules v4; do not use them to answer that question. Read `SB/bot-tester/README.md` for flags and what is simulated.
5. After every study add a row to TESTED-STRATEGIES.md (verdict, key numbers, evidence path).

## Freeze before you look
Write down, before running: entry/exit rules, coins, timeframe, costs, risk per trade, the pass rule, and the period split (in-sample vs unseen). A rule set changed after seeing results is a new test, and must be counted as one of N tried.

## Realistic costs (minimum)
Fee 0.05% per side, slippage 0.02%, real funding, stops triggered by candle high/low with gap fills at the open, whole contracts, free-margin limits. Always re-run with double costs and with entries one bar late; a result that dies there is not an edge.

## Metrics to report
Work in **R** (1R = stop distance risked) first, then in USD/% on a stated start capital.

| Metric | Note |
|---|---|
| Trades, win rate, avg R (expectancy), profit factor | Show win rate and payoff together; avg R is the headline |
| Total R by year and by month | Does it hold in every year or one lucky year? |
| Max drawdown (R and %), longest losing streak, time to recover | Compare against the bots' own stop-and-review lines in `LDGR/lib/perf.js` PROFILES (e.g. BB-Core dd_warn 18R / dd_stop 26R) |
| CAGR, Sharpe/Sortino on daily or monthly equity, Calmar | Secondary; do not quote Sharpe from a few dozen trades |
| Fees + funding as % of gross R | Cost drag |
| Exposure and trades per month | Needed to size the projection |

## Concentration (the HHI check, ported to PnL)
Share of total R by coin, by bot, by year, and by the best N trades. HHI = sum of squared % shares (under 1,500 spread, 1,500-2,500 moderate, over 2,500 concentrated). **Always report result without the best 3 trades** (the Dec/Jan study found Dec fell from +301R to -28R without them). A strategy that lives on 3 trades is a lottery ticket.

## Seasonality and regimes
Group R by calendar month and by year; report only if it repeats across years. With about 6 years of data, month-of-year patterns are weak evidence; the Dec/Jan study found no usable seasonal rule. Prefer regime splits (trend/chop, vol terciles) with enough trades per bucket (30+).

## Bias checklist (from the generic backtesting-frameworks skill)
| Bias | Here it means | Fix |
|---|---|---|
| Look-ahead | Signal uses the bar it fills on; indicator on an unclosed bar | Signal on close, fill next open (see `ml4t-lookahead-bias`) |
| Survivorship | Today's 14 candle-library coins were chosen with hindsight; delisted/dead coins are absent | Test on untraded coins; use the coin-fit ratio as the haircut |
| Selection | Best of thousands of configs reported as if it were one test | Count the trials; apply `ml4t-deflated-sharpe` and `ml4t-backtest-overfitting` |
| Overfitting | Parameters tuned on the full history | Fixed-first split, walk-forward (`ml4t-walk-forward-cv`), `ml4t-sensitivity-analysis` |
| Costs | Fees/slippage/funding ignored or too kind | `ml4t-cost-model`; always re-run at 2x costs |

Deeper method notes live in the `ml4t-*` skills (Apache-2.0, see `_licenses/ml4t-NOTICE.txt`). Their code samples use Python and `ml4t-*` libraries; take the method, not the imports, since the bots are JS.

## Overfitting checks (all required for a LEAD)
- Walk-forward or fixed-first split: pick parameters on early years, judge on later ones, once.
- Neighbour test: nearby parameter values should also work; a single sharp peak is noise.
- Other-coin test: run the same rules on untraded coins; a real edge shows partially.
- Shuffle/random-entry control and a count of how many variants were tried.
- Block bootstrap of trades for a spread of outcomes, not one equity line.
- Worst case: report the worst year and the worst start date, not the average.

## Backtest vs live (variance analysis)
Compare live trades (from `perf.js`: trades, avg R, win rate, slippage_r, fees_r) with the backtest expectation: gap = live - expected, split into **trade count** (volume), **avg R** (edge), **slippage/fees** (execution), **coin mix**. Judge only after the profile's `judge_after` trades (150). A rule not met is a reason to look, never an automatic action.

## Anomaly checks on the data itself
Before trusting a number: missing/duplicate candles, the known bad windows in `SB/candles/README.md` (e.g. 2024-10-28 20-22 UTC), coins not yet listed in early years, trades with R beyond a sane bound, and bar-by-bar look-ahead (signal on bar close, fill on next open).

## Related skills
- `bg-statistical-analyst`: is live really worse than the backtest, is variant A really better than B (test choice, effect size with interval, power: how many trades before the answer means anything, multiplicity). Use R per trade as the unit, not dollars.
- `da-root-cause-investigation`: "why did the bots lose this month" - decompose total R into trade count x avg R x coin mix x execution before blaming the strategy.
- `da-data-quality-audit`: candle and trade files (gaps, duplicates, bad windows) before a study.
- `da-analysis-assumptions-log`: the "freeze before you look" list, written as a log.
- `da-analysis-qa-checklist`: before a report goes to the owner or investors.

## Output
Local file only (md or html under the study's own folder, e.g. `research/<name>/RESULTS.md`; LDGR keeps html reports in `LDGR/reports/`). State: question, frozen rules, split, costs, table of metrics by year, concentration, controls, verdict (LIVE / PAPER / LEAD / REJECTED / INFO), and "what would justify a re-test".
