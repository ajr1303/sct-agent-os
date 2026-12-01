#!/usr/bin/env bash
# Applies a change made on the Social page that needs the host: a platform's developer
# app keys, the public address, or closing new sign-ups. The dashboard leaves
# data/backup/social-request.json; host-requests.sh runs this within a minute. Keys go
# into .env as SOCIAL_<NAME> and Postiz is restarted to read them. Only the names listed
# here are accepted, and a value may not contain quotes, spaces or line breaks.
set -u
cd "$(dirname "$0")/.." || exit 0
REQ=data/backup/social-request.json
RES=data/backup/social-result.json
[ -f "$REQ" ] && [ -f .env ] || exit 0
own_keys() { grep -E '^SOCIAL_(DISCORD_BOT_TOKEN_ID|FACEBOOK_APP_ID|FACEBOOK_APP_SECRET)=' .env | sha256sum; }
bot_before=$(own_keys)
out=$(python3 - "$REQ" <<'PY'
import json, re, sys, os, tempfile
ALLOWED = {"X_API_KEY","X_API_SECRET","LINKEDIN_CLIENT_ID","LINKEDIN_CLIENT_SECRET","REDDIT_CLIENT_ID","REDDIT_CLIENT_SECRET",
           "THREADS_APP_ID","THREADS_APP_SECRET","FACEBOOK_APP_ID","FACEBOOK_APP_SECRET","YOUTUBE_CLIENT_ID","YOUTUBE_CLIENT_SECRET",
           "TIKTOK_CLIENT_ID","TIKTOK_CLIENT_SECRET","PINTEREST_CLIENT_ID","PINTEREST_CLIENT_SECRET","DISCORD_CLIENT_ID",
           "DISCORD_CLIENT_SECRET","DISCORD_BOT_TOKEN_ID"}
try:
    req = json.load(open(sys.argv[1]))
except Exception:
    print("bad"); sys.exit(0)
sets = {}
for k, v in (req.get("keys") or {}).items():
    if k in ALLOWED and isinstance(v, str) and re.fullmatch(r"[A-Za-z0-9._~:/+=@-]{0,300}", v):
        sets["SOCIAL_" + k] = v
url = req.get("public_url")
if isinstance(url, str) and re.fullmatch(r"https?://[A-Za-z0-9.-]+(:\d{1,5})?", url):
    sets["POSTIZ_PUBLIC_URL"] = url
    sets["POSTIZ_NOT_SECURED"] = "false" if url.startswith("https://") else "true"
if req.get("lock") is True:
    sets["POSTIZ_DISABLE_REGISTRATION"] = "true"
if not sets:
    print("nothing"); sys.exit(0)
lines = [l for l in open(".env").read().splitlines() if l.split("=", 1)[0] not in sets]
lines += ["%s=%s" % kv for kv in sets.items()]
fd, tmp = tempfile.mkstemp(dir=".")
os.write(fd, ("\n".join(lines) + "\n").encode()); os.close(fd)
os.chmod(tmp, os.stat(".env").st_mode & 0o777); os.replace(tmp, ".env")
print("ok")
PY
)
rm -f "$REQ"
sed -n 's/^POSTIZ_PUBLIC_URL=//p' .env | tail -n1 > data/backup/social-address.txt
ok=false; msg="That change could not be read. Try again."
if [ "$out" = ok ]; then
  if [ "$(sed -n 's/^SOCIAL_ENABLED=//p' .env | tail -n1)" != 1 ]; then
    ok=true; msg="Saved. It takes effect when social posting is switched on."
  elif docker compose --profile social up -d postiz >/dev/null 2>&1; then
    ok=true; msg="Saved. Social posting restarted to pick it up; give it two minutes."
    # Agent OS itself uses the Discord bot (to create channels), so it re-reads a changed token.
    if [ "$(own_keys)" != "$bot_before" ]; then
      docker compose up -d connectors >/dev/null 2>&1 || true
    fi
  else
    msg="Saved, but social posting did not restart. Run the update, or see the server logs."
  fi
elif [ "$out" = nothing ]; then
  msg="Nothing in that change could be used. Check the values for spaces or quotes."
fi
printf '{"ok": %s, "message": "%s", "at": "%s"}\n' "$ok" "$msg" "$(date -u +%FT%TZ)" > "$RES"
