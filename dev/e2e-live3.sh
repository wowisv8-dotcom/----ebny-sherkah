set -u
BASE=https://br-mute-heart-bddy68r8-ebny.compute.c-8.us-east-2.aws.neon.tech
TS=$(date +%s); U="p2live${TS}"; EM="p2live${TS}@example.com"; J=/tmp/p2live.txt; rm -f $J
echo "=== register + company ==="
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\"}" >/dev/null
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: l2-$TS" -d '{"name":"كافيه الميدان","sector":"food"}' | jq -c '{msg,unlocked,cash:.state.user.cash}'
CID=$(curl -s -b $J $BASE/api/state | jq -r '.state.companies[0].id')
echo "=== branch (real cost 18000) ==="
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/site -H 'Content-Type: application/json' -H "Idempotency-Key: br-$TS" -d '{"kind":"branch","name":"فرع وسط البلد"}' | jq -c '{msg,cash:.state.user.cash,sites:.state.companies[0].sites,unlocked}'
echo "=== hire a worker with only 2000 left (must refuse) ==="
curl -s -b $J -X POST $BASE/api/company/$CID/staff -H 'Content-Type: application/json' -H "Idempotency-Key: w-$TS" -d '{"role":"worker"}' | jq -c '{error}'
echo "=== price and ads ==="
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/price -H 'Content-Type: application/json' -d '{"price":0.9}' | jq -c '{msg}'
curl -s -b $J -c $J -X POST $BASE/api/company/$CID/ads -H 'Content-Type: application/json' -d '{"spend":200}' | jq -c '{msg,unlocked}'
echo "=== state: roles, caps, news, achievements, mood ==="
curl -s -b $J $BASE/api/state | jq -c '{company:(.state.companies[0]|{price_index,ad_spend,staff,sites,last_profit}),staffCap:.state.staffCap,priceRange:[.state.priceMin,.state.priceMax],roles:(.state.roles|keys),unread:.state.unread,mood:.state.mood.key,ach:(.state.achievements|map(select(.unlocked))|map(.name)),news:(.state.news|map(.title)|.[0:3])}'
echo "=== 70s of real time ==="
sleep 70
curl -s -b $J -c $J $BASE/api/state | jq -c '{perHour:.state.companies[0].last_profit,visit:(.state.lastVisit|if .==null then null else {seconds,revenue,costs,net} end),unread:.state.unread}'
echo "=== mark all news read ==="
curl -s -b $J -c $J -X POST $BASE/api/news/read -H 'Content-Type: application/json' -d '{"all":true}' | jq -c '{msg,unread:.state.unread}'
echo "=== app.js served ==="
curl -s $BASE/app.js | head -c 60; echo
echo "test user: $EM"
