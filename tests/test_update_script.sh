#!/usr/bin/env bash
# The update script must be honest about what it did.
#
# Runs the first phase of scripts/update.sh (fetch the new version) against a real git remote
# made on the spot, with stand-ins for docker and for the restart that follows, and the two-step
# sign-in sync of scripts/host-requests.sh with a stand-in proxy. Checks that:
#   1. an ordinary update goes on to the rebuild,
#   2. an update server that cannot be reached stops the update with a clear message
#      (it used to rebuild the old version and print "Updated"),
#   3. files changed by hand on the server are saved to a patch before the published
#      version replaces them (they used to be discarded with no trace),
#   4. two-step sign-in only reads "on" once the proxy really loaded it.
#
# Run:  bash tests/test_update_script.sh
set -euo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
G() { git -c user.email=test@example.com -c user.name=test -c init.defaultBranch=main "$@"; }
fail() { echo "FAIL: $1"; exit 1; }

# A published copy and a "server" clone of it, holding the scripts under test.
mkdir -p "$T/src" "$T/bin"
cp -r "$REPO/scripts" "$T/src/"; cp "$REPO/VERSION" "$REPO/docker-compose.yml" "$T/src/"
(cd "$T/src" && G init -q && G add -A && G commit -qm "published")
G clone -q --bare "$T/src" "$T/origin.git"
fresh() { rm -rf "$T/box"; G clone -q "$T/origin.git" "$T/box"; }
printf '#!/bin/sh\nexit 0\n' > "$T/bin/docker"
printf '#!/bin/sh\necho REEXEC\n' > "$T/bin/bash"        # stands in for "rebuild and restart"
chmod +x "$T/bin/docker" "$T/bin/bash"
run() { (cd "$T/box" && PATH="$T/bin:$PATH" /bin/bash scripts/update.sh 2>&1) || true; }

fresh
out=$(run)
grep -q REEXEC <<<"$out" || fail "an ordinary update did not go on to the rebuild"
echo "1 ordinary update: goes on to the rebuild"

fresh
G -C "$T/box" remote set-url origin "$T/nowhere.git"
out=$(run)
grep -q "Could not reach the update server" <<<"$out" || fail "no clear message when the update server cannot be reached: $out"
grep -q REEXEC <<<"$out" && fail "it went on to rebuild although nothing was fetched"
echo "2 update server unreachable: stops, says so, restarts nothing"

fresh
G clone -q "$T/origin.git" "$T/pub"
(cd "$T/pub" && echo "# published change" >> docker-compose.yml && G commit -qam "next version" && G push -q origin HEAD)
echo "# hand fix on the server" >> "$T/box/docker-compose.yml"
out=$(run)
grep -q REEXEC <<<"$out" || fail "an update over a hand edit did not go on: $out"
patch=$(ls "$T/box/data/backup/"local-changes-*.patch 2>/dev/null | head -n1)
[ -n "$patch" ] && grep -q "hand fix on the server" "$patch" || fail "the hand edit was not saved before being replaced"
[ "$(tail -n1 "$T/box/docker-compose.yml")" = "# published change" ] || fail "the published version did not replace the hand edit"
grep -q "changed by hand" <<<"$out" || fail "the owner was not told about the hand edit"
echo "3 hand edit: saved to $(basename "$patch"), then replaced by the published version"

# Two-step sign-in: the proxy's reload fails twice, then works.
mkdir -p "$T/mfa/scripts" "$T/mfa/data/backup"
sed -n '1,/^mfa_sync$/p' "$REPO/scripts/host-requests.sh" > "$T/mfa/scripts/h.sh"
cat > "$T/bin/docker" <<'EOF'
#!/bin/sh
case "$*" in "ps --format {{.Names}}") echo agent-os-proxy;; *"nginx -t") exit 0;; *"nginx -s reload") [ -f "$RELOAD_OK" ];; esac
EOF
applied() { cat "$T/mfa/data/backup/mfa-applied" 2>/dev/null; }
sync() { (cd "$T/mfa" && RELOAD_OK="$T/reload-ok" PATH="$T/bin:$PATH" /bin/bash scripts/h.sh); }
echo on > "$T/mfa/data/backup/mfa-state"
sync; [ "$(applied)" = error ] || fail "two-step read '$(applied)' after a failed reload"
sync; [ "$(applied)" = error ] || fail "two-step read '$(applied)' on the next run though the proxy never reloaded"
touch "$T/reload-ok"
sync; [ "$(applied)" = on ] || fail "two-step did not read on after the reload worked"
echo off > "$T/mfa/data/backup/mfa-state"
sync; [ "$(applied)" = off ] || fail "two-step did not switch off"
echo "4 two-step sign-in: reads on only once the proxy has really loaded it"
echo "ALL OK"
