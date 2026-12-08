#!/bin/sh
set -eu
node test/seed-browser-emulator.mjs
npm run preview -- --host 127.0.0.1 --port 4488 > /tmp/flownest-auth-preview.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT INT TERM
for i in $(seq 1 20); do curl --noproxy '*' -fsS http://localhost:4488/login >/dev/null 2>&1 && break; sleep 1; done
python test/firebase-browser-check.py
