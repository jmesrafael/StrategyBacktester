# Skills index (StrategyBacktester + ledger)

**Main copy: `SB/.claude/skills/`** (committed in the StrategyBacktester repo, so it is kept and versioned).
`kb/.claude/skills/` is a copy for sessions opened at the `kb` level; refresh it with `SB/.claude/sync-skills-to-kb.cmd`. Edit skills in SB, not in kb.

Claude Code only finds skills in a `.claude/skills/` folder, **one level deep** (`<name>/SKILL.md`), so they cannot be put in sub-folders. They are organised two ways:
- **By name prefix = source**: no prefix = ours (written for LDGR/SB); `ml4t-`, `da-`, `bg-` = copied from outside repos.
- **By task = this index.** Start from the "entry" skill of a task; it links to the others.

## By task

### 1. Ledger and accounting (books vs MEXC, fees, statements)
| Skill | Role |
|---|---|
| **`ledger-reconciliation`** | Entry. Pool model, invariants, gap triage, close note |
| `da-metric-reconciliation` | Same number differs in two places (dashboard vs DB, report vs export) |
| `da-data-quality-audit` | Duplicates/nulls/freshness/ranges on an export (pandas scripts, read-only) |
| `da-root-cause-investigation` | Unexplained NAV move or gap: decompose and drill down |

### 2. Backtesting and strategy research
| Skill | Role |
|---|---|
| **`backtest-review`** | Entry. Registry first, bot-tester, frozen rules, costs, metrics, concentration, bias table, live vs backtest |
| `ml4t-backtest-overfitting` | Multiple testing, pre-registration |
| `ml4t-deflated-sharpe` | Correct the best-of-N Sharpe (only valid when the pick was by Sharpe) |
| `ml4t-walk-forward-cv` | Rolling/expanding out-of-sample splits |
| `ml4t-sensitivity-analysis` | Parameter neighbours, overfit cliffs |
| `ml4t-lookahead-bias` | Future data leaking into signals |
| `ml4t-cost-model` | Fees, slippage, impact |
| `ml4t-regime-awareness` | Regimes scale risk, not timing |
| `da-analysis-assumptions-log` | Written log of the frozen choices |

### 3. Projections and risk
| Skill | Role |
|---|---|
| **`trading-projections`** | Entry. Block bootstrap, haircut, odds of loss/falls, net-of-fee investor view |
| `ml4t-risk-metrics` | Drawdown, VaR/CVaR, tail measures |
| `ml4t-position-sizing` | Vol targeting, risk budgets |
| `ml4t-stress-test` | Crisis replays |
| `ml4t-kill-switch` | Halts and loss limits |
| `da-time-series-analysis` | Decomposition, seasonality, anomaly flags (not its ARIMA for projections) |

### 4. Statistics and reporting (used by all of the above)
| Skill | Role |
|---|---|
| `bg-statistical-analyst` | Test choice, effect sizes with intervals, power, multiplicity (stdlib Python scripts) |
| `da-analysis-qa-checklist` | Check before a report goes to the owner or investors |

## Sources and licenses (`_licenses/`)
| Prefix | Source | License | How copied |
|---|---|---|---|
| (none) | Written here, adapted from get-zeked/finance-super-skill and openaccountant/skills | MIT | Rewritten |
| `ml4t-` | github.com/ml4t/skills | Apache-2.0 (+ NOTICE) | As-is; `paths:` line removed |
| `da-` | github.com/nimrodfisher/data-analytics-skills | MIT | Whole folder (scripts, references, assets); `name:` prefixed |
| `bg-` | github.com/borghei/Claude-Skills | MIT + Commons Clause (no selling) | Whole folder; `name:` prefixed |

Keep `_licenses/` with the skills whenever they are copied or committed (Apache and Commons Clause require the notices). All bundled scripts were read for network calls, subprocess/exec/eval and deletes before copying; none found. Scripts write only to an output path you pass.

## Privacy
- These are plain files. Nothing is uploaded to or saved in the Claude account. Do not use `/plugin install`, marketplaces or claude.ai skill upload for them, and do not run any upstream `install.sh` (it writes to `~/.claude/skills`, user-wide).
- Committing them to StrategyBacktester puts them on GitHub with the rest of the repo. That is your repo, not the Claude account.
- Session transcripts are kept locally by Claude Code under `C:\Users\Admin\.claude\projects\` (not in these folders, not on the web). Delete those project folders or set `cleanupPeriodDays` to clear them.

## Adding or updating a skill
1. Read the whole skill, including any scripts, before copying (look for URLs, installs, "send/upload", exec).
2. Copy the folder to `SB/.claude/skills/<prefix>-<name>/` and make the frontmatter `name:` match the folder.
3. Put its license in `_licenses/`, add a row to the task table above, and link it from the entry skill if it belongs to one.
4. Run `SB/.claude/sync-skills-to-kb.cmd`. New skills appear in the next session.

## Deliberately not added
- **LLMQuant/skills**: every skill needs the external "LLMQuant Data" service (equities, options, 10-K). Sends queries off-machine; nothing reads our data.
- **borghei (403 of 404)**: corporate finance (DCF, budget variance, SaaS metrics), marketing, HR, legal, compliance, project management, engineering. `skill-security-auditor` was skipped because it ships a sample malicious skill as test data.
- **nimrodfisher (25 of 31)**: SaaS/product analytics (A/B, funnel, cohort, segmentation), SQL/dbt/semantic layer docs, stakeholder/storytelling templates.
- **ml4t (50 of 61)**: ML/feature/data-pipeline skills; the bots are rule-based. Revisit CPCV, purging-embargo, meta-labels, drift-detection if ML filters are tried.
- **finance-super-skill / openaccountant**: GAAP, journal entries, SOX, dbt, tax, invoices, payment importers.
- **Pasted `backtesting-frameworks`**: its bias table is in `backtest-review`.
