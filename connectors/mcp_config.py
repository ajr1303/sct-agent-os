"""Point Hermes at the Agent OS chat tools (connectors' MCP endpoint).

Run by scripts/sync-chat-tools.sh inside the connectors image with the Hermes
data dir mounted at /hermes. Adds/refreshes one `mcp_servers.agent_os` entry in
the default profile's config.yaml (all tools) and, for automation agents, in
their profile config (n8n tools only). Leaves every other key alone, keeps the
file's owner and mode, backs the file up once before the first change, and does
nothing when the entry is already correct.

It also switches off the engine's own "connections" tool in every profile. That
tool reports on a separate, hosted set of app connections that Agent OS does not
use, so an assistant asked "is Google connected?" could check there, see "not
connected", and tell the owner so while the app was connected and working on the
Connections page. Business apps have one road: the Agent OS tools.
"""
import ast
import os
import shutil
import sys

import yaml

HOME = "/hermes"
TOKEN = os.environ.get("CHAT_TOOLS_TOKEN", "").strip()
BASE = os.environ.get("CHAT_TOOLS_URL", "http://connectors:8000/mcp").rstrip("/")
EXTRA = [p.strip().lower() for p in os.environ.get("N8N_TOOLS_PROFILES", "").split(",") if p.strip()]


OFF = ("connections",)       # engine tool groups Agent OS replaces with its own

# When the engine flags a command as risky it asks a person and waits. In Agent OS nobody can
# answer: the Chat page does not show that question, and a task run has no one watching. The
# engine's default wait is five minutes, so each flagged command froze the assistant for five
# minutes and was then refused anyway. It is still refused, now within seconds. A wait someone
# set on purpose (anything other than the engine's default) is left alone.
APPROVAL_WAIT = 15
APPROVAL_ENGINE_DEFAULT = 300

# In a task run nobody is watching, so the engine refuses every Python script and every shell
# command it flags, whatever it is. Agents could not run their own scripts, and each refusal
# sent them to the owner with a question. AGENT_COMMANDS=run in .env lets those run in task
# runs. It is the owner's choice, so the default is ask. What run puts at risk is the engine's own data folder, the only thing its
# container can write to; scripts/engine-snapshot.sh keeps hourly copies of it. Still refused
# either way: the engine's short list of catastrophic commands, and any rule the owner wrote
# under approvals.deny.
AGENT_COMMANDS = (os.environ.get("AGENT_COMMANDS") or "ask").strip().lower()
UNATTENDED = "approve" if AGENT_COMMANDS in ("run", "allow", "approve", "on", "yes") else "deny"


def _names(v):
    """A config list that may have been stored as a list, a JSON-style string, or one name."""
    if isinstance(v, (list, tuple)):
        return [str(x) for x in v if str(x).strip()]
    if isinstance(v, str) and v.strip():
        if v.strip().startswith("["):
            try:
                return [str(x) for x in ast.literal_eval(v.strip())]
            except (ValueError, SyntaxError):
                return [v.strip()]
        return [x.strip() for x in v.split(",") if x.strip()]
    return []


def apply(path, url=None):
    """url=None: only switch the engine's connections tool off (a profile with no Agent OS tools entry)."""
    if not os.path.isfile(path):
        return "missing"
    with open(path, encoding="utf-8") as f:
        raw = f.read()
    try:
        cfg = yaml.safe_load(raw) or {}
    except Exception as e:
        return "skipped (could not parse: %s)" % str(e)[:80]
    if not isinstance(cfg, dict):
        return "skipped (unexpected format)"
    changed = False
    if url:
        servers = cfg.get("mcp_servers")
        if not isinstance(servers, dict):
            servers = {}
        want = {"url": url, "headers": {"Authorization": "Bearer " + TOKEN},
                "timeout": 60, "connect_timeout": 15}
        if servers.get("agent_os") != want:
            servers["agent_os"] = want
            cfg["mcp_servers"] = servers
            changed = True
    agent = cfg.get("agent") if isinstance(cfg.get("agent"), dict) else {}
    off = _names(agent.get("disabled_toolsets"))
    add = [n for n in OFF if n not in off]
    if add or not isinstance(agent.get("disabled_toolsets"), list):
        agent["disabled_toolsets"] = off + add
        cfg["agent"] = agent
        changed = True
    appr = cfg.get("approvals") if isinstance(cfg.get("approvals"), dict) else {}
    try:
        cur = int(appr.get("timeout", APPROVAL_ENGINE_DEFAULT))
    except (TypeError, ValueError):
        cur = APPROVAL_ENGINE_DEFAULT
    if cur == APPROVAL_ENGINE_DEFAULT:
        appr["timeout"] = APPROVAL_WAIT
        cfg["approvals"] = appr
        changed = True
    if appr.get("unattended_mode") != UNATTENDED:
        appr["unattended_mode"] = UNATTENDED
        cfg["approvals"] = appr
        changed = True
    if not changed:
        return "ok (unchanged)"
    st = os.stat(path)
    bak = path + ".pre-agent-os-tools"
    if not os.path.exists(bak):
        shutil.copy2(path, bak)
        os.chown(bak, st.st_uid, st.st_gid)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        yaml.safe_dump(cfg, f, sort_keys=False, default_flow_style=False, allow_unicode=True)
    os.chmod(tmp, st.st_mode & 0o777)
    os.chown(tmp, st.st_uid, st.st_gid)
    os.replace(tmp, path)
    return "updated"


def main():
    if not TOKEN:
        print("CHAT_TOOLS_TOKEN is not set; chat tools not configured.")
        return 1
    main_cfg = os.path.join(HOME, "config.yaml")
    if not os.path.isfile(main_cfg):
        # Fresh install before Hermes has written its config: start one.
        with open(main_cfg, "w", encoding="utf-8") as f:
            f.write("{}\n")
        ref = os.stat(HOME)
        os.chown(main_cfg, ref.st_uid, ref.st_gid)
        os.chmod(main_cfg, 0o600)
    print("chat (default profile): " + apply(main_cfg, BASE))
    pdir = os.path.join(HOME, "profiles")
    if os.path.isdir(pdir):
        for name in sorted(os.listdir(pdir)):
            low = name.lower()
            cfg_path = os.path.join(pdir, name, "config.yaml")
            if "automation" in low or "n8n" in low or low in EXTRA:
                print("agent profile %s: %s" % (name, apply(cfg_path, BASE + "/agent")))
            elif os.path.isfile(cfg_path):
                print("agent profile %s: %s" % (name, apply(cfg_path)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
