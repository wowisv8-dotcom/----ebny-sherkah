#!/bin/bash
# Phase 1 (single balance) end-to-end against a locally started server.
set -u
cd /home/sandbox/ebny
set -a; . ./.env.local; set +a
export JWT_SECRET="$(head -c 48 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-40)"
export NODE_ENV=development
export PORT=3302
BASE=http://127.0.0.1:$PORT
TS=$(date +%s)
U="p1bal${TS}"
EM="p1test-bal${TS}@example.com"
J=/tmp/p1-bal.txt; rm -f $J

node server.js > /tmp/p1-bal.log 2>&1 &
APP=$!
for i in $(seq 1 60); do grep -q "EBNY SHERKAH up" /tmp/p1-bal.log && break; sleep 0.5; done
echo "=== boot ==="; grep -v "SECURITY WARNING\|next major version\|To prepare\|If you want\|uselibpq\|postgresql.org/docs\|trace-warnings\|^$\|^- \|^See" /tmp/p1-bal.log

echo "=== register (no difficulty field any more) ==="
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\"}"; echo

echo "=== state: fixed balance ==="
curl -s -b $J -c $J $BASE/api/state | jq -c '{cash:.state.user.cash,rates:.state.rates,food:{setup:.state.sectors.food.setup,rent:.state.sectors.food.rent},user:.state.user|{level,levelName,xp,trust}}'

echo "=== old difficulty endpoint is gone ==="
curl -s -o /dev/null -w "POST /api/difficulty -> %{http_code}\n" -b $J -X POST $BASE/api/difficulty -H 'Content-Type: application/json' -d '{"level":"easy"}'

echo "=== company + 3 hires ==="
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: b-$TS" \
  -d '{"name":"مطعم الميزان","sector":"food"}' | jq -c '{msg,cash:.state.user.cash,id:.state.companies[0].id}'
CID=$(curl -s -b $J $BASE/api/state | jq -r '.state.companies[0].id')
for i in 1 2 3; do curl -s -b $J -c $J -X POST $BASE/api/company/$CID/hire -H 'Content-Type: application/json' -H "Idempotency-Key: h-$TS-$i" | jq -c '{msg,cash:.state.user.cash,emp:.state.companies[0].employees}'; done

echo "=== waiting 75s of real time ==="
sleep 75
curl -s -b $J -c $J $BASE/api/state > /tmp/p1-bal-state.json
jq -c '{cash:.state.user.cash,perHour:.state.companies[0].last_profit,lastVisit:.state.lastVisit}' /tmp/p1-bal-state.json

echo "=== distribution ==="
curl -s -b $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":50,"bonus":20,"reserve":15,"dev":15}' | jq -c '{error}'
curl -s -b $J -c $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":40,"bonus":20,"reserve":20,"dev":20}' | jq -c '{msg,dist:.state.dist}'

echo "=== db audit ==="
node dev/dbtest.mjs audit "$EM" 2>&1 | grep -E "^(user|accruals|companies|ledger):"
kill $APP 2>/dev/null; wait $APP 2>/dev/null
echo "=== done ==="
