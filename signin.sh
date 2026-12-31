#!/bin/bash
# Sign-up with a code by email, and Apple (when set up). Google stays.
set -euo pipefail
APP=$(systemctl show -p WorkingDirectory --value fixit)
HERE="$(cd "$(dirname "$0")" && pwd)"
R="$APP/public/recovery"
NODE=$(readlink -f /proc/$(systemctl show -p MainPID --value fixit)/exe)
B=/root/signin-before-$(date +%Y%m%d-%H%M%S); mkdir -m 700 "$B"
cp -a "$APP/inmotion/server.mjs" "$APP/inmotion/gateway.mjs" "$R/helper.js" "$R/helper.html" "$B/"
undo() {
  echo "FAILED - putting it back"
  cp -a "$B/server.mjs" "$B/gateway.mjs" "$APP/inmotion/"; rm -f "$APP/inmotion/signin.mjs"
  systemctl restart fixit || true; sleep 3; systemctl is-active fixit
}
trap undo ERR
cp "$HERE/auth/signin.mjs" "$APP/inmotion/signin.mjs"
chown --reference="$APP/inmotion/server.mjs" "$APP/inmotion/signin.mjs"; chmod --reference="$APP/inmotion/server.mjs" "$APP/inmotion/signin.mjs"
# can the service hand mail over? (stops before anything is sent)
(cd "$APP/inmotion" && runuser -u vpprod -- "$NODE" --input-type=module -e 'import {mail} from "./signin.mjs"; await mail("check@gmail.com","check","check",{dry:true}); console.log("mail: ready")')
(cd "$APP" && "$NODE" "$HERE/auth/install-signin.mjs")
systemctl restart fixit
sleep 4
systemctl is-active fixit
curl -fsS http://127.0.0.1:3180/auth/signin | grep -q "Email me a code" && echo "sign-in page: ok"
curl -fsS http://127.0.0.1:3180/api/fx/me | grep -q '"fx"'
trap - ERR
for f in helper.js helper.html; do cp "$HERE/webapp/$f" "$R/$f"; done
bash "$HERE/webapp.sh"
