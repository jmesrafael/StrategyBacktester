# VPS improvements: plan (written 2026-12-03)

Status: plan plus one script written. **Nothing is installed on the VPS.** Each VPS step needs the owner's go-ahead.
Fits the existing limits: 1 vCPU, about 1.6 GB RAM, 15 GB disk, shared with the live bots. Alert only; nothing here changes a trade.
Related: `INFRASTRUCTURE-PLAN.md` (home-PC research system), `intel/VPS-MONITORING-PLAN.md` (catalyst watcher, option B).

## Items, in suggested order

| # | Item | Touches bots? | State |
|---|---|---|---|
| 1 | Hourly stop-order check: every open MEXC position has a live stop that covers its size | no (read-only GET calls through each bot's own `mexc.js`, run as the bot's user) | **built, 10 tests pass**: `vps-guard/stop-check.js`. Not yet run against the real MEXC account |
| 5 | Set `RECORDER_SYNC_CMD`: nightly off-server copy of recorder data | no | not done |
| 3 | Outside dead-man's switch: `heartbeatUrl` (healthchecks.io) for three bots and recorder | no, config only | not done |
| 6 | Disk, memory and service guard | no | **script and systemd units written**: `vps-guard/` (install steps in its README) |
| 2 | Combined same-direction exposure alert across the three bots | no | not built (research side has the engine: `intel/engines/exposure`) |
| 4 | Daily drift check: deployed code hashes vs the repo; config reported separately | no | **built, 5 tests pass**: `vps-guard/drift-check.js`. Daily timer not written yet (the home task says how) |
| 7 | Weekly provider snapshot | no | owner's hosting panel |
| 8 | Fill-quality log (signal price vs fill price, book depth at entry) and MEXC API latency/error log | no | not built; feeds cost model E9 |

Backtests stay on the home PC (full run peaks at 853 MB).

## vps-guard (item 6)

Checks: services active, disk under 80%, available memory over 150 MB, and any live service that restarted since the last check. Optional Telegram alert and healthchecks.io ping through environment variables. Read-only.

Install when home (proposal, same pattern as the recorder install):
1. Copy `vps-guard.sh` to `/opt/vps-guard/`, owned by root, run as a new user `guard` with no sudo and no access to bot env files.
2. systemd timer every 15 min, `Nice=19`, `MemoryMax=30M`.
3. Put `GUARD_TG_TOKEN`, `GUARD_TG_CHAT`, `GUARD_HEARTBEAT_URL` in `/etc/vps-guard.env` (mode 600). Do not reuse a bot's env file.
4. Verify with the Part 0 check in `HOME-TODO-VPS-AND-PC.md`: live bots' start times unchanged.
5. Rollback: disable the timer, delete `/opt/vps-guard`.

Tested here only for syntax and by reading; run `bash -n` and a dry run on the VPS first.

## Security items (owner)

- Part 6 of `HOME-TODO-VPS-AND-PC.md`: remove the SSH key `claude-upgrade-2026-10-29` and `/etc/sudoers.d/90-claude-upgrade`.
- MEXC keys limited to the VPS IP, withdrawals off.
- `unattended-upgrades` for security patches only.
