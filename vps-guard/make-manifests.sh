#!/usr/bin/env bash
# Usage: make-manifests.sh <folder containing BB-Core, I-Core, T-Core>
set -u
[ $# -ge 1 ] || { echo "usage: $0 <folder with BB-Core, I-Core, T-Core>"; exit 1; }
ROOT="${1%/}"; HERE="$(cd "$(dirname "$0")" && pwd)"
for d in BB-Core I-Core T-Core; do
  [ -d "$ROOT/$d" ] || { echo "ERROR: folder not found: $ROOT/$d"; exit 1; }
done
mkdir -p "$HERE/manifests"
for pair in BB-Core:lucidio I-Core:icore T-Core:tcore; do
  d="${pair%%:*}"; m="${pair##*:}"
  echo "== $d -> manifests/$m.json"
  node "$HERE/drift-check.js" make "$ROOT/$d" "$HERE/manifests/$m.json" || { echo "ERROR: failed for $d"; exit 1; }
done
echo "git commit of $ROOT: $(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo 'n/a (not a git repo)')"
# PC-only tools that deploy/package.sh never ships: left in a list they would show as "missing" on the VPS.
node -e 'const fs=require("fs");for(const m of ["lucidio","icore"]){const f=process.argv[1]+"/manifests/"+m+".json",j=JSON.parse(fs.readFileSync(f));for(const n of ["backtest.js","fetch-data.js","flat-time-report.js","live-review.js","trades-per-month.js","export-trades.js"])delete j.files[n];fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")}' "$HERE"
# T-CORE runs a patched build: take its list from the built bundle when there is one.
if [ -f "$ROOT/T-Core/dist/tcore-live.tar.gz" ]; then T="$(mktemp -d)"; tar -xzf "$ROOT/T-Core/dist/tcore-live.tar.gz" -C "$T" && node "$HERE/drift-check.js" make "$T" "$HERE/manifests/tcore.json"; rm -rf "$T"; fi
