# vps-guard

Read-only watchers for the VPS. They alert; they never place, change or cancel anything, and never touch a bot's config or code.

| File | What it checks | Runs as |
|---|---|---|
| `vps-guard.sh` | services active, disk < 80%, memory > 150 MB, unexpected service restarts | user `guard` (no sudo, no key access) |
| `stop-check.js` | every open MEXC position has a live stop order that covers its size | each bot's own user (needs that bot's key file) |
| `drift-check.js` | deployed code (SHA-256) equals the repo; `bot-config.json` reported separately | `guard` or the bot user |
| `deploy/*.service`, `deploy/*.timer` | systemd units for the first two | |

**At home, start with `CLAUDE-HOME-TASK.md`** (the step-by-step for Claude Code).

Tests: `node --test test/*.test.js` (28 pass on the work PC, Node 22; on a UNC path pass the files, not the folder). They cover the pure logic, `stop-check.js` end to end against a stub `mexc.js` (the stub's write methods are never called), and `vps-guard.sh` with stubbed `systemctl`/`df`/`curl`. Nothing has run against the real MEXC account or on the VPS.
Stop-check timer: every 10 minutes. Drift-check timer: daily 03:20 UTC. Rebuild the manifests (`make-manifests.cmd`) after every bot update.

## Why stop-check runs as the bot user
The key file (`mexc-keys.json`) belongs to each bot. Reading it as another user would mean loosening its permissions: not done. The script uses the bot's own `mexc.js` and calls only `openPositions()` and `openTpSl()` (both GET).

## Install when home (owner's go-ahead first; touches no bot service)
0. Part 0 safety check from `../HOME-TODO-VPS-AND-PC.md`; write down the live bots' start times.
1. Copy this folder to `/opt/vps-guard/` (owner root). `sudo useradd -r -s /usr/sbin/nologin guard`.
2. Dry run by hand, read-only:
   `sudo -u lucidio env BOT_DIR=/opt/lucidio BOT_NAME=BB-CORE node /opt/vps-guard/stop-check.js` (same for `icore` / `/opt/icore`, `tcore` / `/opt/tcore`).
   Expect `N open, 0 problem(s)`. If it says a problem, check MEXC before trusting it.
3. `/etc/vps-guard.env` (mode 600, root): `GUARD_TG_TOKEN`, `GUARD_TG_CHAT`, `GUARD_HEARTBEAT_URL` (optional). Use a separate heartbeat URL per check.
4. `sudo cp deploy/* /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now vps-guard.timer stop-check@lucidio.timer stop-check@icore.timer stop-check@tcore.timer`
5. Verify: `systemctl list-timers | grep -E 'guard|stop-check'`, and the live bots' start times are unchanged.
6. Rollback: `sudo systemctl disable --now vps-guard.timer stop-check@lucidio.timer stop-check@icore.timer stop-check@tcore.timer && sudo rm -r /opt/vps-guard /etc/systemd/system/{vps-guard,stop-check@}.* /etc/vps-guard.env`

## Known limits
- `stop-check.js` assumes the bot folder is named like its service (`/opt/<name>`); BOT_NAME in the unit maps the label.
- Telegram alerts repeat every 6 h while a problem stays the same; a new problem alerts at once.
- It checks that a stop exists and covers the size. It does not judge the stop price.
- The bot also re-attaches a missing stop itself (`live.js`); this check is the outside witness for when that fails.
