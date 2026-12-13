set -u
cd /home/sandbox/ebny
set -a; . ./.env.local; set +a
export JWT_SECRET="$(head -c 48 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-40)"
export NODE_ENV=development
export PORT=3304
BASE=http://127.0.0.1:$PORT
TS=$(date +%s); U="p3t${TS}"; EM="p3test${TS}@example.com"; J=/tmp/p3.txt; rm -f $J
node server.js > /tmp/p3.log 2>&1 & APP=$!
for i in $(seq 1 60); do grep -q "EBNY SHERKAH up" /tmp/p3.log && break; sleep 0.5; done
echo "=== boot ==="; grep -v "SECURITY WARNING\|next major version\|To prepare\|If you want\|uselibpq\|postgresql.org/docs\|trace-warnings\|^$\|^- \|^See" /tmp/p3.log
curl -s -c $J -X POST $BASE/api/register -H 'Content-Type: application/json' -d "{\"username\":\"$U\",\"email\":\"$EM\",\"password\":\"pass12345\",\"confirm\":\"pass12345\"}" >/dev/null
curl -s -b $J -c $J -X POST $BASE/api/company -H 'Content-Type: application/json' -H "Idempotency-Key: p3-$TS" -d '{"name":"شركة النور","sector":"food"}' >/dev/null
CID=$(curl -s -b $J $BASE/api/state | jq -r '.state.companies[0].id')
node dev/p3.mjs boost "$EM" >/dev/null
echo "=== shark: pitch with ask_type cash -> questions ==="
curl -s -b $J -c $J -X POST $BASE/api/shark/pitch -H 'Content-Type: application/json' -H "Idempotency-Key: sp-$TS" \
  -d "{\"company_id\":$CID,\"ask\":20000,\"equity\":15,\"ask_type\":\"cash\",\"message\":\"عايز أوسع\"}" | jq -c '{msg,stage:.state.shark.session.stage,qs:(.state.shark.session.questions|length)}'
SID=$(curl -s -b $J $BASE/api/state | jq -r '.state.shark.session.id')
echo "=== answer the questions ==="
curl -s -b $J -c $J -X POST $BASE/api/shark/answer -H 'Content-Type: application/json' -H "Idempotency-Key: sa-$TS" \
  -d "{\"session_id\":$SID,\"answers\":[0,0,0]}" | jq -c '{msg,stage:.state.shark.session.stage,quality:.state.shark.session.quality,offers:(.state.shark.session.offers|map({name,decision,amount,equity}))}'
echo "=== accept the first real offer ==="
IDX=$(curl -s -b $J $BASE/api/state | jq -r '[.state.shark.session.offers[]|select(.decision!="out")]|if length>0 then (map(.id)|index(.)) else -1 end // -1')
IDX=$(curl -s -b $J $BASE/api/state | jq -r '.state.shark.session.offers | to_entries | map(select(.value.decision!="out")) | if length>0 then .[0].key else -1 end')
echo "offer index: $IDX"
if [ "$IDX" != "-1" ]; then curl -s -b $J -c $J -X POST $BASE/api/shark/accept -H 'Content-Type: application/json' -H "Idempotency-Key: sac-$TS" -d "{\"session_id\":$SID,\"index\":$IDX}" | jq -c '{msg,trust:.state.user.trust,unlocked}'; fi
echo "=== proposal: accept a partnership ==="
node dev/p3.mjs mkprop "$EM" partnership >/dev/null
PID=$(curl -s -b $J $BASE/api/state | jq -r '.state.proposals[0].id')
curl -s -b $J -c $J -X POST $BASE/api/proposal/$PID -H 'Content-Type: application/json' -H "Idempotency-Key: pa-$TS" -d '{"action":"accept"}' | jq -c '{msg,cash:.state.user.cash,contracts:(.state.contracts|map({kind,status,terms}))}'
echo "=== proposal: negotiate with trust under 45 must be refused ==="
node dev/p3.mjs mkprop "$EM" investment >/dev/null
PID2=$(curl -s -b $J $BASE/api/state | jq -r '[.state.proposals[]|select(.status=="open")][0].id')
curl -s -b $J -c $J -X POST $BASE/api/proposal/$PID2 -H 'Content-Type: application/json' -H "Idempotency-Key: pn-$TS" -d '{"action":"negotiate"}' | jq -c '{msg,trust:.state.user.trust}'
echo "=== 65s: contract boost + sponsorship-free accrual ==="
sleep 65
curl -s -b $J -c $J $BASE/api/state | jq -c '{perHour:.state.companies[0].last_profit,trust:.state.user.trust,contracts:(.state.contracts|map(.status))}'
echo "=== db ==="
node dev/p3.mjs show "$EM" 2>&1 | grep -E "^(user|proposals|contracts|shark|news):"
kill $APP 2>/dev/null; wait $APP 2>/dev/null
