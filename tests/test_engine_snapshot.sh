#!/usr/bin/env bash
# Agents may run scripts in task runs; the hourly snapshot is what makes a bad one recoverable.
#
# Runs scripts/engine-snapshot.sh against a made-up install folder and checks that:
#   1. a snapshot holds the agents' files and leaves logs out,
#   2. an unchanged file is stored once and shared between snapshots,
#   3. a file an agent deleted or overwrote comes back with --restore NAME PATH, and the
#      state just before the restore is itself saved first,
#   4. --restore NAME puts the whole folder back (extra files gone) and restarts the engine,
#   5. old snapshots are pruned to the newest N plus one per day,
#   6. a nearly full disk skips the snapshot and says why; a bad name or path is refused,
#   7. it works without rsync too (full copies).
#
# Run:  bash tests/test_engine_snapshot.sh
set -euo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd)
fail() { echo "FAIL: $1"; exit 1; }
go() {   # go WITH_RSYNC(1|0)
  T=$(mktemp -d)
  mkdir -p "$T/scripts" "$T/data/hermes/skills/mine" "$T/data/hermes/logs" "$T/bin"
  cp "$REPO/scripts/engine-snapshot.sh" "$T/scripts/"
  printf '#!/bin/sh\necho "$@" >> "%s/docker.log"\n' "$T" > "$T/bin/docker"; chmod +x "$T/bin/docker"
  P="$T/bin:$PATH"
  if [ "$1" = 0 ]; then    # a PATH with everything except rsync
    mkdir -p "$T/norsync"
    for d in /usr/bin /bin; do for f in "$d"/*; do b=$(basename "$f"); [ "$b" = rsync ] || [ -e "$T/norsync/$b" ] || ln -s "$f" "$T/norsync/$b"; done; done
    P="$T/bin:$T/norsync"
  fi
  S() { (cd "$T" && PATH="$P" ENGINE_SNAPSHOTS_MIN_FREE_MB=${MINFREE:-1} "$@"); }
  H="$T/data/hermes"; D="$T/backups/engine-snapshots"
  echo "skill v1" > "$H/skills/mine/SKILL.md"; echo "notes" > "$H/notes.md"; echo "noise" > "$H/logs/agent.log"

  SNAP_NAME=20260101-0100 S scripts/engine-snapshot.sh
  [ "$(cat "$D/20260101-0100/skills/mine/SKILL.md")" = "skill v1" ] || fail "snapshot is missing a file"
  [ ! -e "$D/20260101-0100/logs" ] || fail "logs were copied"

  echo "skill v2 (broken)" > "$H/skills/mine/SKILL.md"; rm "$H/notes.md"; echo "junk" > "$H/junk.txt"
  SNAP_NAME=20260101-0200 S scripts/engine-snapshot.sh
  if [ "$1" = 1 ]; then
    echo "same" > "$H/same.txt"; SNAP_NAME=20260101-0300 S scripts/engine-snapshot.sh; SNAP_NAME=20260101-0400 S scripts/engine-snapshot.sh
    [ "$(stat -c %i "$D/20260101-0300/same.txt")" = "$(stat -c %i "$D/20260101-0400/same.txt")" ] || fail "an unchanged file was stored twice"
    rm "$H/same.txt"; rm -rf "$D/20260101-0300" "$D/20260101-0400"
  fi

  out=$(S scripts/engine-snapshot.sh --restore 20260101-0100 notes.md)
  [ "$(cat "$H/notes.md")" = "notes" ] || fail "a deleted file did not come back"
  echo "$out" | grep -q "Restored notes.md as it was at 20260101-0100" || fail "restore did not say what it did: $out"
  [ "$(ls "$D" | grep -cE '^[0-9]{8}-[0-9]{4}$')" = 3 ] || fail "the state before the restore was not saved, or the snapshot being restored was pruned"
  S scripts/engine-snapshot.sh --restore 20260101-0100 skills/mine >/dev/null
  [ "$(cat "$H/skills/mine/SKILL.md")" = "skill v1" ] || fail "an overwritten folder did not come back"
  [ -e "$H/junk.txt" ] || fail "restoring one path touched other files"

  echo "skill v3" > "$H/skills/mine/SKILL.md"
  out=$(S scripts/engine-snapshot.sh --restore 20260101-0100)
  [ "$(cat "$H/skills/mine/SKILL.md")" = "skill v1" ] && [ -e "$H/notes.md" ] || fail "the whole folder did not come back"
  if [ "$1" = 1 ]; then [ ! -e "$H/junk.txt" ] || fail "a file made after the snapshot survived a whole restore"; fi
  [ -e "$H/logs/agent.log" ] || fail "a whole restore removed the logs"
  grep -q "compose stop hermes" "$T/docker.log" && grep -q "compose start hermes" "$T/docker.log" || fail "the engine was not stopped and started"

  S scripts/engine-snapshot.sh --list | head -1 | grep -qE '^[0-9]{8}-[0-9]{4}  \(UTC\)$' || fail "--list"
  S scripts/engine-snapshot.sh --restore nope 2>/dev/null && fail "a bad snapshot name was accepted"
  S scripts/engine-snapshot.sh --restore 20260101-0100 ../../etc 2>/dev/null && fail "a path outside the folder was accepted"
  S scripts/engine-snapshot.sh --restore 20260101-0100 no-such-file 2>/dev/null && fail "a path the snapshot lacks was accepted"

  if [ "$1" = 1 ]; then
    rm -rf "$D"/2*
    for n in 20260101-0100 20260101-2300 20260102-0900 20260102-2300 20260103-0100 20260103-0200 20260103-0300; do
      SNAP_NAME=$n ENGINE_SNAPSHOTS_HOURLY=2 ENGINE_SNAPSHOTS_DAILY=3 S scripts/engine-snapshot.sh
    done
    got=$(ls "$D" | grep -E '^[0-9]{8}-[0-9]{4}$' | tr '\n' ' ')
    [ "$got" = "20260101-2300 20260102-2300 20260103-0200 20260103-0300 " ] || fail "pruning kept: $got"
  fi

  MINFREE=999999999 SNAP_NAME=20260109-0100 S scripts/engine-snapshot.sh 2>/dev/null && fail "a full disk did not stop the snapshot"
  grep -q "skipped: only" "$D/last-error" || fail "the skip was not recorded"
  [ ! -e "$D/20260109-0100" ] || fail "a snapshot was made on a full disk"
  rm -rf "$T"
}
go 1; echo "with rsync: ok"
go 0; echo "without rsync: ok"
grep -q 'engine-snapshot.sh >/dev/null 2>&1 # agent-os-managed' "$REPO/scripts/install-cron.sh" || fail "the hourly snapshot is not scheduled"
echo ok
