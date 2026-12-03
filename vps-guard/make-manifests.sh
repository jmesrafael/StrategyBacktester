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
