#!/usr/bin/env bash
# Restart stopped/unhealthy Agent OS containers; write data/health.json
cd "$(dirname "$0")/.." || exit 1
# An update or a restore stops services on purpose. Stay out of the way while one is
# running (the flag is ignored once it is over two hours old, in case a run died).
if [ -f data/.maintenance ] && [ -n "$(find data/.maintenance -mmin -120 2>/dev/null)" ]; then exit 0; fi
mkdir -p data
# Keep a short record of every service that stopped, with its exit code and whether it ran
# out of memory. Docker forgets both as soon as the service starts again.
now=$(date +%s); last=$(cat data/.watchdog-events 2>/dev/null || echo $((now-300)))
case "$last" in ''|*[!0-9]*) last=$((now-300));; esac
docker events --since "$last" --until "$now" --filter "label=com.docker.compose.project=agent-os" \
  --filter event=die --filter event=oom \
  --format '{{.Time}} {{.Action}} {{index .Actor.Attributes "name"}} exit={{index .Actor.Attributes "exitCode"}}' 2>/dev/null \
  | while read -r t rest; do echo "$(date -u -d "@$t" +%FT%TZ 2>/dev/null || echo "$t") $rest"; done >> data/restarts.log
echo "$now" > data/.watchdog-events
if [ "$(wc -l < data/restarts.log 2>/dev/null || echo 0)" -gt 500 ]; then tail -n 300 data/restarts.log > data/restarts.log.tmp && mv data/restarts.log.tmp data/restarts.log; fi
bad=0
for c in $(docker ps -a --filter "label=com.docker.compose.project=agent-os" --format '{{.Names}}'); do
  st=$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$c")
  case "$st" in running/healthy|running/none|running/starting) ;; *) docker restart "$c" >/dev/null 2>&1; bad=$((bad+1));; esac
done
printf '{"checked":"%s","restarted":%d}\n' "$(date -u +%FT%TZ)" "$bad" > data/health.json
