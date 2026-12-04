# Martingale / zone-recovery hedge bot (15m entries, 1h/4h confluence): RESULTS

**Verdict: REJECTED. Do not deploy live.** (Study run 2026-12-04; frozen plan in `PLAN.md`.)

None of the 14,400 tested configurations passed the frozen rule. The idea combined RSI, swing ranges, EMA200, Ichimoku, Bollinger,
volume, five zone widths, three TP sizes, three sizing rules and 1-8 legs.
- In-sample, 38 configs (0.26%) had positive expectancy and 0 met the rule.
- Out-of-sample, 6 configs were positive.
- None of the entry signals has an edge on its own: every N = 1 (no martingale) configuration lost money.

The ladder does not create an edge. It turns many small wins into rare, very large losses. Across 5.5 million signal-free baskets,
every ladder shape stopped out more often than its payoff could afford.

## 1. What was tested
| Part | Options (every combination = one trial) |
|---|---|
| Entry, 15m closed bar | `rsi` RSI(14) crosses into 30/70 · `rsix` RSI crosses back out · `sweep` wick through last swing low/high and close back inside (liquidity sweep) · `bo` close breaks last swing high/low (breakout) · `bbrsi` close outside BB(20,2) with RSI in zone |
| Higher-TF confluence | none · with 1h EMA200 · with 4h EMA200 · with 4h Ichimoku cloud · only inside 4h cloud (range) · 15m BB squeeze |
| Volume | off / 15m volume > 1.5x 20-bar mean |
| Zone (hedge distance) Z | 1, 2, 3 x ATR(14,15m) · 0.3, 0.6 x current swing range |
| Take profit T | 1, 2, 3 x Z beyond the in-the-money leg's level (fixed, from the zone/range size) |
| Sizing | x1.5 · x2 (your $1, $2, $4 example) · `calc` (classic zone recovery: each leg solved so the next TP nets the target after costs) |
| Max legs N | 1 (no martingale), 2, 3, 4, 6, 8; after leg N the next trigger closes the basket (risk limit) |
| Basket exit | everything closes when net basket PnL, after closing costs and funding, reaches the target (= leg 1's profit at T) |

- Data: Binance USDT-M 5m candles. 15m, 1h and 4h bars were built from them. Real funding came from the candle library.
- Coins:
  - Selection: BTC, ETH, SOL, BNB, XRP, ADA, DOGE, LINK.
  - Hold-out (never used to pick): AVAX, DOT, LTC, NEAR.
- Periods: IS 2020-2023, OOS 2024 to Dec 2026.
- Costs: 0.05% fee + 0.02% slippage per side on every leg, real funding on each leg, and a re-run at 2x costs.
- Fills: every 5m bar is walked O-L-H-C or O-H-L-C, and grid levels jumped at the open fill at the open.
  Re-run with adverse-first order and with entries one bar late.
- 1R = the ladder's planned worst case (all N legs filled, then stopped), fixed when the basket opens. Results are in R per basket.
- Look-ahead audit (`audit.js`): every signal and feature was rebuilt from data truncated at 3 dates.
  17.9M values were identical, so nothing peeks.

## 2. In-sample grid (8 coins, 2020-2023): `out/rank-is.md`
- Positive avg R: **38 of 14,400** configs. Eligible under the frozen rule (all 4 years positive, at least 6/8 coins positive): **0**.
- Best t-stat of R per basket: **1.72**. With 14,400 trials, pure noise would produce a best of about 3.5-4, so this is a selection artefact.
  Every top config's neighbours (one parameter changed) averaged negative.
- Marginal effect of each factor (mean avg R per basket over all configs with that value):

| Factor | Best value | Worst value | Reading |
|---|---|---|---|
| Entry | bo -0.092 | bbrsi -0.106 | no entry family helps |
| HTF filter | none / ema4h -0.096 | incloud4h, squeeze -0.107 | confluence filters change nothing |
| Zone | 3 ATR -0.049 | 0.3 range -0.150 | wider zones lose less (costs are a smaller share), still negative |
| Legs N | 8: -0.032 | 1-2: -0.165 | more legs = smaller loss **per R**, because R grows faster than losses |
| Sizing | calc -0.081 | x1.5 -0.117 | |

- **No N = 1 configuration was positive.** The best per entry family, all negative:
  rsi+ema4h -0.018R, rsix -0.016R, bo -0.022R, bbrsi -0.032R, sweep -0.045R.
  The RSI/swing/confluence entries do not predict direction on 15m after costs. A recovery ladder cannot fix that.

## 3. Out-of-sample: `out/validate.md`, `out/rank-oos.md`
- OOS positive: **6 of 14,400**. IS→OOS rank correlation 0.97.
  The same structure ranks the same way in both periods ("deep ladders lose less per R"), and all of it is negative.
- The 5 best IS configs, re-run:

| Config (IS rank) | IS avg R | **OOS avg R** | OOS 2x costs | OOS adverse fills | OOS 1 bar late | **Hold-out coins** | Random entries, same ladder |
|---|---|---|---|---|---|---|---|
| rsix incloud4h+vol, Z 3ATR, T 2Z, calc, 8 legs (1) | +0.0079 | **-0.0203** | -0.0294 | -0.0220 | -0.0093 | **-0.0086** | -0.0105 |
| rsix squeeze+vol, Z 3ATR, T 1Z, calc, 8 legs (2) | +0.0010 | **+0.0004** | -0.0033 | -0.0012 | -0.0012 | **-0.0001** | -0.0009 |
| rsix none+vol, Z 3ATR, T 1Z, calc, 8 legs (3) | +0.0005 | **-0.0009** | -0.0024 | -0.0014 | -0.0012 | **-0.0017** | -0.0011 |
| rsix ema4h+vol, Z 3ATR, T 1Z, calc, 8 legs (4) | +0.0007 | **-0.0015** | -0.0023 | -0.0025 | -0.0029 | **-0.0011** | -0.0008 |
| rsix incloud4h+vol, Z 3ATR, T 3Z, x1.5, 8 legs (5) | +0.0110 | **-0.0528** | -0.0785 | -0.0596 | -0.0298 | **+0.0024** | -0.0248 |

Only config 2 stays above zero OOS, at +0.0004R per basket (PF 1.48 from a single stop in 1,280 baskets).
It is negative at 2x costs, with adverse fills, entered one bar late, and on the hold-out coins.
That is flat, not an edge. None of the five beats random entries on the same ladder by a meaningful margin.

## 4. Signal-free ladder test: `out/ladder.md` (added after the first IS look, labelled as such)
The best IS ladders had zero or one stop in four years, and expectancy cannot be read from a sample with no losses.
So every ladder shape was run with random, back-to-back entries on all 12 coins, 2020-2026:
352 shapes, about 5.5M baskets in total, with Z up to 5 ATR, T 0.5-3 x Z, x1.5 / x2 / calc and N 1-10.

| Max legs N | Mean avg R per basket | Mean stop rate | Break-even stop rate (what the wins can pay for) |
|---|---|---|---|
| 1 | -0.104 | 58.7% | 54.1% |
| 2 | -0.091 | 42.5% | 37.0% |
| 4 | -0.055 | 19.1% | 14.7% |
| 6 | -0.028 | 8.5% | 6.0% |
| 8 | -0.016 | 4.0% | 2.5% |
| 10 | -0.008 | 1.9% | 1.1% |

- At every depth the market stops the ladder more often than break-even allows. The gap is about the size of the costs.
  Crypto at these scales behaves close to a random walk, and on a random walk a martingale has zero expectancy before costs.
- 17 of 352 shapes came out positive, about 5%, which is what noise gives. For every one of them, the 95% upper bound of its stop rate is above break-even.
- Example, Z 3 ATR / T 1Z / x2:
  - N=4 stops 10.7% of baskets against a break-even of 8.3%.
  - N=8 stops 0.87% against 0.53%: a 99.1% win rate and still negative.

## 5. What it means for an account ($10,000, 8 coins, compounding; `out/account.md`)
| Setup | Win rate OOS | 1% risk per basket | 5% | 20% |
|---|---|---|---|---|
| Your example: RSI 30/70, zone 1 ATR, TP 3x, x2, 5 legs ($1, $2, $4, $8, $16) | 77.8% | **$0** | $0 | $0 |
| Image-style zone recovery: zone 1 ATR, TP 1x, calc, 8 legs | 99.4% | $3,836 (-62% DD) | $74 | $0 |
| Best IS config | 95.8% | $8,796 | $5,127 | $435 |
| Highest win rate (EA defaults) | 99.9% | $10,048 | $10,233 | $10,766 (20% DD from one stop) |

- "Risk per basket" means the ladder's full worst case equals that % of equity.
- Gross leverage at the deepest leg, per coin: about 1x at 1% risk for the 3-ATR ladders, and about 2x for the 1-ATR ones.
  At 20% risk it is 20-40x per coin, before running several coins at once.
- Margin is not the binding limit at sane risk. The cost and tail math is.

## 6. Why it fails (in one paragraph)
A martingale ladder does not change the expected value of the trades it holds. It changes their distribution: many small wins, and
rare losses that are 30-1,200 times bigger. The only ways to make it pay are:
- an entry that predicts direction, which none of the tested RSI, swing, sweep, breakout, EMA, Ichimoku, Bollinger or volume combinations did;
- or a market that reverts inside the zone more often than a random walk, which the 5.5M-basket test shows it does not, by about the cost margin.

Each extra leg adds fees and slippage on a larger position, and 15m zones are only 0.5-2% wide, so one round trip (0.14%) costs 7-28% of the zone.
The high win rate (95-99.9%) is exactly the warning the references give. Forexop's own test found 94-100% winning baskets in 13 of 16 losing settings.

## 7. What was built
- `lib.js`: the strategy engine. It covers the multi-TF features, all signal families, the ladder planner with exact worst-case R,
  and a 5m path basket simulator with fees, slippage and funding. `fetch5m.js` downloads the data. `audit.js` is the look-ahead audit.
- `grid.js`, `queue.js`, `rank.js`: the 14,400-config grid per coin, the parallel runner and the frozen-rule ranking.
  `validate.js` runs the OOS / hold-out / cost / fill / delay / random controls. `ladder.js` is the signal-free ladder test. `account.js` is the account view.
- `ea/ZoneRecoveryMTF.mq5` + `ea/README.md`: an MT5 Expert Advisor that ports the same logic. It has:
  - configurable entries, filters, zone, TP, sizing and legs, with pending-stop legs;
  - basket target, basket stop, time stop, equity kill switch and restart recovery;
  - a CSV log and a hedging-account check;
  - defaults set to the least-bad tested configuration;
  - a refusal to start on a real account unless `InpAllowRealAccount = true`.

  **It has not been compiled.** No MetaEditor was available, so compile it and test it on demo first.
- Reference notes (the three pages you sent) were summarised by a Haiku sub-agent. The EA port was written by a Sonnet sub-agent.
  The engine, grid, controls and verdict were done in the main session.

## 8. What would justify a re-test
- A different entry that shows a directional edge **on its own** (N = 1 positive OOS on hold-out coins, at 2x costs), tested here
  first without any ladder. Only then is adding a capped ladder worth measuring, and it should be compared against simply sizing that edge.
- A market that is measurably mean-reverting at the zone scale: the stop rate in `ladder.js` below break-even out-of-sample on untraded coins.
- Maker-only fills (rebates instead of 0.07% per side) would narrow the cost gap. The pre-cost gap is still not positive, so this alone is not enough.

## Bias checklist
- Look-ahead: audited (section 1).
- Selection: 14,400 trials counted, and the best t is below the noise maximum.
- Overfitting: frozen rule, IS/OOS split, neighbours, hold-out coins.
- Costs: 1x and 2x, plus funding.
- Fills: path and adverse-first orders, plus a one-bar delay.
- Survivorship: the coins are today's survivors. That would flatter the strategy, and it still failed.
- Section 4 was added after the first look and is labelled as such. It can only make the verdict stricter, not looser.

## 9. SOL-only follow-up: take profit 4 x zone (`out/sol4r.md`, `out/sol-rsi.md`, charts `out/sol-rsi.html`)
- 14,400 SOL configs (15m, 1h, 4h; TP = 4 x zone). True 4R (no martingale) hit rate averages about 19-24%; break-even is a bit above 20% after costs.
  Highest in-sample hit rates were 4h swing breakouts (35-39% in-sample, 18-29% out-of-sample).
  The best in-sample one, 4h breakout + volume, stop 2 ATR, TP 8 ATR: in-sample +0.88R (73 trades), out-of-sample 28.7% hit, +0.40R (80 trades, +32R, max DD 13R).
  This is a LEAD only: one coin, picked from thousands of trials, not yet checked on other coins or 2x costs.
- 1h RSI <= 30 long, x2 ladder, 4 x zone TP, first leg 100 USDT: the 5-leg ladder lost at all three zone widths (-892 to -1,309 USDT).
  Only 4 of 21 shapes were positive (3 ATR with 1-2 legs, 1-2 ATR with 8 legs), each smaller than its own drawdown and not stable by year.

## 10. Best candidate, stress-tested (`best.js`, `out/best.md`): 4h swing breakout + volume, stop 2 ATR, TP 8 ATR, no martingale
- SOL 2024-26: 80 trades, 28.7% win, +0.40R, +32.1R, PF 1.56, max DD 13.3R. 2x costs +0.37R. Entry one 4h bar late +0.16R (+3.1R without the best 3 trades).
- 11 other coins 2024-26: 956 trades, -0.003R (flat); 2x costs -0.032R. All years: +0.11R, but 2024 -11R, 2025 -17R, 2026 -1R.
- Verdict: LEAD for paper-trading on SOL only. It does not generalise out of sample, so the SOL result may be selection.
- Known engine limit: with no time stop, a short whose target is over 100% below entry (wide ATR after a spike) can never close
  (DOGE short, May 2021, stuck 2,035 days, so only 20 DOGE trades). DOGE's row is invalid. Treat other wide-zone 4h results with the same caution.

## 11. Same breakout rules on the bots' 8 coins (`botcoins.js`, `out/botcoins.md`)
- 2024-26: 676 trades, 24.3% win, +0.17R, PF 1.23, +117R, max DD 38R (closed trades), years +54 / +34 / +29. 2x costs +99R; 1 bar late +138R.
- Without SOL: +85R (2x costs +70R). SOL, GALA and SUI give about 83% of the 2024-26 R; the other five are near flat.
- Bot coins were chosen with hindsight for the bots, so this is not an untraded-coin test (that was section 10: flat). LEAD, paper only.

## 12. Full grid on 1h and 4h signal bars, 8 coins (`out/rank-is-h1.md`, `rank-oos-h1.md`, `rank-is-h4.md`, `rank-oos-h4.md`)
14,400 configs per timeframe and period. Positive average R: 1h 1,196 (2020-23) and 1,046 (2024-26); 4h 4,886 and 5,526.
| timeframe | config picked on 2020-23 by the frozen rule | 2020-23 baskets, avg R | 2024-26 baskets, avg R, coins positive |
|---|---|---|---|
| 1h | rsix + squeeze, zone 3 ATR, TP 3 zones, 2 legs x2 | 714, +0.112 | 618, -0.024 (-14.6R), 2/8 |
| 4h | sweep + 1h EMA, zone 1 ATR, TP 2 zones, 8 legs x2 | 324, +0.011 | 272, -0.004 (-1.2R), 4/8 |

Both picks lost on unseen years, so the martingale stays REJECTED. Many rows near the top of the rank tables show 100% wins and
very high t with average R near 0.002: 6-8 leg ladders that had not yet met a basket stop in that period. Their t is not meaningful.
