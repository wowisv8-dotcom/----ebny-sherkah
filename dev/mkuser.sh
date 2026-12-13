set -u
BASE=https://br-mute-heart-bddy68r8-ebny.compute.c-8.us-east-2.aws.neon.tech
TS=$(date +%s)
EM="p5city${TS}@example.com"
J=/tmp/p5.txt; rm -f $J
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' \
  -d "{\"username\":\"p5city$TS\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\"}" >/dev/null
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' \
  -H "Idempotency-Key: c5a-$TS" -d '{"name":"مخبز النخبة","sector":"food"}' >/dev/null
curl -s -b $J -c $J -X POST $BASE/api/mode -H 'Content-Type: application/json' -d '{"mode":"3d"}' >/dev/null
curl -s -b $J $BASE/api/state | jq -c '{mode:.state.user.mode,companies:(.state.companies|map(.name)),cash:.state.user.cash}'
echo "USER=$EM"
