#!/usr/bin/env bash
# vps-guard: read-only health check for the VPS. Alert only; never touches a bot, config or key.
# Run from cron or a systemd timer, e.g. every 15 min, as its own low-privilege user.
# Output: one line per problem on stdout (empty = healthy). Exit 0 healthy, 1 problems found.
# Optional Telegram: set GUARD_TG_TOKEN and GUARD_TG_CHAT in the environment (never in the repo).
# Optional dead-man ping: set GUARD_HEARTBEAT_URL (healthchecks.io); pinged only when healthy.

set -u
SERVICES="${GUARD_SERVICES:-lucidio icore tcore bbtrail lucidio-1h lucidio-recorder}"
DISK_MAX="${GUARD_DISK_MAX:-80}"      # percent used on /
MEM_MIN_MB="${GUARD_MEM_MIN_MB:-150}" # available memory floor
STATE="${GUARD_STATE:-/var/tmp/vps-guard.last}"

problems=()

# 1. Services must be active
for s in $SERVICES; do
  systemctl cat "$s" >/dev/null 2>&1 || continue   # skip services not installed here
  [ "$(systemctl is-active "$s" 2>/dev/null)" = "active" ] || problems+=("service $s is not active")
done

# 2. Disk
used=$(df --output=pcent / | tail -1 | tr -dc '0-9')
[ "${used:-0}" -ge "$DISK_MAX" ] && problems+=("disk / is ${used}% full (limit ${DISK_MAX}%)")

# 3. Memory
avail=$(awk '/MemAvailable/ {print int($2/1024)}' "${GUARD_MEMINFO:-/proc/meminfo}")
[ "${avail:-0}" -lt "$MEM_MIN_MB" ] && problems+=("only ${avail} MB memory available (floor ${MEM_MIN_MB} MB)")

# 4. Unexpected restart of a live service since the last run (detects crashes between checks)
now=$(for s in $SERVICES; do systemctl cat "$s" >/dev/null 2>&1 && echo "$s $(systemctl show "$s" -p ActiveEnterTimestamp --value)"; done)
if [ -f "$STATE" ] && [ "$now" != "$(cat "$STATE")" ]; then
  changed=$(diff <(cat "$STATE") <(echo "$now") | grep '^>' | sed 's/^> //' | cut -d' ' -f1 | tr '\n' ' ')
  [ -n "$changed" ] && problems+=("restarted since last check: $changed")
fi
echo "$now" > "$STATE" 2>/dev/null

# Report
if [ "${#problems[@]}" -gt 0 ]; then
  msg="🖥️⚠️ VPS GUARD $(hostname): $(printf '%s; ' "${problems[@]}")"
  printf '%s\n' "${problems[@]}"
  if [ -n "${GUARD_TG_TOKEN:-}" ] && [ -n "${GUARD_TG_CHAT:-}" ]; then
    curl -s -m 10 -o /dev/null "https://api.telegram.org/bot${GUARD_TG_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${GUARD_TG_CHAT}" --data-urlencode "text=${msg}"
  fi
  [ -n "${GUARD_HEARTBEAT_URL:-}" ] && curl -s -m 10 -o /dev/null "${GUARD_HEARTBEAT_URL}/fail"
  exit 1
fi
[ -n "${GUARD_HEARTBEAT_URL:-}" ] && curl -s -m 10 -o /dev/null "${GUARD_HEARTBEAT_URL}"
exit 0
