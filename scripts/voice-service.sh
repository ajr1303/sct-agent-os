#!/usr/bin/env bash
# Build and start the voice service (speech for Chat: local transcription and the local
# voice). The image downloads its models while it is built and tests itself. Nothing else
# depends on it, so if it cannot be built or started this says so and exits 0, and the rest
# of the install or update carries on.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 0
# Keep the output of the last attempt where it can be read afterwards.
mkdir -p data 2>/dev/null || true
LOG=data/voice-service.log
exec > >(tee "$LOG") 2>&1
echo "voice service: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
if ! docker compose --profile voice build voice; then
  echo "  ! The voice service could not be built. Talking to the assistant stays off; everything else is unaffected. The reason is above and in $LOG."
  exit 0
fi
if ! docker compose --profile voice up -d voice; then
  echo "  ! The voice service did not start. The reason is above and in $LOG."
  exit 0
fi
sleep 3
if [ "$(docker inspect -f '{{.State.Running}}' agent-os-voice 2>/dev/null)" = "true" ]; then
  echo "  voice service: running"
else
  echo "  ! The voice service started and then stopped:"
  docker logs --tail 30 agent-os-voice 2>&1 || true
fi
exit 0
