set -u
cd /home/sandbox/ebny
set -a; . ./.env.local; set +a
export JWT_SECRET="$(head -c 48 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-40)"
export NODE_ENV=development
export PORT=3303
BASE=http://127.0.0.1:$PORT
TS=$(date +%s); U="p2t${TS}"; EM="p1test-p2${TS}@example.com"; J=/tmp/p2.txt; rm -f $J
node server.js > /tmp/p2.log 2>&1 & APP=$!
for i in $(seq 1 60); do grep -q "EBNY SHERKAH up" /tmp/p2.log && break; sleep 0.5; done
echo "=== boot ==="; grep -v "SECURITY WARNING\|next major version\|To prepare\|If you want\|uselibpq\|postgresql.org/docs\|trace-warnings\|^$\|^- \|^See" /tmp/p2.log
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\"}" >/dev/null
echo "=== company ==="
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: p2-$TS" -d '{"name":"مخبز النور","sector":"food"}' | jq -c '{msg,unlocked,cash:.state.user.cash}'
CID=$(curl -s -b $J $BASE/api/state | jq -r '.state.companies[0].id')
echo "=== hire one of each role ==="
for r in worker sales marketing engineer manager; do curl -s -b $J -c $J -X POST $BASE/api/company/$CID/staff -H 'Content-Type: application/json' -H "Idempotency-Key: st-$TS-$r" -d "{\"role\":\"$r\"}" | jq -c "{role:\"$r\",msg,cash:.state.user.cash,staff:.state.companies[0].staff,unlocked}"; done
echo "=== price + ads ==="
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/price -H 'Content-Type: application/json' -d '{"price":1.25}' | jq -c '{msg,price:.state.companies[0].price_index}'
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/price -H 'Content-Type: application/json' -d '{"price":2}' | jq -c '{error}'
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/ads -H 'Content-Type: application/json' -d '{"spend":800}' | jq -c '{msg,ads:.state.companies[0].ad_spend,unlocked}'
echo "=== branch + factory ==="
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/site -H 'Content-Type: application/json' -d '{"kind":"branch","name":"فرع مدينة نصر"}' | jq -c '{msg,cash:.state.user.cash,sites:.state.companies[0].sites,unlocked}'
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/site -H 'Content-Type: application/json' -d '{"kind":"factory"}' | jq -c '{error}'
echo "=== news + achievements ==="
curl -s -b $J $BASE/api/state | jq -c '{unread:.state.unread,mood:.state.mood,news:(.state.news|map(.title)|.[0:4]),ach:(.state.achievements|map(select(.unlocked))|map(.name))}'
echo "=== 70s accrual with the full cost stack ==="
sleep 70
curl -s -b $J -c $J $BASE/api/state | jq -c '{perHour:.state.companies[0].last_profit,lastVisit:.state.lastVisit}'
echo "=== db ==="
node dev/dbtest.mjs audit "$EM" 2>&1 | grep -E "^(user|accruals|companies|ledger):"
kill $APP 2>/dev/null; wait $APP 2>/dev/null
