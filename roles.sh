#!/bin/bash
# Patient and clinician modes, approval before anything is shared, ready-made plans.
set -euo pipefail
APP=$(systemctl show -p WorkingDirectory --value fixit)
HERE="$(cd "$(dirname "$0")" && pwd)"
R="$APP/public/recovery"
E=/proc/$(systemctl show -p MainPID --value fixit)/environ
get() { tr '\0' '\n' < "$E" | grep -m1 "^$1=" | cut -d= -f2- || true; }
DB=$(get FIXIT_SYNC_DB); [ -n "$DB" ] || DB=$(dirname "$(get FIXIT_DB_PATH)")/fixit-sync.sqlite
case "$DB" in /*) ;; *) DB="$APP/$DB";; esac
B=/root/roles-before-$(date +%Y%m%d-%H%M%S); mkdir -m 700 "$B"
cp -a "$APP/inmotion/fixit-sync.mjs" "$R/helper.js" "$R/helper.html" "$B/"
for f in "$DB" "$DB-wal" "$DB-shm"; do [ -f "$f" ] && cp -a "$f" "$B/"; done
undo() {
  echo "FAILED - putting it back"
  cp -a "$B/fixit-sync.mjs" "$APP/inmotion/fixit-sync.mjs"
  systemctl restart fixit || true; sleep 3; systemctl is-active fixit
}
trap undo ERR
cp "$HERE/call/fixit-sync.mjs" "$APP/inmotion/fixit-sync.mjs"
chown --reference="$B/fixit-sync.mjs" "$APP/inmotion/fixit-sync.mjs"; chmod --reference="$B/fixit-sync.mjs" "$APP/inmotion/fixit-sync.mjs"
systemctl restart fixit
sleep 4
systemctl is-active fixit
curl -fsS http://127.0.0.1:3180/api/fx/me | grep -q '"fx"'
trap - ERR
for f in helper.js helper.html; do cp "$HERE/webapp/$f" "$R/$f"; chown --reference="$R/app.css" "$R/$f"; chmod 644 "$R/$f"; done
bash "$HERE/webapp.sh"
