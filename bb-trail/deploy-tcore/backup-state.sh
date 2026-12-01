#!/usr/bin/env bash
# Daily backup of the T-CORE state (positions, trades, run history), the append-only trade journal and compare reports from /var/lib/tcore.
# Keys are NOT included on purpose: mexc-keys.json and any .env / secret / token / key file are excluded (secrets stay in one file). /etc/tcore.env is outside /var/lib/tcore.
# Restore:  sudo systemctl stop tcore && sudo tar -xzf /var/backups/tcore/state-<stamp>.tar.gz -C /var/lib/tcore && sudo chown -R tcore:tcore /var/lib/tcore && sudo systemctl start tcore
set -euo pipefail
umask 077
DATA="${TCORE_DATA:-/var/lib/tcore}"; DEST="${TCORE_BACKUP_DIR:-/var/backups/tcore}"; KEEP="${KEEP:-14}"
mkdir -p "$DEST"
[ -d "$DATA" ] || { echo "no $DATA yet: nothing to back up"; exit 0; }
OUT="$DEST/state-$(date -u +%Y%m%d-%H%M%S).tar.gz"
rc=0
tar --force-local -czf "$OUT" -C "$DATA" \
  --exclude='mexc-keys*' --exclude='*.key' --exclude='*.pem' --exclude='.env' --exclude='*.env' --exclude='*secret*' --exclude='*token*' \
  . || rc=$?
# tar exit 1 = a file changed while it was read (the bot is live): the copy is still usable; anything above is a real failure
[ "$rc" -le 1 ] || { echo "tar failed ($rc)" >&2; rm -f "$OUT"; exit "$rc"; }
# keep the newest $KEEP
ls -1t "$DEST"/state-*.tar.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "backup written: $OUT ($(du -h "$OUT" | cut -f1)), $(ls -1 "$DEST"/state-*.tar.gz | wc -l) kept"
