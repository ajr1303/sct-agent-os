#!/usr/bin/env bash
# Hourly snapshots of the agents' working folder, so one bad command costs an hour at most.
#
# Agents may run scripts and shell commands while they work on a task when the owner sets
# AGENT_COMMANDS=run in .env. Everything they can write to is the engine's data folder: their files,
# notes, skills, settings and chat history. This keeps recent copies of that folder under
# backups/engine-snapshots/, taken every hour by cron. A file that did not change is stored
# once and shared between snapshots (hard links), so 24 of them cost little more than one.
#
#   scripts/engine-snapshot.sh                      take a snapshot now
#   scripts/engine-snapshot.sh --list               list the snapshots, newest first
#   scripts/engine-snapshot.sh --restore NAME       put the whole folder back as it was at NAME
#   scripts/engine-snapshot.sh --restore NAME PATH  put back one file or folder (PATH inside the data folder)
#
# Kept: the newest 24, plus the last one of each of the past 7 days (ENGINE_SNAPSHOTS_HOURLY,
# ENGINE_SNAPSHOTS_DAILY). Logs are left out. A database file copied while it is being
# written can be a few seconds behind; the nightly backup (scripts/backup.sh) is the exact
# copy of every database. These snapshots stay on this server: they protect against a bad
# command, not against losing the machine.
set -u
cd "$(dirname "$0")/.." || exit 1

HH=$(grep -E '^HERMES_HOME_DIR=' .env 2>/dev/null | tail -1 | cut -d= -f2-); HH=${HH:-./data/hermes}
DEST=backups/engine-snapshots
HOURLY=${ENGINE_SNAPSHOTS_HOURLY:-24}
DAILY=${ENGINE_SNAPSHOTS_DAILY:-7}
MIN_FREE_MB=${ENGINE_SNAPSHOTS_MIN_FREE_MB:-5120}
NAME_RE='^[0-9]{8}-[0-9]{4}$'

names() {
  for p in "$DEST"/[0-9]*; do
    [ -d "$p" ] && printf '%s\n' "${p##*/}"
  done | grep -E "$NAME_RE" | sort -r
}
have_rsync() { command -v rsync >/dev/null 2>&1; }
EXACT=""      # set for a restore: compare file contents, so a file changed within the same second is still put back

copy_in() {   # copy_in FROM_DIR TO_DIR [LINK_DEST]
  if have_rsync; then
    rsync -a --delete ${EXACT:+--checksum} --exclude=/logs/ --exclude='*.sock' ${3:+--link-dest="$3"} "$1"/ "$2"/
    rc=$?; [ $rc -eq 0 ] || [ $rc -eq 24 ]      # 24: a file vanished while copying, which is normal on a live folder
  else
    mkdir -p "$2" && tar -C "$1" --exclude=./logs --exclude='*.sock' --warning=no-file-changed -cf - . | tar -C "$2" -xf -
  fi
}

case "${1:-}" in
  --list)
    n=0
    for s in $(names); do n=$((n+1)); echo "$s  (UTC)"; done
    [ $n -gt 0 ] || echo "No snapshots yet. The first is taken within the hour."
    exit 0 ;;
  --restore)
    snap=${2:-}; part=${3:-}
    if ! printf '%s' "$snap" | grep -Eq "$NAME_RE" || [ ! -d "$DEST/$snap" ]; then
      echo "Give a snapshot name from: scripts/engine-snapshot.sh --list" >&2; exit 1
    fi
    case "$part" in /*|*..*) echo "Give the path inside the data folder, for example: skills/my-skill" >&2; exit 1 ;; esac
    if [ -n "$part" ] && [ ! -e "$DEST/$snap/$part" ]; then echo "That snapshot has no $part" >&2; exit 1; fi
    SNAP_KEEP="$snap" "$0" || { echo "Could not save the current state first, so nothing was restored." >&2; exit 1; }
    if [ -n "$part" ]; then
      mkdir -p "$(dirname "$HH/$part")"
      if [ -d "$DEST/$snap/$part" ]; then
        if have_rsync; then rsync -a --delete --checksum "$DEST/$snap/$part"/ "$HH/$part"/; else rm -rf "${HH:?}/${part:?}" && cp -a "$DEST/$snap/$part" "$HH/$part"; fi
      else
        cp -a --remove-destination "$DEST/$snap/$part" "$HH/$part"
      fi || { echo "The restore of $part failed." >&2; exit 1; }
      echo "Restored $part as it was at $snap. The state just before this restore was saved as $(names | head -1)."
      exit 0
    fi
    docker compose stop hermes >/dev/null 2>&1 || true
    EXACT=1 copy_in "$DEST/$snap" "$HH" || { echo "The restore failed part-way. The state before it is saved as $(names | head -1)." >&2; docker compose start hermes >/dev/null 2>&1; exit 1; }
    docker compose start hermes >/dev/null 2>&1 || echo "  ! could not start the engine again: run docker compose up -d" >&2
    echo "Restored the agents' folder as it was at $snap. The state just before this restore was saved as $(names | head -1)."
    exit 0 ;;
  "") ;;
  *) echo "Unknown option. See the top of this script." >&2; exit 1 ;;
esac

[ -d "$HH" ] || { echo "engine-snapshot: $HH does not exist yet" >&2; exit 0; }
mkdir -p "$DEST"; chmod 700 backups "$DEST" 2>/dev/null || true
exec 8>"$DEST/.lock"
if command -v flock >/dev/null 2>&1; then flock -n 8 || { echo "engine-snapshot: another one is still running"; exit 0; }; fi

free=$(df -Pm "$DEST" 2>/dev/null | awk 'NR==2{print $4}')
if [ -n "${free:-}" ] && [ "$free" -lt "$MIN_FREE_MB" ]; then
  echo "$(date -u +%FT%TZ) skipped: only ${free} MB free on the disk" > "$DEST/last-error"
  echo "engine-snapshot: skipped, only ${free} MB free" >&2
  exit 1
fi

name=${SNAP_NAME:-$(date -u +%Y%m%d-%H%M)}
[ -d "$DEST/$name" ] && exit 0
prev=$(names | head -1)
tmp="$DEST/.partial-$name"
rm -rf "$tmp"; mkdir -p "$tmp"
if copy_in "$HH" "$tmp" "${prev:+$(pwd)/$DEST/$prev}"; then
  mv "$tmp" "$DEST/$name"; rm -f "$DEST/last-error"
else
  rm -rf "$tmp"
  echo "$(date -u +%FT%TZ) failed: could not copy $HH" > "$DEST/last-error"
  echo "engine-snapshot: could not copy $HH" >&2
  exit 1
fi
have_rsync || HOURLY=2       # without rsync every snapshot is a full copy: keep two, and install rsync

# Keep the newest $HOURLY, plus the last snapshot of each of the past $DAILY days.
keep=$(names | head -n "$HOURLY")
days=$(names | cut -c1-8 | uniq | head -n "$DAILY")
for d in $days; do keep="$keep $(names | grep "^$d" | head -1)"; done
keep="$keep ${SNAP_KEEP:-}"          # the snapshot a restore is about to read is never pruned from under it
for s in $(names); do
  case " $(echo $keep) " in *" $s "*) ;; *) rm -rf "${DEST:?}/$s" ;; esac
done
rm -rf "$DEST"/.partial-* 2>/dev/null
exit 0
