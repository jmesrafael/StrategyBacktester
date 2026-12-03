# TASK FOR CLAUDE (home PC): install the VPS guards

> **Sections 1-4 DONE Dec 3, 2026** (installed and verified). Telegram alerts connected, test sent (HTTP 200). After every bot update, rebuild `manifests/` (`make-manifests.sh`) and copy them to `/opt/vps-guard/manifests/`. **Section 5: B1, B34 and B12 are live (Dec 3); open items are in the ledger BUG-TRACKER.**

Read this whole file first. Written 2026-12-03 on the work PC. The owner is not a native English speaker: use short, plain sentences. Everything below is already BUILT and TESTED on the work PC. Your job at home is to install it on the VPS, one step at a time, and prove it changed nothing else.

## 0. What this is
Read-only watchers for the VPS. They alert. They never place, change or cancel a trade, and never edit a bot, its config or its keys.

| Tool | Checks | Runs as | Tests |
|---|---|---|---|
| `stop-check.js` | each open MEXC position has a live stop that covers its size | each bot's own user | 16 pass (10 logic + 6 end to end with a stub) |
| `vps-guard.sh` | services active, disk < 80%, memory > 150 MB, unexpected restarts | user `guard` | 7 pass (stubbed commands) |
| `drift-check.js` | deployed code (SHA-256) equals the repo; config reported separately | user `guard` | 5 pass |

Plan and reasons: `../VPS-IMPROVEMENTS-PLAN.md`. Details and rollback: `README.md` (same folder). Run all tests: `node --test test/*.test.js` (28 pass; on a UNC path list the files).

## 1. Rules (the owner's, do not break them)
1. Never edit, restart or reinstall a live bot: `lucidio`, `icore`, `tcore`, or the paper bots `bbtrail`, `lucidio-1h`, `lucidio-recorder`. These tools only add new units beside them.
2. **[ASK] before every ssh, copy to the VPS, install, `systemctl enable`, commit or push.** Ask in this session. A "yes" from an earlier day does not count.
3. Never ask for a key or token in chat and never print one. Telegram token and chat id go only in `/etc/vps-guard.env` on the VPS (mode 600), typed by the owner.
4. No Artifact pages. Save results as local `.md` files and show tables in chat.
5. Say plainly what failed. If a dry run reports a problem, check MEXC first; do not trust or hide it.
6. Do not run a restart-type step within 10 minutes of a 4h candle close (00/04/08/12/16/20 UTC). These tools do not restart anything, but the Part 0 check does look at start times.

## 2. State at hand-over
| Item | State |
|---|---|
| Code and tests | done, 28 tests pass on the work PC (Node 22) |
| `vps-guard.sh` | tested with stubbed commands only; first real run is on the VPS |
| `stop-check.js` | tested end to end with a stub `mexc.js`; never run against the real MEXC account (field names were taken from `live.js`) |
| systemd units | written in `deploy/` (guard, stop-check every 10 min, drift daily), never installed |
| Assumed on the VPS | bot users and folders named `lucidio`, `icore`, `tcore` under `/opt/`; Node on PATH at `/usr/bin/node`. **Unverified: check in step 2.** |
| Not built | item 2 combined exposure alert, item 8 fill-quality log (see plan) |

## 3. Steps (in order; tell the owner what you do in one or two lines per step)

### Step 1. Check the PC and the files
- `node -v` is 20 or newer. In `vps-guard/` run `node --test test/*.test.js`: expect 28 pass. If not, stop and report.
- Build the three drift manifests from the repo, at the same commit the VPS runs (`git pull` first only if the owner says yes): `make-manifests.cmd <folder that holds BB-Core, I-Core, T-Core>` (Git Bash: `make-manifests.sh`). It writes `manifests/lucidio.json`, `icore.json`, `tcore.json` (names match the services) and prints the git commit. Expected file counts at hand-over: 39, 24, 25.
  `manifests/*.json` is git-ignored. Rebuild after every bot update, or the drift check will call the new code drift.

### Step 2. [ASK] Look at the VPS (read-only)
Part 0 of `../HOME-TODO-VPS-AND-PC.md`: services active, `free -m`, `df -h /`, start time of every bot (write them down). Also check: `id lucidio icore tcore` (users exist?), `ls /opt`, `which node`, `systemctl list-timers`, whether `/etc/vps-guard.env` or a `guard` user already exists. If a name differs from section 2, edit `deploy/*.service` and `README.md` to match before going on.

### Step 3. [ASK] Dry runs by hand (nothing installed yet)
Copy this folder and `manifests/` to `/opt/vps-guard/` (owner root, not writable by the bots). Run as each bot's user:
`sudo -u lucidio env BOT_DIR=/opt/lucidio BOT_NAME=BB-CORE node /opt/vps-guard/stop-check.js` (same for `icore`, `tcore`).
Expect `N open, 0 problem(s)`. Then `bash /opt/vps-guard/vps-guard.sh` (empty output = healthy) and
`node /opt/vps-guard/drift-check.js check /opt/lucidio /opt/vps-guard/manifests/lucidio.json BB-CORE` (same for `icore`, `tcore`).
- A `changed` or `missing` file: report it to the owner; do not "fix" it. `extra` files are information only. `config differs` is expected if risk steps were changed on purpose.
- `could not check ... no API keys readable`: the unit user cannot read the bot's key file. Do not loosen permissions; ask the owner.

### Step 4. [ASK] Install the timers
1. Create user: `sudo useradd -r -s /usr/sbin/nologin guard`. Make `/opt/vps-guard` readable by it.
2. Owner types `/etc/vps-guard.env` (mode 600, root): `GUARD_TG_TOKEN`, `GUARD_TG_CHAT`, optional `GUARD_HEARTBEAT_URL`. Never see or print its values.
3. `sudo cp deploy/* /etc/systemd/system/ && sudo systemctl daemon-reload`
4. `sudo systemctl enable --now vps-guard.timer stop-check@lucidio.timer stop-check@icore.timer stop-check@tcore.timer` (stop-check runs every 10 minutes).
5. Drift timers (daily 03:20 UTC), only after the Step 3 drift dry run was clean or explained: `sudo systemctl enable --now drift-check@lucidio.timer drift-check@icore.timer drift-check@tcore.timer`. The `guard` user needs read access to `/opt/<bot>` code files.

### Step 5. Prove nothing else changed, then record it
- `systemctl list-timers | grep -E "guard|stop-check"` shows the timers.
- Start times of all six bots equal the ones written in step 2: say "live bots' start times unchanged: YES/NO".
- Wait for the first timer run and read `journalctl -u stop-check@lucidio -n 20`.
- Test the alert path once, with the owner's yes: stop-check with a wrong `BOT_DIR` sends one "could not check" message. Ask the owner whether it arrived.
- Update `../VPS-IMPROVEMENTS-PLAN.md` status table (items 1, 4, 6) and add a line to `../HOME-TODO-VPS-AND-PC.md`. Then run `graphify update .` in `SB/`.

### Step 6. Offer the next items (do not start without a yes)
Plan order: 5 `RECORDER_SYNC_CMD` (off-server recorder copy), 3 outside heartbeat (healthchecks.io), 2 combined exposure alert (engine exists in `../intel/engines/exposure`), 7 provider snapshot, security items at the end of the plan (Part 6 old SSH key).

## 4. Rollback (removes only these tools)
`sudo systemctl disable --now vps-guard.timer stop-check@lucidio.timer stop-check@icore.timer stop-check@tcore.timer drift-check@lucidio.timer drift-check@icore.timer drift-check@tcore.timer && sudo rm -r /opt/vps-guard /etc/systemd/system/{vps-guard,stop-check@,drift-check@}.* /etc/vps-guard.env && sudo systemctl daemon-reload`

## 5. Also waiting at home: ledger fixes (a different job, not the VPS guards)
Added 2026-12-03. A ledger audit found real bugs. Some fixes are written but **not applied** to the live database or the website. Do this job separately from sections 1 to 4. Do not mix them.
- Read first: `../../LDGR/supabase/monthly/docs/HOME-CHECKLIST.md`, **section E** (steps E1 to E4, in order). It says what to run and how to check it.
- Full list of bugs, what is fixed and what is open: `../../LDGR/docs/BUG-TRACKER.md`.
- The database fix to apply first (B1, payouts could be overpaid): `../../LDGR/supabase/migrations/20261231000000_payout_price_unsent.sql`. Undo file: `../../LDGR/supabase/rollback/20261231000000_rollback_payout_price_unsent.sql`.
- Same rules as above: **[ASK] before any change to the live database**, rehearse on a Supabase branch first, no key or token in chat, no push without a yes.
- When the owner says "B1 applied" or "website published", tick it in `BUG-TRACKER.md` and in section E of `HOME-CHECKLIST.md`.

### 5b. Work log for the ledger job (updated 2026-12-03; update this list as things finish)
**Done in the files (not applied to live):** B1 payout price fix AND B34 payout-time cap check (one migration + rollback), B8 restore script, B9 backup script, B12 blank-fee box. Tests added: `LDGR/tests/bugfix-batch1.test.mjs`, `LDGR/tests/payout-unsent.test.mjs`.
**All review agents finished (results in the tracker, B21 to B44). They covered:** (a) timing loopholes near settlement (deposit/withdraw/transfer around the boundary), (b) [DONE: no fee on open profit, money conserved; new items B27 to B33 in the tracker], (c) what investors see vs what is charged and whether rules hold when the screen is bypassed [done: rules hold when bypassed except B34 which is fixed; screens/text mismatches are B37 to B43]. When they finish their findings go into `LDGR/docs/BUG-TRACKER.md`. Read it: anything not marked `fixed` is still to do.
**Not started yet, planned next (in this order):** B2 late trade lost after a transfer; B22 add the Approve button for held settlements; B13 and the 1000-row caps in `lib/store.js`; B10 backup precision; B5 approval re-prices at current reading; B23 detect a missing settlement job; B24 name skipped young accounts; B37 to B43 fix terms/dates/statements/wording; B28 and B29 fix the two investor screens (value after fees, can-be-withdrawn); B32 and B33 young-account labels.
**Waiting for the owner (cannot be decided by Claude):** B21 `select count(*) from settlements;` result (most important, Jan 1 depends on it), then B3, B4, B6, B7, B11, B27 (setting auto_pool_pause_on_payout), B35, B36.
**At home, in this order:** 1) HOME-CHECKLIST section E4b checks on the live database, 2) apply B1 (E1), 3) publish the website (E2), 4) decisions (E4). Any extra migration from the audit is added to HOME-CHECKLIST section E as E5, E6 ... with its rollback file.
**First thing at home (ledger job):** run the full `npm test` in `LDGR/` (it has not been run since the B34 change; expect only the old stale test `tests/macro-events.test.mjs` "wiring: two views on the page" to fail). `LDGR/node_modules` is missing on the share: copy the project to a local folder and run `npm ci` there (the work PC did it in a scratch copy). Nothing was committed (git "dubious ownership" on the share): fix with `git config --global --add safe.directory '%(prefix)///172.16.0.4/WebDeveloper/Rafael/ZETTELKASTEN'` only if the owner says yes. Scratch scenario files from the review agents are in the work PC temp folder `scratchpad/ldgr/tests/scn-*.mjs` and are NOT in the repo (they may be lost; the findings are in the tracker).
