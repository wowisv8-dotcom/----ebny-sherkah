#!/bin/bash
# Phase 1 end-to-end test against a locally started server (same code as deploy).
set -u
cd /home/sandbox/ebny
set -a; . ./.env.local; set +a
export JWT_SECRET="$(head -c 48 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-40)"
export NODE_ENV=development
export PORT=3300
BASE=http://127.0.0.1:$PORT
TS=$(date +%s)
U="p1test${TS}"
EM="p1test${TS}@example.com"
J=/tmp/p1-cookies.txt; rm -f $J

node server.js > /tmp/p1-app.log 2>&1 &
APP=$!
for i in $(seq 1 60); do grep -q "EBNY SHERKAH up" /tmp/p1-app.log && break; sleep 0.5; done
echo "=== boot ==="; grep -v "SECURITY WARNING\|next major version\|To prepare\|If you want\|uselibpq\|postgresql.org/docs\|trace-warnings\|^$" /tmp/p1-app.log

echo "=== 1. static frontend ==="
curl -s -o /dev/null -w "GET / -> %{http_code}\n" $BASE/

echo "=== 2. register (easy) ==="
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\",\"difficulty\":\"easy\"}"
echo

echo "=== 3. state right after register ==="
curl -s -b $J -c $J $BASE/api/state | jq -c '{cash:.state.user.cash,diff:.state.user.difficulty,dist:.state.dist,lastVisit:.state.lastVisit,sectors:.state.sectors.food.setup,rates:.state.rates}'

echo "=== 4. create company (food, easy => setup 28000) ==="
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: co-$TS" \
  -d '{"name":"مطعم التجربة","sector":"food"}' | jq -c '{msg,cash:.state.user.cash,xp:.state.user.xp,trust:.state.user.trust}'

echo "=== 5. same Idempotency-Key again (must be rejected) ==="
curl -s -o /dev/null -w "replay -> %{http_code} " -b $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: co-$TS" -d '{"name":"مطعم التجربة","sector":"food"}'
curl -s -b $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: co-$TS" -d '{"name":"مطعم التجربة","sector":"food"}' | jq -c '{error}'

echo "=== 6. give the test company 30% investor equity (db, test user only) ==="
node dev/dbtest.mjs setequity "$EM" 30

echo "=== 7. two immediate state reads (no double accrual) ==="
curl -s -b $J -c $J $BASE/api/state | jq -c '{net:.state.user.cash,lastVisit:(.state.lastVisit|if .==null then null else .net end)}'
curl -s -b $J -c $J $BASE/api/state | jq -c '{net:.state.user.cash,lastVisit:(.state.lastVisit|if .==null then null else .net end)}'

echo "=== 8. waiting 80s of real time ==="
sleep 80
curl -s -b $J -c $J $BASE/api/state > /tmp/p1-state.json
jq -c '{cash:.state.user.cash,lastVisit:.state.lastVisit}' /tmp/p1-state.json

echo "=== 9. ack the summary, then state must not repeat it ==="
VID=$(jq -r '.state.lastVisit.id' /tmp/p1-state.json)
curl -s -b $J -c $J -X POST $BASE/api/visit/ack -H 'Content-Type: application/json' -d "{\"id\":$VID}" | jq -c '{lastVisit:(.state.lastVisit|if .==null then null else .id end)}'

echo "=== 10. difficulty: hard then immediately again ==="
curl -s -b $J -c $J -X POST $BASE/api/difficulty -H 'Content-Type: application/json' -d '{"level":"hard"}' | jq -c '{msg,diff:.state.user.difficulty}'
curl -s -b $J -X POST $BASE/api/difficulty -H 'Content-Type: application/json' -d '{"level":"easy"}' | jq -c '{error}'

echo "=== 11. distribution: bad sum then good ==="
curl -s -b $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":60,"bonus":10,"reserve":10,"dev":10}' | jq -c '{error}'
curl -s -b $J -c $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":50,"bonus":20,"reserve":15,"dev":15}' | jq -c '{msg,dist:.state.dist}'

echo "=== 12. db audit: accruals, ledger, companies ==="
node dev/dbtest.mjs audit "$EM"

kill $APP 2>/dev/null
wait $APP 2>/dev/null
echo "=== done ==="
