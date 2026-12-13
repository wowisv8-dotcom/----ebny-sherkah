#!/bin/bash
# Phase 1 end-to-end test against the LIVE Neon Function URL.
set -u
BASE=https://br-mute-heart-bddy68r8-ebny.compute.c-8.us-east-2.aws.neon.tech
TS=$(date +%s)
U="p1live${TS}"
EM="p1live${TS}@example.com"
J=/tmp/p1-live.txt; rm -f $J

echo "=== 1. live app up ==="
curl -s -o /dev/null -w "GET / -> %{http_code}\n" $BASE/
curl -s -o /dev/null -w "GET /app.js -> %{http_code}\n" $BASE/app.js

echo "=== 2. register on the live app (easy) ==="
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\",\"difficulty\":\"easy\"}"
echo
echo "=== 3. live state: difficulty, distribution, rates ==="
curl -s -b $J -c $J $BASE/api/state | jq -c '{cash:.state.user.cash,diff:.state.user.difficulty,dist:.state.dist,hire:.state.rates.hire,foodSetup:.state.sectors.food.setup,lastVisit:.state.lastVisit}'

echo "=== 4. create a company on the live app ==="
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: live-$TS" \
  -d '{"name":"مطعم لايف","sector":"food"}' | jq -c '{msg,cash:.state.user.cash,xp:.state.user.xp,trust:.state.user.trust}'

echo "=== 5. replayed Idempotency-Key is refused ==="
curl -s -b $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: live-$TS" -d '{"name":"مطعم لايف","sector":"food"}' | jq -c '{error}'

echo "=== 6. waiting 85s of real time on the live app ==="
sleep 85
curl -s -b $J -c $J $BASE/api/state > /tmp/p1-live-state.json
jq -c '{cash:.state.user.cash,lastVisit:.state.lastVisit}' /tmp/p1-live-state.json

echo "=== 7. ack the since-last-visit summary ==="
VID=$(jq -r '.state.lastVisit.id // empty' /tmp/p1-live-state.json)
if [ -n "$VID" ]; then curl -s -b $J -c $J -X POST $BASE/api/visit/ack -H 'Content-Type: application/json' -d "{\"id\":$VID}" | jq -c '{lastVisit:(.state.lastVisit|if .==null then "cleared" else .id end)}'; fi

echo "=== 8. difficulty change on the live app ==="
curl -s -b $J -c $J -X POST $BASE/api/difficulty -H 'Content-Type: application/json' -d '{"level":"hard"}' | jq -c '{msg,diff:.state.user.difficulty,foodSetup:.state.sectors.food.setup}'
curl -s -b $J -X POST $BASE/api/difficulty -H 'Content-Type: application/json' -d '{"level":"easy"}' | jq -c '{error}'

echo "=== 9. distribution on the live app ==="
curl -s -b $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":60,"bonus":10,"reserve":10,"dev":10}' | jq -c '{error}'
curl -s -b $J -c $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":55,"bonus":15,"reserve":15,"dev":15}' | jq -c '{msg,dist:.state.dist}'

echo "=== 10. unauthenticated access is still refused ==="
curl -s -o /dev/null -w "no cookie -> %{http_code}\n" $BASE/api/state

echo "=== done, test account: $EM ==="
