# T-CORE trailing stop 14 -> 11 ATR (recorded 2026-11-27)

**Status: LEAD (worth a paper test). Nothing committed, no bot changed. No Opus review yet.**

Recorded from a summary the owner pasted. The test code and raw results are not in this folder yet
(the owner said they will be in StrategyBacktester later), so the numbers below have not been re-run here.

**Update (Dec 1 merge):** the study files arrived in commit `b3b1354`: `../LEAD-tcore-trail11.md` (same figures as below) and `../both-nov27/`.

Changing T-CORE's trailing stop from 14 to 11 ATR improves the current setup modestly: a bit more profit and
a slightly smaller drawdown.

## Whole TRI-CORE account (50/25/25, live US$600 account, US$500 risk cap, Nov 2026)

| | Current (trail 14) | Trail 11 | Change |
|---|---|---|---|
| End balance, 2020 to Nov 2026 | US$782,730 | US$824,365 | +5.3% |
| Worst fall | 43.7% | 43.1% | -0.6 pts |
| Fresh start 2024: end on US$600 | US$62,335 | US$69,710 | +11.8% |
| Fresh start 2024: fall | 49.1% | 46.4% | -2.7 pts |
| Unseen flat 2024-26: growth/yr / fall | 640.9% / 53.0% | 709.0% / 52.7% | +68 pts / -0.3 pts |
| Fills 1h late: fall | 49.2% | 44.0% | -5.2 pts |
| Double costs: growth/yr / fall | 179.3% / 44.2% | 181.3% / 43.6% | +2 pts / -0.6 pts |

No Total row: the rows are separate scenarios and cannot be added.

## Why it improves
- T-CORE trades more: 1,268 trades against 1,152.
- T-CORE earns more: R rises from 1,057 to 1,155, about 9%. Win rate is the same, 37%.
- The whole account improves less because T-CORE is only 25% of it: a 9% gain there becomes about 5% overall.

## What it does not do
- Full-history drawdown barely moves, 43.7% to 43.1%.
- The 2024 start shows a larger fall improvement (2.7 points), but that is one start date.
- The shuffled-trade test was run on trail 10, not 11.
- Trail 11 is only neutral on the 9 coins we don't trade, so the shuffle is not expected to help there.
- No Opus review.

## Verdict
A small but consistent improvement. Worth a paper test; do not expect a big change to the results.

## Earlier related work
- `../sell-too-soon/results.md` (Nov 17): trail 10-13 beat 14 in both halves; trail 9 was worse.
- `../bb-tweak-nov25/VALIDATE.md` (Nov 25): trail 12 profit gain on the live coins only.
- `../replace-nov25/REPORT.md` and `../opus-validate-nov25/REPORT.md` (Nov 25): trail 12 rejected
  (drawdown goal; rejected for live).
