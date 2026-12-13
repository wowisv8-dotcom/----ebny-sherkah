#!/bin/bash
# Phase 1 safety tests: offline cap, no re-credit after a capped absence,
# clock rewind, and no buy-then-sell arbitrage.
set -u
cd /home/sandbox/ebny
set -a; . ./.env.local; set +a
export JWT_SECRET="$(head -c 48 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-40)"
export NODE_ENV=development
export PORT=3301
BASE=http://127.0.0.1:$PORT
TS=$(date +%s)
U="p1safe${TS}"
EM="p1test-safe${TS}@example.com"
J=/tmp/p1-safe.txt; rm -f $J

node server.js > /tmp/p1-safe.log 2>&1 &
APP=$!
for i in $(seq 1 60); do grep -q "EBNY SHERKAH up" /tmp/p1-safe.log && break; sleep 0.5; done

curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\",\"difficulty\":\"normal\"}" > /dev/null
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: s-$TS" \
  -d '{"name":"شركة الأمان","sector":"food"}' > /dev/null
echo "=== after setup ==="
curl -s -b $J $BASE/api/state | jq -c '{cash:.state.user.cash,value:.state.companies[0].value,invested:.state.companies[0].invested}'

echo "=== A. absent 100h: must credit at most 72h and drop the rest ==="
node dev/dbtest.mjs shift "$EM" -100 > /dev/null
curl -s -b $J -c $J $BASE/api/state > /tmp/s1.json
jq -c '{hours:.state.lastVisit.hours,capped:.state.lastVisit.capped,net:.state.lastVisit.net,xpGain:.state.lastVisit.xpGain,cash:.state.user.cash}' /tmp/s1.json
echo "--- immediate second read (the 28h overflow must NOT be credited) ---"
curl -s -b $J -c $J $BASE/api/state | jq -c '{lastVisit:(.state.lastVisit|if .==null then "none" else .hours end),cash:.state.user.cash}'

echo "=== B. clock rewound (last_tick 5h in the future): no credit, no crash ==="
node dev/dbtest.mjs shift "$EM" +5 > /dev/null
curl -s -o /dev/null -w "status %{http_code}\n" -b $J $BASE/api/state
curl -s -b $J -c $J $BASE/api/state | jq -c '{cash:.state.user.cash,lastVisit:(.state.lastVisit|if .==null then "none" else .hours end)}'
node dev/dbtest.mjs audit "$EM" | head -2

echo "=== C. buy then immediately sell: proceeds must stay below what was paid ==="
curl -s -b $J -c $J $BASE/api/state | jq -c '{cash:.state.user.cash,value:.state.companies[0].value}'
curl -s -b $J -c $J -X POST $BASE/api/company/$(curl -s -b $J $BASE/api/state | jq -r '.state.companies[0].id')/sell \
  -H 'Content-Type: application/json' -H "Idempotency-Key: sell-$TS" | jq -c '{msg,cash:.state.user.cash}'

kill $APP 2>/dev/null; wait $APP 2>/dev/null
echo "=== done ==="
