#!/bin/bash
# Read-only: how mail can be sent, and whether a band was ever linked (counts only).
systemctl show fixit -p User -p NoNewPrivileges -p ProtectSystem -p RestrictAddressFamilies | tr '\n' ' '; echo
grep -E '^SMTP_(BLOCK|ALLOWUSER|ALLOWLOCAL) ' /etc/csf/csf.conf | tr '\n' ' '; echo
ls -l /usr/sbin/sendmail | cut -c1-70
for p in readings pending; do curl -s -o /dev/null -w "r2w $p %{http_code}; " http://127.0.0.1:3180/api/r2w/$p; done; echo
NODE=$(readlink -f /proc/$(systemctl show -p MainPID --value fixit)/exe)
"$NODE" --no-warnings -e '
const {DatabaseSync}=require("node:sqlite");const d=new DatabaseSync("/var/lib/fixit/r2w.sqlite",{readOnly:true});
const n=(t)=>d.prepare("SELECT count(*) n FROM "+t).get().n, u=d.prepare("SELECT max(updated) u FROM snapshots").get().u;
console.log("band phones",n("devices"),"snapshots",n("snapshots"),"last",u?new Date(u).toISOString().slice(0,10):"never")'
echo "SPF: $(dig +short TXT vitaponte.com | grep -i spf | cut -c1-90)"
echo "MX: $(dig +short MX vitaponte.com | head -2 | tr '\n' ' ')"
echo "DKIM: $(dig +short TXT default._domainkey.vitaponte.com | cut -c1-30)"
