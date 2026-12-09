#!/usr/bin/env bash
# Build and start the video renderer (the service behind render_video and render_image). It is a large image:
# a browser and a video encoder. Nothing else depends on it, so if it cannot be built or
# started this says so and exits 0, and the rest of the install or update carries on.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 0
# Keep the output of the last attempt where it can be read afterwards.
mkdir -p data 2>/dev/null || true
LOG=data/video-renderer.log
exec > >(tee "$LOG") 2>&1
echo "video renderer: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
if ! docker compose --profile video build renderer; then
  echo "  ! The video renderer could not be built. Built-in videos stay off; everything else is unaffected. The reason is above and in $LOG."
  exit 0
fi
if ! docker compose --profile video up -d renderer; then
  echo "  ! The video renderer did not start. The reason is above and in $LOG."
  exit 0
fi
sleep 3
if [ "$(docker inspect -f '{{.State.Running}}' agent-os-renderer 2>/dev/null)" = "true" ]; then
  # Running is not the same as working: wait for the picture it makes at start-up.
  made=""
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    made=$(docker exec agent-os-renderer python -c "
import json, urllib.request as u
j = json.load(u.urlopen('http://localhost:8010/health', timeout=3))
w = j.get('works')
print('yes' if w is True else 'no: ' + str(j.get('why') or 'no reason given') if w is False else '')" 2>/dev/null) || made=""
    [ -n "$made" ] && break
    sleep 2
  done
  case "$made" in
    yes)  echo "  video renderer: running, test picture made" ;;
    no:*) echo "  ! The video renderer is running, but cannot render: ${made#no: }"
          echo "    Pictures and built-in videos will fail until this is fixed. Send this line to support." ;;
    *)    echo "  video renderer: running (its start-up test has not finished)" ;;
  esac
else
  echo "  ! The video renderer started and then stopped:"
  docker logs --tail 30 agent-os-renderer 2>&1 || true
fi
exit 0
