# December and January: size of the market moves, long vs short (backtest)

Same trades as RESULTS.md. A trade counts in the month it closed (it may have opened earlier). Results in R (risk units), costs included.
"Middle coin" = median of the live coins listed that month. "Swing" = highest price over lowest price in the month. big = at least 1.25x the all-month middle swing, quiet = 0.8x or less.

## December moves
| Month | BTC | Middle coin, start to end | Coins up / down | Middle coin, low to high swing | Swing rank (1 = wildest of 81) | Size |
|---|---|---|---|---|---|---|
| Dec 2020 | +47% | +5% | 3 / 2 | 76% | 22 | big |
| Dec 2021 | −19% | −20% | 1 / 5 | 71% | 26 | normal |
| Dec 2022 | −4% | −25% | 0 / 6 | 43% | 61 | quiet |
| Dec 2023 | +12% | +43% | 7 / 1 | 68% | 30 | normal |
| Dec 2024 | −3% | −21% | 1 / 7 | 78% | 17 | big |
| Dec 2025 | −3% | −9% | 1 / 7 | 36% | 66 | quiet |
| **Total** | +21% | −35% | 13 / 28 | 69% | all months middle 57% | 2 big, 2 quiet |

## January moves
| Month | BTC | Middle coin, start to end | Coins up / down | Middle coin, low to high swing | Swing rank (1 = wildest of 81) | Size |
|---|---|---|---|---|---|---|
| Jan 2021 | +14% | +78% | 5 / 0 | 123% | 7 | big |
| Jan 2022 | −17% | −31% | 0 / 6 | 105% | 9 | big |
| Jan 2023 | +40% | +72% | 6 / 0 | 92% | 12 | big |
| Jan 2024 | +1% | −11% | 2 / 6 | 57% | 41 | normal |
| Jan 2025 | +9% | −4% | 2 / 6 | 53% | 46 | normal |
| Jan 2026 | −10% | −18% | 0 / 8 | 78% | 18 | big |
| **Total** | +32% | +50% | 15 / 26 | 85% | all months middle 57% | 4 big, 0 quiet |

## December, long vs short
| Month | Long trades | Long win | Long result | Short trades | Short win | Short result | Both | Money made by | Best 3 trades |
|---|---|---|---|---|---|---|---|---|---|
| Dec 2020 | 25 | 12% | −10.2R | 22 | 41% | −2.2R | −12.4R | neither | ADA long +8.2R, SOL short +3.3R, SOL short +2.1R |
| Dec 2021 | 19 | 42% | +93.8R | 31 | 32% | −11.0R | +82.7R | longs | GALA long +58.6R, GALA long +34.9R, NEAR long +5.4R |
| Dec 2022 | 8 | 13% | −6.4R | 25 | 48% | +10.4R | +4.0R | shorts | GALA short +8.3R, NEAR short +4.1R, SOL short +2.2R |
| Dec 2023 | 38 | 45% | +113.5R | 10 | 20% | −6.8R | +106.7R | longs | ADA long +59.6R, ADA long +28.8R, ARB long +8.8R |
| Dec 2024 | 30 | 50% | +144.1R | 24 | 38% | −3.8R | +140.3R | longs | ADA long +47.3R, ADA long +25.1R, GALA long +23.6R |
| Dec 2025 | 4 | 0% | −4.2R | 43 | 21% | −16.0R | −20.1R | neither | ADA short +3.6R, GALA short +3.0R, ADA short +2.4R |
| **Total** | 124 | 35% | +330.6R | 155 | 33% | −29.4R | +301.2R | longs 110% of the total | - |

## January, long vs short
| Month | Long trades | Long win | Long result | Short trades | Short win | Short result | Both | Money made by | Best 3 trades |
|---|---|---|---|---|---|---|---|---|---|
| Jan 2021 | 18 | 50% | +23.8R | 5 | 0% | −4.6R | +19.2R | longs | SOL long +10.9R, ZEC long +6.1R, ADA long +4.6R |
| Jan 2022 | 7 | 43% | −1.8R | 22 | 68% | +36.9R | +35.2R | shorts | SOL short +13.5R, GALA short +12.0R, ZEC short +6.5R |
| Jan 2023 | 21 | 52% | +22.1R | 15 | 47% | +23.0R | +45.2R | both | GALA long +9.5R, SOL long +8.1R, NEAR short +7.3R |
| Jan 2024 | 31 | 32% | +255.2R | 32 | 31% | −7.1R | +248.1R | longs | SOL long +99.0R, NEAR long +54.3R, ADA long +38.8R |
| Jan 2025 | 23 | 13% | −5.2R | 49 | 27% | −16.0R | −21.2R | neither | SUI long +7.7R, SOL long +4.0R, SOL long +3.6R |
| Jan 2026 | 32 | 25% | −17.8R | 26 | 88% | +31.0R | +13.2R | shorts | SUI short +5.0R, SOL short +4.1R, ADA short +3.4R |
| **Total** | 132 | 33% | +276.3R | 149 | 46% | +63.3R | +339.6R | longs 81% of the total | - |

## All calendar months
| Calendar month | Middle swing | Long trades | Long result | Short trades | Short result | Both |
|---|---|---|---|---|---|---|
| Jan | 85% | 132 | +276.3R | 149 | +63.3R | +339.6R |
| Feb | 60% | 93 | +106.2R | 142 | +113.7R | +219.9R |
| Mar | 59% | 159 | +263.2R | 156 | −6.6R | +256.6R |
| Apr | 77% | 172 | +77.0R | 142 | +30.3R | +107.3R |
| May | 52% | 152 | +63.3R | 169 | +32.2R | +95.5R |
| Jun | 55% | 88 | +35.9R | 211 | +163.6R | +199.5R |
| Jul | 54% | 159 | +10.2R | 161 | +5.3R | +15.5R |
| Aug | 49% | 149 | +98.6R | 163 | +77.7R | +176.3R |
| Sep | 41% | 138 | +257.8R | 164 | −12.7R | +245.1R |
| Oct | 36% | 189 | +121.5R | 218 | −33.3R | +88.1R |
| Nov | 68% | 129 | +478.7R | 165 | +72.8R | +551.4R |
| Dec | 69% | 124 | +330.6R | 155 | −29.4R | +301.2R |
| **Total** | 57% | 1684 | +2119.2R | 1995 | +476.9R | +2596.2R |
