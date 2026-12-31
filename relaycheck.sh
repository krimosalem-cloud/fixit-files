#!/bin/bash
NODE=$(readlink -f /proc/$(systemctl show -p MainPID --value fixit)/exe)
"$NODE" "$(cd "$(dirname "$0")" && pwd)/relaycheck.mjs"
