#!/usr/bin/env bash
# The board drill: the real team board, the real connectors service and the real gateway,
# with a stand-in engine that behaves like a well-behaved agent. It sets up one job in two
# parts, where part 2 has to wait for part 1, and counts how many times the board starts
# part 2. More than DRILL_MAX_STARTS means something is waking the agent in a loop.
#
# This is the check a stand-in board cannot do: only the real board decides what wakes an agent.
#
#   bash tests/board/drill.sh           (needs Docker; takes about five minutes)
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
WATCH=${DRILL_WATCH_SECONDS:-150}
MAX=${DRILL_MAX_STARTS:-2}
export COMPOSE_FILE=docker-compose.yml:tests/board/compose.drill.yml COMPOSE_PROFILES=control-plane
note() { echo "::notice title=$1::$2"; echo "== $1: $2"; }
die()  { echo "::error title=Drill could not run::$1"; echo "--- board log";  docker compose logs --tail 40 paperclip 2>&1 | cut -c1-240
         echo "--- connectors log"; docker compose logs --tail 40 connectors 2>&1 | cut -c1-240; echo "--- gateway log"; docker compose logs --tail 15 gateway-tls 2>&1 | cut -c1-240; exit 1; }
inside() { docker compose exec -T connectors python - "$@" < tests/board/setup.py; }

rnd() { python3 -c "import secrets;print(secrets.token_hex(24))"; }
{
  echo "API_SERVER_KEY=$(rnd)"; echo "DASHBOARD_PASSWORD=$(rnd)"; echo "HONCHO_DB_PASSWORD=$(rnd)"; echo "N8N_ENCRYPTION_KEY=$(rnd)"; echo "CLOUDFLARE_TUNNEL_TOKEN=unused"
  echo "CONNECTORS_KEY=$(python3 -c "import base64,os;print(base64.urlsafe_b64encode(os.urandom(32)).decode())")"
  echo "BETTER_AUTH_SECRET=$(rnd)"; echo "PAPERCLIP_TOOL_ACTION_SIGNING_SECRET=$(rnd)"
  echo "CHAT_TOOLS_TOKEN=$(rnd)"; echo "DASHBOARD_TOKEN=$(rnd)"; echo "PAPERCLIP_PUBLIC_URL=http://localhost:3100"
} > .env
./scripts/gen-tls.sh >/dev/null 2>&1 || die "could not make the internal certificates"
short() { tail -n "${2:-12}" "$1" 2>/dev/null | cut -c1-220 | tr '\n' ';' | cut -c1-1800; }
# Build only our own service. The team board is pulled as the prebuilt image an install uses:
# "--build" on it would compile the whole board from source.
docker compose build connectors >/tmp/build.log 2>&1 || { tail -30 /tmp/build.log; die "connectors did not build: $(short /tmp/build.log)"; }
docker compose pull -q paperclip gateway-tls hermes >/tmp/pull.log 2>&1 || { tail -30 /tmp/pull.log; die "could not pull an image: $(short /tmp/pull.log)"; }
docker compose up -d --no-build hermes connectors gateway-tls paperclip >/tmp/up.log 2>&1 || { tail -30 /tmp/up.log; die "the stack did not start: $(short /tmp/up.log)"; }

for i in $(seq 1 90); do
  code=$(curl -s -m 4 -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/api/health || true)
  [ "$code" = 200 ] && break; sleep 4
done
docker compose logs --tail 12 paperclip > /tmp/pc.log 2>&1
[ "$code" = 200 ] || die "the team board did not come up (last answer $code): $(docker compose ps --format '{{.Name}}={{.Status}}' | tr '\n' ' ') $(short /tmp/pc.log 8)"
note "Board" "up after about $((i*4)) s"

pw=$(rnd)
su=$(curl -s -m 20 -o /tmp/signup.json -w '%{http_code}' -X POST http://127.0.0.1:3100/api/auth/sign-up/email \
      -H 'Content-Type: application/json' -H 'Origin: http://localhost:3100' \
      -d "{\"name\":\"Drill Owner\",\"email\":\"owner@drill.test\",\"password\":\"$pw\"}")
[ "$su" = 200 ] || die "could not create the test owner account (answer $su: $(head -c 200 /tmp/signup.json))"
docker compose cp tests/board/make-admin.mjs paperclip:/tmp/make-admin.mjs >/dev/null
docker compose exec -T paperclip node /tmp/make-admin.mjs || die "could not make the test owner the admin"
./scripts/paperclip-connect.sh owner@drill.test || die "could not link the dashboard to the board"

team=$(inside team) || die "could not create the test company and agent: $team"
note "Team" "$team"
p1=$(inside task "Part 1 of 2: the first part" "Drill. The first part of a two-part job. It stays open.") || die "could not create part 1: $p1"
p1id=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['id'])" "$p1"); p1key=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['key'])" "$p1")
docker compose exec -T hermes sh -c "echo '$p1id' > /tmp/drill-blocker"
p2=$(inside task "Part 2 of 2: the second part" "Drill. The second part. It must wait for $p1key before it starts.") || die "could not create part 2: $p2"
p2id=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['id'])" "$p2")
note "Tasks" "part 1 $p1 ; part 2 $p2"

echo "Watching for $WATCH seconds..."
sleep "$WATCH"
seen=$(curl -s -m 10 http://127.0.0.1:8642/_drill)
look=$(inside look "$p1id" "$p2id" 2>&1 | tail -1)
starts=$(python3 -c "import json,sys;print(json.loads(sys.argv[1]).get('starts',{}).get(sys.argv[2],0))" "$seen" "$p2id" 2>/dev/null || echo "?")
times=$(python3 -c "import json,sys;print(json.loads(sys.argv[1]).get('times',{}).get(sys.argv[2],[]))" "$seen" "$p2id" 2>/dev/null || echo "?")
said=$(python3 -c "import json,sys;c=[x['said'][:110] for x in json.loads(sys.argv[1]).get('calls',[])];print(' | '.join(c[:3]))" "$seen" 2>/dev/null || echo "?")
note "Part 2 was started" "$starts time(s) in $WATCH s, at seconds $times (limit $MAX)"
note "What the tool answered" "$said"
note "Board state" "$look"
echo "--- everything the stand-in engine saw"; echo "$seen" | cut -c1-1500
echo "--- gateway log"; docker compose logs --tail 20 gateway-tls 2>&1 | cut -c1-200

case "$starts" in ''|*[!0-9]*) die "could not read how many times part 2 was started";; esac
[ "$starts" -ge 1 ] || die "part 2 was never started, so the drill proved nothing (see the logs above)"
if [ "$starts" -gt "$MAX" ]; then
  echo "::error title=Wake loop::Part 2 only had to wait for part 1, and the board started it $starts times in $WATCH seconds."
  exit 2
fi
echo "DRILL OK: part 2 was started $starts time(s) and then left alone."
