#!/bin/bash
# Signs FixIt's emails. The private key stays on this server; only the public half is shown.
set -euo pipefail
APP=$(systemctl show -p WorkingDirectory --value fixit)
HERE="$(cd "$(dirname "$0")" && pwd)"
[ -s "$APP/dkim.pem" ] || (umask 077; openssl genrsa -out "$APP/dkim.pem" 2048 2>/dev/null)
chown vpprod "$APP/dkim.pem"; chmod 400 "$APP/dkim.pem"
B=$(mktemp); cp -a "$APP/inmotion/signin.mjs" "$B"
cp "$HERE/auth/signin.mjs" "$APP/inmotion/signin.mjs"
systemctl restart fixit; sleep 4
if ! { systemctl is-active fixit && curl -fsS http://127.0.0.1:3180/auth/signin | grep -q "Email me a code"; }; then cp "$B" "$APP/inmotion/signin.mjs"; systemctl restart fixit; echo "FAILED, put back"; exit 1; fi
P=$(openssl rsa -in "$APP/dkim.pem" -pubout 2>/dev/null | grep -v '^-' | tr -d '\n')
printf 'Type: TXT\nName: fixit._domainkey\nValue: v=DKIM1; k=rsa; p=%s\n' "$P" > "$APP/public/recovery/email-record.txt"
chmod 644 "$APP/public/recovery/email-record.txt"
echo DONE
