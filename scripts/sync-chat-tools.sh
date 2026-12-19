#!/usr/bin/env bash
# Give the Hermes chat agent its business tools: writes the `agent_os` MCP server
# entry into the Hermes config (see connectors/mcp_config.py) and installs the
# routing skill. Idempotent; called by install.sh and update.sh BEFORE Hermes is
# (re)started so the gateway loads the new config.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
warn() { echo "  ! $*" >&2; }

H="${HERMES_HOME_DIR:-./data/hermes}"
[ -f .env ] && _h=$(sed -n 's/^HERMES_HOME_DIR=//p' .env | tail -n1) && [ -n "${_h:-}" ] && H="$_h"
mkdir -p "$H"
H_ABS=$(cd "$H" && pwd)

# Routing skill -> the default profile's skills dir.
if [ -d skills/agent-os ]; then
  mkdir -p "$H/skills/agent-os"
  cp -r skills/agent-os/. "$H/skills/agent-os/"
  find "$H/skills/agent-os" -type d -exec chmod 755 {} +
  find "$H/skills/agent-os" -type f -exec chmod 644 {} +
  # Match the owner of the Hermes data dir so the agent can read/manage it.
  chown -R --reference="$H" "$H/skills/agent-os" 2>/dev/null || true
fi

# Skills every agent on the team needs, not only the chat assistant: each agent profile keeps
# its own skills folder, so a skill copied only to the default profile never reaches them.
for skill in creating-social-content writing-to-the-owner hiring-an-agent; do
  [ -d "skills/agent-os/$skill" ] || continue
  for prof in "$H"/profiles/*/; do
    [ -d "${prof}skills" ] || continue
    mkdir -p "${prof}skills/agent-os/$skill"
    cp -r "skills/agent-os/$skill/." "${prof}skills/agent-os/$skill/"
    find "${prof}skills/agent-os/$skill" -type d -exec chmod 755 {} +
    find "${prof}skills/agent-os/$skill" -type f -exec chmod 644 {} +
    chown -R --reference="${prof}skills" "${prof}skills/agent-os" 2>/dev/null || true
  done
done

# Writing style -> the assistant's standing instructions (SOUL.md in the Hermes home).
# Only the block between the two markers is ours; anything else in the file is the
# owner's and is left exactly as it is.
if [ -f templates/writing-style.md ]; then
  SOUL="$H/SOUL.md"; BEGIN='<!-- agent-os:writing-style -->'; END='<!-- /agent-os:writing-style -->'
  block=$(printf '%s\n%s\n%s\n' "$BEGIN" "$(cat templates/writing-style.md)" "$END")
  if [ -f "$SOUL" ]; then
    rest=$(awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1} !skip{print} $0==e{skip=0}' "$SOUL")
    new=$(printf '%s\n\n%s\n' "$(printf '%s' "$rest" | sed -e :a -e '/^\n*$/{$d;N;ba' -e '}')" "$block")
    [ "$new" = "$(cat "$SOUL")" ] || printf '%s\n' "$new" > "$SOUL"
  else
    printf '%s\n' "$block" > "$SOUL"
    chown --reference="$H" "$SOUL" 2>/dev/null || true
    chmod 644 "$SOUL"
  fi
fi

# The assistant's own name (see scripts/sync-identity.sh).
[ -x scripts/sync-identity.sh ] && ./scripts/sync-identity.sh || true

docker compose run --rm --no-deps -T -v "$H_ABS:/hermes" --entrypoint python connectors /app/mcp_config.py \
  || warn "could not write the chat-tools config; chat delegation tools will be unavailable"
