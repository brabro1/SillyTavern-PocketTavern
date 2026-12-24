#!/bin/bash
# Runs one test on a SillyTavern of its own, so no test meets what another left behind.
#   bash ci.sh ready            makes $DATA ready (ready.mjs), once
#   bash ci.sh e2e/chats        runs that test on a copy of $DATA
# ST is SillyTavern's folder, DATA the data to start from (SillyTavern's own `data` unless given).
set -u
ST=$(realpath "${ST:?the folder of SillyTavern}")
DATA=$(realpath -m "${DATA:-$ST/data}")
PORT=${PORT:-8000}
cd "$(dirname "$(realpath "$0")")" || exit 1
root=$DATA
if [ "$1" != ready ]; then
    root=$(mktemp -d)
    cp -a "$DATA/." "$root/"
fi
(cd "$ST" && exec node server.js --dataRoot "$root" --port "$PORT" --browserLaunchEnabled false) > "${LOG:-$ST/../st.log}" 2>&1 &
server=$!
trap 'kill $server; wait $server 2> /dev/null; [ "$root" = "$DATA" ] || rm -rf "$root"' EXIT
for _ in $(seq 240); do
    curl -sf -o /dev/null "http://127.0.0.1:$PORT/" && up=1 && break
    sleep 0.5
done
[ -n "${up:-}" ] || { echo 'SillyTavern did not start'; exit 1; }
ST_URL="http://127.0.0.1:$PORT" node "$1.mjs"
