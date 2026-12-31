#!/bin/bash
# Phone-style view on computers, and "add to home screen".
set -euo pipefail
APP=$(systemctl show -p WorkingDirectory --value fixit)
R="$APP/public/recovery"
HERE="$(cd "$(dirname "$0")" && pwd)/webapp"
test -f "$R/index.html"
B=/root/recovery-before-$(date +%Y%m%d-%H%M%S); mkdir "$B"; cp -a "$R/index.html" "$R/app.js" "$R/app.css" "$B/"
for f in app.js app.css desk.html manifest.json index.html; do
  cp "$HERE/$f" "$R/$f"
  chown --reference="$R/app.css" "$R/$f"
  chmod 644 "$R/$f"
done
for f in index.html app.js app.css desk.html manifest.json; do
  curl -fsS -o /dev/null -w "$f %{http_code}\n" http://127.0.0.1:3180/recovery/$f
done
echo DONE
