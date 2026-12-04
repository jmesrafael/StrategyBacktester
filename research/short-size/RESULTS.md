# Smaller short size on TRI-CORE (Dec 4, 2026): REJECTED

Real bot code through bot-tester; only the sandbox copy of live.js scales size by side. Rules frozen in run.js. TS50 (T-CORE only) was added after a screen on baseline trades (screen/), picked on 2020-22. 22 screen variants + the real-run variants were tried. Base 2020-22 equals bot-tester/out/winloss-2020 at 2023-01-01. Coins were chosen with hindsight; dollar figures compare scenarios and are not a forecast. Entry-one-candle-late was not run because nothing passed.

## 2020-2022, costs 1x ($1,000 start)

| Scenario | End | Growth/yr | Worst drop | Growth/drop | vs same-drop control | Longest under peak (days) | Trades | Too-small skips | Halted | Closed P&L without best 3 | 2020 | 2021 | 2022 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Current TRI-CORE | $143,294 | 423.1% | -49.6% | 8.53 | - | 196 | 1215 | 0 | 0 | $88,698 | 121% | 2459% | 153% |
| Shorts x0.75 | $117,056 | 389.0% | -48.2% | 8.07 | -17.5 pts | 140 | 1219 | 0 | 0 | $66,856 | 126% | 2530% | 97% |
| Shorts x0.5 | $90,640 | 349.0% | -47.1% | 7.41 | -43.9 pts | 140 | 1221 | 0 | 0 | $43,425 | 131% | 2625% | 44% |
| Shorts x0.25 | $64,176 | 300.2% | -47.2% | 6.36 | -93.6 pts | 234 | 1221 | 0 | 0 | $20,979 | 135% | 2729% | -3% |
| No shorts | $28,998 | 207.1% | -60.2% | 3.44 | - | 401 | 619 | 3204 | 0 | -$5,663 | 134% | 2350% | -49% |
| T-CORE shorts x0.5 | $138,447 | 417.1% | -48.3% | 8.63 | 9.4 pts | 196 | 1219 | 0 | 0 | $86,267 | 131% | 2634% | 119% |
| Longs x0.5 (check) | $42,572 | 249.1% | -38.0% | 6.56 | -30.9 pts | 116 | 1221 | 0 | 0 | $23,272 | 48% | 551% | 342% |
| All trades x0.75 (control) | $71,554 | 315.0% | -40.8% | 7.72 | - | 196 | 1221 | 0 | 0 | $43,533 | 88% | 1317% | 168% |
| All trades x0.5 (control) | $22,460 | 182.1% | -30.2% | 6.03 | - | 196 | 1221 | 0 | 0 | $14,074 | 56% | 612% | 102% |

## 2020-2022, costs 2x ($1,000 start)

| Scenario | End | Growth/yr | Worst drop | Growth/drop | vs same-drop control | Longest under peak (days) | Trades | Too-small skips | Halted | Closed P&L without best 3 | 2020 | 2021 | 2022 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Current TRI-CORE | $127,740 | 403.4% | -49.9% | 8.08 | - | 196 | 1214 | 0 | 0 | $76,357 | 108% | 2275% | 159% |
| Shorts x0.75 | $103,047 | 368.7% | -48.5% | 7.59 | -17.2 pts | 196 | 1219 | 0 | 0 | $56,519 | 113% | 2368% | 96% |
| Shorts x0.5 | $77,865 | 326.9% | -47.5% | 6.88 | -46.2 pts | 161 | 1221 | 0 | 0 | $35,128 | 119% | 2478% | 38% |
| Shorts x0.25 | $55,342 | 281.0% | -47.7% | 5.88 | -94.9 pts | 235 | 1221 | 0 | 0 | $16,176 | 124% | 2591% | -8% |
| No shorts | $25,078 | 192.6% | -62.5% | 3.08 | - | 401 | 619 | 3204 | 0 | -$6,781 | 124% | 2241% | -52% |
| T-CORE shorts x0.5 | $123,682 | 398.1% | -48.8% | 8.15 | 8.7 pts | 196 | 1219 | 0 | 0 | $74,796 | 118% | 2455% | 123% |
| Longs x0.5 (check) | $35,240 | 227.8% | -39.6% | 5.75 | -47.6 pts | 117 | 1221 | 0 | 0 | $18,841 | 42% | 514% | 304% |
| All trades x0.75 (control) | $61,319 | 294.2% | -41.2% | 7.14 | - | 196 | 1221 | 0 | 0 | $36,498 | 80% | 1235% | 156% |
| All trades x0.5 (control) | $19,806 | 170.5% | -30.5% | 5.59 | - | 196 | 1221 | 0 | 0 | $12,119 | 51% | 583% | 92% |

## 2023 to Nov 2026, costs 1x ($1,000 start)

| Scenario | End | Growth/yr | Worst drop | Growth/drop | vs same-drop control | Longest under peak (days) | Trades | Too-small skips | Halted | Closed P&L without best 3 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Current TRI-CORE | $443,390 | 374.4% | -53.6% | 6.98 | - | 225 | 2515 | 0 | 0 | $254,348 | 705% | 348% | 544% | 91% |
| Shorts x0.75 | $373,726 | 354.1% | -53.9% | 6.57 | - | 268 | 2531 | 0 | 0 | $220,231 | 635% | 303% | 514% | 105% |
| Shorts x0.5 | $301,183 | 329.7% | -55.4% | 5.95 | - | 269 | 2542 | 0 | 0 | $184,277 | 538% | 257% | 464% | 134% |
| Shorts x0.25 | $234,853 | 303.3% | -57.5% | 5.27 | - | 276 | 2548 | 0 | 0 | $148,025 | 435% | 206% | 407% | 182% |
| No shorts | $112,185 | 233.9% | -66.3% | 3.53 | - | 312 | 1258 | 6720 | 506 | $76,157 | 203% | 131% | 320% | 282% |
| T-CORE shorts x0.5 | $431,852 | 371.2% | -53.0% | 7.00 | 0.4 pts | 225 | 2535 | 0 | 0 | $245,942 | 692% | 353% | 553% | 84% |
| Longs x0.5 (check) | $205,240 | 289.6% | -49.9% | 5.81 | -62.1 pts | 120 | 2560 | 0 | 0 | $146,662 | 388% | 168% | 390% | 220% |
| All trades x0.75 (control) | $264,460 | 315.7% | -43.9% | 7.20 | - | 224 | 2545 | 0 | 0 | $176,885 | 490% | 228% | 448% | 149% |
| All trades x0.5 (control) | $128,722 | 245.9% | -32.7% | 7.51 | - | 156 | 2556 | 0 | 0 | $89,281 | 300% | 139% | 301% | 236% |

## 2023 to Nov 2026, costs 2x ($1,000 start)

| Scenario | End | Growth/yr | Worst drop | Growth/drop | vs same-drop control | Longest under peak (days) | Trades | Too-small skips | Halted | Closed P&L without best 3 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Current TRI-CORE | $332,110 | 340.6% | -58.1% | 5.86 | - | 225 | 2515 | 0 | 0 | $209,819 | 563% | 247% | 459% | 158% |
| Shorts x0.75 | $297,317 | 328.3% | -58.6% | 5.60 | - | 269 | 2533 | 0 | 0 | $187,130 | 503% | 246% | 437% | 165% |
| Shorts x0.5 | $258,312 | 313.2% | -59.0% | 5.31 | - | 276 | 2542 | 0 | 0 | $165,679 | 441% | 218% | 435% | 181% |
| Shorts x0.25 | $205,309 | 289.7% | -60.2% | 4.81 | - | 281 | 2547 | 0 | 0 | $130,120 | 367% | 176% | 376% | 235% |
| No shorts | $76,562 | 202.9% | -68.3% | 2.97 | - | 313 | 1256 | 6720 | 512 | $49,780 | 170% | 110% | 295% | 243% |
| T-CORE shorts x0.5 | $333,487 | 341.1% | -59.4% | 5.74 | - | 269 | 2534 | 0 | 0 | $211,768 | 523% | 281% | 512% | 130% |
| Longs x0.5 (check) | $169,197 | 270.9% | -52.1% | 5.20 | -45.1 pts | 121 | 2563 | 0 | 0 | $114,860 | 315% | 135% | 339% | 295% |
| All trades x0.75 (control) | $221,576 | 297.3% | -47.6% | 6.25 | - | 225 | 2550 | 0 | 0 | $149,871 | 398% | 186% | 404% | 209% |
| All trades x0.5 (control) | $100,463 | 224.6% | -34.0% | 6.61 | - | 225 | 2557 | 0 | 0 | $68,099 | 259% | 118% | 273% | 244% |

## Pass rule

Shorts x0.75: FAILS (A1 ratio NO, control NO; A2 ratio NO, control NO; B1 ratio NO, control out of range; B2 ratio NO, control out of range)
Shorts x0.5: FAILS (A1 ratio NO, control NO; A2 ratio NO, control NO; B1 ratio NO, control out of range; B2 ratio NO, control out of range)
Shorts x0.25: FAILS (A1 ratio NO, control NO; A2 ratio NO, control NO; B1 ratio NO, control out of range; B2 ratio NO, control out of range)
No shorts: FAILS (A1 ratio NO, control out of range; A2 ratio NO, control out of range; B1 ratio NO, control out of range; B2 ratio NO, control out of range)
T-CORE shorts x0.5: FAILS (A1 ratio yes, control yes; A2 ratio yes, control yes; B1 ratio yes, control yes; B2 ratio NO, control out of range)
