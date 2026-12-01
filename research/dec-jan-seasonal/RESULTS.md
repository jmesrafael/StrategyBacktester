# December and January, year by year (backtest)

Run 2026-12-01. Past-price test, not live trading. BB-CORE, I-CORE, T-CORE on 8 live coins, v3 rules (not BB v4),
2.5% risk per trade, fees + slippage + funding, split reset to 50/25/25 on the 1st of each month, before the investor fee.
A month counts the trades that closed in it. Data 2020-01-05 to 2026-11-30. Coins join from their listing date. Coins and rules were chosen on this history.

## December
| Month | BB-CORE | I-CORE | T-CORE | All 3 (50/25/25) | ₱1,000 gain/loss | Worst fall inside month | Trades | Win rate | BTC price | SOL price |
|---|---|---|---|---|---|---|---|---|---|---|
| Dec 2020 | −6% | −5% | −17% | **−9%** | −₱87 | −13% | 47 | 26% | +47% | −23% |
| Dec 2021 | −9% | +136% | +56% | **+44%** | +₱436 | −9% | 50 | 36% | −19% | −19% |
| Dec 2022 | +19% | −7% | −5% | **+6%** | +₱64 | −13% | 33 | 39% | −4% | −30% |
| Dec 2023 | +120% | +75% | −4% | **+78%** | +₱777 | −19% | 48 | 40% | +12% | +72% |
| Dec 2024 | −14% | +179% | +172% | **+81%** | +₱810 | −6% | 54 | 44% | −3% | −20% |
| Dec 2025 | −22% | −17% | −17% | **−20%** | −₱198 | −20% | 47 | 19% | −3% | −7% |
| **Total** | +49% | +743% | +166% | **+260%** | +₱1,802 | −20% | 279 | 34% | +21% | −44% |

## January
| Month | BB-CORE | I-CORE | T-CORE | All 3 (50/25/25) | ₱1,000 gain/loss | Worst fall inside month | Trades | Win rate | BTC price | SOL price |
|---|---|---|---|---|---|---|---|---|---|---|
| Jan 2021 | +54% | −2% | −6% | **+25%** | +₱251 | −6% | 23 | 39% | +14% | +183% |
| Jan 2022 | +74% | −1% | +7% | **+38%** | +₱383 | −4% | 29 | 62% | −17% | −41% |
| Jan 2023 | +49% | +29% | +34% | **+40%** | +₱399 | −7% | 36 | 50% | +40% | +140% |
| Jan 2024 | −32% | +28% | +657% | **+155%** | +₱1,552 | −11% | 63 | 32% | +1% | −5% |
| Jan 2025 | −5% | −20% | −32% | **−16%** | −₱157 | −23% | 72 | 22% | +9% | +22% |
| Jan 2026 | −1% | −2% | −6% | **−2%** | −₱24 | −16% | 58 | 53% | −10% | −15% |
| **Total** | +153% | +26% | +548% | **+408%** | +₱2,404 | −23% | 281 | 40% | +32% | +292% |

## December, in R (risk units)
| Month | BB-CORE | I-CORE | T-CORE | All 3 | All 3 without its best 3 trades |
|---|---|---|---|---|---|
| Dec 2020 | −2.9R | −1.6R | −7.9R | −12.4R | −26.0R |
| Dec 2021 | −3.3R | +59.2R | +26.9R | +82.7R | −16.2R |
| Dec 2022 | +8.0R | −2.1R | −1.8R | +4.0R | −10.5R |
| Dec 2023 | +46.8R | +61.7R | −1.7R | +106.7R | +9.5R |
| Dec 2024 | −5.2R | +75.8R | +69.6R | +140.3R | +44.4R |
| Dec 2025 | −9.4R | −3.4R | −7.3R | −20.1R | −29.1R |
| **Total** | +33.9R | +189.6R | +77.7R | +301.2R | −28.0R |

## January, in R
| Month | BB-CORE | I-CORE | T-CORE | All 3 | All 3 without its best 3 trades |
|---|---|---|---|---|---|
| Jan 2021 | +22.1R | −0.7R | −2.3R | +19.2R | −2.4R |
| Jan 2022 | +31.3R | −0.3R | +4.2R | +35.2R | +3.1R |
| Jan 2023 | +23.0R | +12.3R | +9.9R | +45.2R | +20.4R |
| Jan 2024 | −15.3R | +29.9R | +233.4R | +248.1R | +56.0R |
| Jan 2025 | −1.8R | −8.6R | −10.8R | −21.2R | −36.6R |
| Jan 2026 | +0.7R | −0.7R | +13.2R | +13.2R | +0.7R |
| **Total** | +60.0R | +32.0R | +247.6R | +339.6R | +41.2R |

## December then January
| Stretch | December | January | Both together | ₱1,000 gain/loss |
|---|---|---|---|---|
| Dec 2020 + Jan 2021 | −9% | +25% | **+14%** | +₱142 |
| Dec 2021 + Jan 2022 | +44% | +38% | **+99%** | +₱987 |
| Dec 2022 + Jan 2023 | +6% | +40% | **+49%** | +₱489 |
| Dec 2023 + Jan 2024 | +78% | +155% | **+353%** | +₱3,535 |
| Dec 2024 + Jan 2025 | +81% | −16% | **+53%** | +₱525 |
| Dec 2025 + Jan 2026 | −20% | −2% | **−22%** | −₱218 |
| **Total** | +260% | +408% | **+1727%** | +₱5,460 |

## Against the other months
| Calendar month | Years | Green | Average | Middle (median) | Worst | Best | Total R | R per month |
|---|---|---|---|---|---|---|---|---|
| Jan | 6 | 4 | +40% | +32% | −16% | +155% | +339.6R | +56.6R |
| Feb | 6 | 5 | +32% | +18% | −9% | +117% | +219.9R | +36.6R |
| Mar | 7 | 4 | +13% | +14% | −20% | +50% | +256.6R | +36.7R |
| Apr | 7 | 5 | +9% | +3% | −15% | +58% | +107.3R | +15.3R |
| May | 7 | 4 | +18% | +2% | −5% | +79% | +95.5R | +13.6R |
| Jun | 7 | 7 | +21% | +15% | +5% | +50% | +199.5R | +28.5R |
| Jul | 7 | 4 | +1% | +0% | −18% | +19% | +15.5R | +2.2R |
| Aug | 7 | 5 | +22% | +26% | −18% | +56% | +176.3R | +25.2R |
| Sep | 7 | 5 | +20% | +16% | −15% | +80% | +245.1R | +35.0R |
| Oct | 7 | 4 | +9% | +16% | −22% | +34% | +88.1R | +12.6R |
| Nov | 7 | 5 | +56% | +27% | −10% | +256% | +551.4R | +78.8R |
| Dec | 6 | 4 | +30% | +25% | −20% | +81% | +301.2R | +50.2R |
| **Total (all months)** | 81 | 56 | +22% | +14% | −22% | +256% | +2596.2R | +32.1R |

## Same months on the continuing account (split drifts, as on the public backtest page)
| Month | As the account ran, before fee | As the account ran, after 20% fee |
|---|---|---|
| Dec 2020 | −9% | −9% |
| Jan 2021 | +28% | +28% |
| Dec 2021 | +11% | +3% |
| Jan 2022 | +48% | +46% |
| Dec 2022 | +14% | +13% |
| Jan 2023 | +46% | +45% |
| Dec 2023 | +111% | +87% |
| Jan 2024 | −17% | −10% |
| Dec 2024 | −4% | −3% |
| Jan 2025 | −8% | −10% |
| Dec 2025 | −21% | −28% |
| Jan 2026 | −2% | −2% |
| **Total** | +277% | +193% |
