#!/usr/bin/env bash
# Tell the Chat assistant its own name. The owner chooses the name on the Account page
# (or it is taken from the first agent they create); the dashboard leaves it in
# data/backup/assistant-name. This writes it into the assistant's standing instructions
# (SOUL.md in the Hermes home) as a block between two markers, at the top of the file,
# so the assistant introduces itself by that name and not as the software it runs on.
# Only that block and the stock opening sentence are touched. Safe to run any number of
# times; called every minute by host-requests.sh and on every install and update.
set -u
cd "$(dirname "$0")/.." || exit 1
[ -f templates/identity.md ] || exit 0
H="${HERMES_HOME_DIR:-./data/hermes}"
[ -f .env ] && _h=$(sed -n 's/^HERMES_HOME_DIR=//p' .env | tail -n1) && [ -n "${_h:-}" ] && H="$_h"
[ -d "$H" ] || exit 0
SOUL="$H/SOUL.md"; BEGIN='<!-- agent-os:identity -->'; END='<!-- /agent-os:identity -->'
# The name is shown to a language model, so keep it to one plain line.
name=$(head -n1 data/backup/assistant-name 2>/dev/null | tr -d '\000-\037<>`$\\{}|&' | sed -e 's/^ *//' -e 's/ *$//' | cut -c1-60)
[ -n "$name" ] || name="the assistant for this business"
body=$(awk -v n="$name" '{ out=""; s=$0; while ((i=index(s,"{{NAME}}"))>0) { out=out substr(s,1,i-1) n; s=substr(s,i+8) } print out s }' templates/identity.md)
block=$(printf '%s\n%s\n%s' "$BEGIN" "$body" "$END")
rest=""
if [ -f "$SOUL" ]; then
  rest=$(awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1} !skip{print} $0==e{skip=0}' "$SOUL" \
    | sed -e 's/^You are Hermes Agent, built by Nous Research\. *//' | sed -e '/./,$!d')
fi
new=$(printf '%s\n\n%s' "$block" "$rest")
if [ -f "$SOUL" ]; then
  [ "$new" = "$(cat "$SOUL")" ] || printf '%s\n' "$new" > "$SOUL"
else
  printf '%s\n' "$new" > "$SOUL"
  chown --reference="$H" "$SOUL" 2>/dev/null || true
  chmod 644 "$SOUL"
fi
