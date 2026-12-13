set -u
BASE=https://br-mute-heart-bddy68r8-ebny.compute.c-8.us-east-2.aws.neon.tech
TS=$(date +%s); U="p1fin${TS}"; EM="p1fin${TS}@example.com"; J=/tmp/p1-fin.txt; rm -f $J
echo "=== register (single balance) ==="
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\"}"; echo
echo "=== live state ==="
curl -s -b $J -c $J $BASE/api/state | jq -c '{cash:.state.user.cash,rates:.state.rates,foodSetup:.state.sectors.food.setup,foodRent:.state.sectors.food.rent,dist:.state.dist}'
echo "=== company ==="
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: f-$TS" -d '{"name":"مطعم نهائي","sector":"food"}' | jq -c '{msg,cash:.state.user.cash}'
echo "=== waiting 75s ==="
sleep 75
curl -s -b $J -c $J $BASE/api/state > /tmp/p1-fin.json
jq -c '{cash:.state.user.cash,perHour:.state.companies[0].last_profit,lastVisit:.state.lastVisit}' /tmp/p1-fin.json
VID=$(jq -r '.state.lastVisit.id // empty' /tmp/p1-fin.json)
[ -n "$VID" ] && curl -s -b $J -c $J -X POST $BASE/api/visit/ack -H 'Content-Type: application/json' -d "{\"id\":$VID}" | jq -c '{after_ack:(.state.lastVisit|if .==null then "cleared" else .id end)}'
echo "=== distribution validation ==="
curl -s -b $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":60,"bonus":10,"reserve":10,"dev":10}' | jq -c '{error}'
curl -s -b $J -c $J -X POST $BASE/api/distribution -H 'Content-Type: application/json' -d '{"owner":50,"bonus":20,"reserve":20,"dev":10}' | jq -c '{msg,dist:.state.dist}'
echo "=== removed endpoint + auth ==="
curl -s -o /dev/null -w "POST /api/difficulty -> %{http_code}\n" -b $J -X POST $BASE/api/difficulty -H 'Content-Type: application/json' -d '{"level":"easy"}'
curl -s -o /dev/null -w "GET /api/state (no cookie) -> %{http_code}\n" $BASE/api/state
echo "test user: $EM"
