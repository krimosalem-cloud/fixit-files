#!/bin/bash
# Video calls (through your own relay) and ready-made plans. The relay itself is not changed or restarted.
set -euo pipefail
APP=$(systemctl show -p WorkingDirectory --value fixit)
HERE="$(cd "$(dirname "$0")" && pwd)"
CONF=/etc/vitaponte-turn/turnserver.conf
ENVF=/etc/fixit/inmotion.env
test -f "$APP/inmotion/fixit-sync.mjs"; test -f "$ENVF"; test -f "$CONF"
systemctl cat fixit | grep -q "$ENVF" || { echo "STOP: fixit does not read $ENVF"; exit 1; }
val() { grep -m1 "^$1=" "$CONF" | cut -d= -f2-; }
IP=$(val listening-ip); PORT=$(val listening-port); TLS=$(val tls-listening-port); NAME=$(val realm); SECRET=$(val static-auth-secret)
[ -n "$IP" ] && [ -n "$PORT" ] && [ -n "$SECRET" ] || { echo "STOP: relay settings not found"; exit 1; }
URLS="stun:$IP:$PORT,turn:$IP:$PORT?transport=udp,turn:$IP:$PORT?transport=tcp"
if getent ahostsv4 "$NAME" | grep -q "^$IP "; then URLS="$URLS,turns:$NAME:$TLS?transport=tcp"; echo "secure relay: yes"; else echo "secure relay: no"; fi
B=/root/call-before-$(date +%Y%m%d-%H%M%S); mkdir -m 700 "$B"; cp -a "$ENVF" "$APP/inmotion/fixit-sync.mjs" "$B/"
undo() {
  echo "FAILED - putting it back"
  cp -a "$B/inmotion.env" "$ENVF"; cp -a "$B/fixit-sync.mjs" "$APP/inmotion/fixit-sync.mjs"; rm -f "$APP/inmotion/fixit-call.mjs"
  systemctl restart fixit || true; sleep 3; systemctl is-active fixit
}
trap undo ERR
for f in fixit-call.mjs fixit-sync.mjs; do
  cp "$HERE/call/$f" "$APP/inmotion/$f"
  chown --reference="$B/fixit-sync.mjs" "$APP/inmotion/$f"; chmod --reference="$B/fixit-sync.mjs" "$APP/inmotion/$f"
done
sed -i '/^FIXIT_TURN_/d' "$ENVF"
printf '\nFIXIT_TURN_URLS=%s\nFIXIT_TURN_SECRET=%s\n' "$URLS" "$SECRET" >> "$ENVF"
systemctl restart fixit
sleep 4
systemctl is-active fixit
curl -fsS http://127.0.0.1:3180/api/fx/me | grep -q '"fx"'
CODE=$(curl -s -o /dev/null -w '%{http_code}' -H "Origin: x" http://127.0.0.1:3180/api/fx/call/AAAAAAAAAAAAAAAAAAAAAAAA)
echo "call service answers $CODE"
[ "$CODE" = 404 ]
trap - ERR
# relay check with a password that lasts 10 minutes
NODE=$(readlink -f /proc/$(systemctl show -p MainPID --value fixit)/exe)
U="$(( $(date +%s) + 600 )):check"
W=$(S="$SECRET" U="$U" "$NODE" -e 'process.stdout.write(require("crypto").createHmac("sha1",process.env.S).update(process.env.U).digest("base64"))')
if command -v turnutils_uclient >/dev/null; then
  timeout 30 turnutils_uclient -y -n 5 -u "$U" -w "$W" -p "$PORT" "$IP" 2>&1 | grep -E "lost packets|rror" | tail -3 || true
fi
bash "$HERE/webapp.sh"
