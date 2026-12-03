#!/usr/bin/env bash
# Build and start the video renderer (the service behind render_video). It is a large image:
# a browser and a video encoder. Nothing else depends on it, so if it cannot be built or
# started this says so and exits 0, and the rest of the install or update carries on.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 0
if ! docker compose --profile video build renderer; then
  echo "  ! The video renderer could not be built. Code-built videos stay off until the next update; everything else is unaffected."
  exit 0
fi
if ! docker compose --profile video up -d renderer; then
  echo "  ! The video renderer did not start. Check: docker compose --profile video logs renderer"
fi
exit 0
