#!/bin/bash
# Checks that the relay accepts a short-lived FixIt password. Prints no passwords.
CONF=/etc/vitaponte-turn/turnserver.conf
val() { grep -m1 "^$1=" "$CONF" | cut -d= -f2-; }
command -v turnutils_uclient || { echo "no test tool"; exit 0; }
NODE=$(readlink -f /proc/$(systemctl show -p MainPID --value fixit)/exe)
U="$(( $(date +%s) + 600 )):check"
W=$(S="$(val static-auth-secret)" U="$U" "$NODE" -e 'process.stdout.write(require("crypto").createHmac("sha1",process.env.S).update(process.env.U).digest("base64"))')
timeout 40 turnutils_uclient -y -n 5 -u "$U" -w "$W" -p "$(val listening-port)" "$(val listening-ip)" > /tmp/relaycheck.$$ 2>&1
echo "exit $?"; sed "s|$W|HIDDEN|g" /tmp/relaycheck.$$ | tail -12 | cut -c1-90; rm -f /tmp/relaycheck.$$
