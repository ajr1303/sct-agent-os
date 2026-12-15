#!/usr/bin/env bash
# Social posting (Postiz): make sure its settings exist and its services are running.
# Called by install.sh and update.sh, and safe to run by hand. It never fails the caller:
# a problem here leaves the rest of Agent OS untouched and is shown on the Social page.
#
#   ./scripts/social-setup.sh          settings + start
#   ./scripts/social-setup.sh off      stop it and keep it off (data is kept)
#   ./scripts/social-setup.sh on       turn it back on
#   ./scripts/social-setup.sh upgrade  move to the newest published version of the social software
set -u
cd "$(dirname "$0")/.." || exit 0
[ -f .env ] || exit 0
STATE=data/backup/social-state.json
mkdir -p data/backup

setkv() {  # replace every existing KEY= line with one new one
  local tmp; tmp=$(mktemp)
  grep -v "^$1=" .env > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > .env; rm -f "$tmp"
}
getkv() { sed -n "s/^$1=//p" .env | tail -n1; }
say() { printf '{"state": "%s", "note": "%s", "at": "%s"}\n' "$1" "$2" "$(date -u +%FT%TZ)" > "$STATE"; echo "  social: $2"; }

case "${1:-}" in
  off) setkv SOCIAL_ENABLED 0
       docker compose --profile social stop postiz postiz-db postiz-redis temporal temporal-db temporal-es >/dev/null 2>&1 || true
       say off "Social posting is switched off on this server."; exit 0;;
  on)  setkv SOCIAL_ENABLED 1;;
esac

grep -q '^POSTIZ_JWT_SECRET=' .env || echo "POSTIZ_JWT_SECRET=$(openssl rand -hex 32)" >> .env
grep -q '^POSTIZ_DB_PASSWORD=' .env || echo "POSTIZ_DB_PASSWORD=$(openssl rand -hex 16)" >> .env
if ! grep -q '^POSTIZ_PUBLIC_URL=' .env; then
  ip=$(hostname -I 2>/dev/null | awk '{print $1}'); echo "POSTIZ_PUBLIC_URL=http://${ip:-localhost}:4007" >> .env
fi
case "$(getkv POSTIZ_PUBLIC_URL)" in https://*) setkv POSTIZ_NOT_SECURED false;; *) setkv POSTIZ_NOT_SECURED true;; esac
# The Social page reads the address from here, so it is right without restarting the dashboard.
getkv POSTIZ_PUBLIC_URL > data/backup/social-address.txt

# First time: on when the server has the memory for it (about 3 GB more), otherwise off
# with a plain note. The owner's own choice (on/off above) is never overridden.
if ! grep -q '^SOCIAL_ENABLED=' .env; then
  ram=$(awk '/MemTotal/{print $2}' /proc/meminfo 2>/dev/null || echo 0)
  if [ "${ram:-0}" -ge 9500000 ]; then echo "SOCIAL_ENABLED=1" >> .env; else echo "SOCIAL_ENABLED=0" >> .env
    say small "This server has about $((ram/1024/1024)) GB of memory. Social posting needs about 3 GB more than the rest of Agent OS, so it is off. On a server with 12 GB or more, run: sudo ./scripts/social-setup.sh on"; exit 0
  fi
fi
[ "$(getkv SOCIAL_ENABLED)" = 1 ] || { [ -f "$STATE" ] || say off "Social posting is switched off on this server."; exit 0; }

# Keep the version of the social software this server already runs. Its image has no version
# number we can name, so "latest" meant every update could bring in whatever was published
# that day, untested with Agent OS. The exact image in use is written to .env once; after that
# it only changes on purpose:  ./scripts/social-setup.sh upgrade
pin_postiz() {
  local img ref
  [ -z "$(getkv POSTIZ_IMAGE)" ] || return 0
  img=$(docker inspect -f '{{.Image}}' agent-os-postiz 2>/dev/null) || return 0
  ref=$(docker image inspect -f '{{range .RepoDigests}}{{println .}}{{end}}' "$img" 2>/dev/null | grep 'postiz-app@sha256:' | head -n1)
  [ -n "$ref" ] || return 0
  setkv POSTIZ_IMAGE "$ref"
  echo "  social: staying on the version in use ($(printf '%s' "$ref" | sed 's/.*@sha256:\(.\{12\}\).*/\1/')). To move to the newest: ./scripts/social-setup.sh upgrade"
}
if [ "${1:-}" = upgrade ]; then
  grep -v '^POSTIZ_IMAGE=' .env > .env.tmp && cat .env.tmp > .env; rm -f .env.tmp
  echo "  social: moving to the newest published version"
else
  pin_postiz
fi

say starting "Starting. The first start downloads about 2 GB and takes several minutes."
if ! docker compose --profile social pull -q postiz postiz-db postiz-redis temporal temporal-db temporal-es 2>/dev/null; then
  docker image inspect "$(docker compose --profile social config --images 2>/dev/null | grep postiz-app | head -n1)" >/dev/null 2>&1 \
    || { say failed "The social posting software could not be downloaded. Check this server's internet connection; the next update tries again."; exit 0; }
fi
if docker compose --profile social up -d postiz >/dev/null 2>&1; then
  pin_postiz      # a first install, or an upgrade just now: stay on what was just started
  say running "Running."
else
  say failed "The social posting services did not start. On the server, see: docker compose --profile social logs --tail 80 postiz temporal"
fi
exit 0
