#!/bin/bash
# Adds the new FixIt (folder /recovery) and account sync to the live FixIt.
set -euo pipefail
APP=$(systemctl show -p WorkingDirectory --value fixit)
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"
sha256sum -c --quiet SHA256SUMS
test -f "$APP/inmotion/server.mjs"
test ! -e "$APP/public/recovery" || { echo "STOP: public/recovery already exists"; exit 1; }
FREE=$(df -Pk /home | awk 'NR==2{print $4}')
[ "$FREE" -gt 1500000 ] || { echo "STOP: low disk space ($FREE KB)"; exit 1; }
B=/root/fixit-backup-$(date +%Y%m%d-%H%M%S)
cp -a "$APP" "$B"
echo "Backup: $B"
T=$(mktemp -d)
for z in FixIt-server-part-*.zip; do unzip -oq "$z" -d "$T"; done
unzip -oq FixIt-sync-server.zip -d "$T"
undo() {
  echo "FAILED - putting the old FixIt back"
  cp -a "$B/inmotion/server.mjs" "$APP/inmotion/server.mjs"
  rm -rf "$APP/public/recovery" "$APP/inmotion/fixit-sync.mjs" "$APP/install-sync.mjs" "$APP/inmotion/server.mjs.before-sync"
  systemctl restart fixit || true
  sleep 3
  systemctl is-active fixit
}
trap undo ERR
cp -r "$T/recovery" "$APP/public/recovery"
cp "$T/inmotion/fixit-sync.mjs" "$APP/inmotion/"
cp "$T/install-sync.mjs" "$APP/"
chown -R --reference="$APP/public" "$APP/public/recovery"
chmod -R u=rwX,go=rX "$APP/public/recovery"
chown --reference="$APP/inmotion/server.mjs" "$APP/inmotion/fixit-sync.mjs" "$APP/install-sync.mjs"
chmod --reference="$APP/inmotion/server.mjs" "$APP/inmotion/fixit-sync.mjs"
(cd "$APP" && node install-sync.mjs)
systemctl restart fixit
sleep 4
systemctl is-active fixit
curl -fsS -o /dev/null -w "app %{http_code}\n" http://127.0.0.1:3180/recovery/index.html
curl -fsS -o /dev/null -w "old %{http_code}\n" http://127.0.0.1:3180/
curl -sS -w " sync %{http_code}\n" http://127.0.0.1:3180/api/fx/me
curl -sS http://127.0.0.1:3180/api/fx/me | grep -q '"fx"'
trap - ERR
rm -rf "$T"
echo INSTALLED
