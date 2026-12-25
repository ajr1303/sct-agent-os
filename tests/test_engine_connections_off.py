"""Business apps have one road. The engine ships its own "connections" tool, which reports on a
hosted set of connections Agent OS does not use; an assistant that checked there told the owner
Google was not connected while it was connected and in use. The settings sync switches that tool
off in every profile.

Checks, on real config files in a temp folder:
  - the main profile gets the Agent OS tools entry and the tool switched off,
  - an ordinary agent's profile gets the tool switched off and nothing else,
  - an automation agent's profile gets both,
  - what was already switched off (as a list, or as the text form the engine's own command
    writes) is kept, every other setting is untouched, and a second run changes nothing,
  - the chat assistant is told where to check.

Run:  python3 tests/test_engine_connections_off.py     (needs PyYAML)"""
import os, sys, tempfile, yaml
here = os.path.dirname(os.path.abspath(__file__))
d = tempfile.mkdtemp()
os.environ["CHAT_TOOLS_TOKEN"] = "tok-123"
sys.path.insert(0, os.path.join(here, "..", "connectors"))
import mcp_config as M
M.HOME = d
def put(rel, cfg):
    p = os.path.join(d, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f:
        yaml.safe_dump(cfg, f)
    return p
def get(rel):
    return yaml.safe_load(open(os.path.join(d, rel)))
put("config.yaml", {"model": {"default": "sonnet"}, "agent": {"max_turns": 40}})
put("profiles/plutus/config.yaml", {"model": {"default": "haiku"}, "agent": {"disabled_toolsets": ["browser"]}})
put("profiles/echo/config.yaml", {"agent": {"disabled_toolsets": "['tts', 'browser']"}, "mcp_servers": {"other": {"url": "http://x"}}})
put("profiles/atlas-automation-engineer/config.yaml", {"model": {"default": "sonnet"}})
os.makedirs(os.path.join(d, "profiles", "no-config-yet"))
assert M.main() == 0

c = get("config.yaml")
assert c["mcp_servers"]["agent_os"]["url"].endswith("/mcp") and c["agent"] == {"max_turns": 40, "disabled_toolsets": ["connections"]} and c["model"] == {"default": "sonnet"}
print("1 the main profile: Agent OS tools in, the engine's connections tool off, other settings kept")
c = get("profiles/plutus/config.yaml")
assert c == {"model": {"default": "haiku"}, "agent": {"disabled_toolsets": ["browser", "connections"]},
             "approvals": {"timeout": 15, "unattended_mode": "approve"}}, c     # the approval wait is covered by test_plan_used_up.py
c = get("profiles/echo/config.yaml")
assert c["agent"]["disabled_toolsets"] == ["tts", "browser", "connections"] and c["mcp_servers"] == {"other": {"url": "http://x"}}, c
print("2 ordinary agents: the tool is off, what was already off is kept (list or text form), nothing else added")
c = get("profiles/atlas-automation-engineer/config.yaml")
assert c["mcp_servers"]["agent_os"]["url"].endswith("/mcp/agent") and c["agent"]["disabled_toolsets"] == ["connections"]
assert not os.path.exists(os.path.join(d, "profiles", "no-config-yet", "config.yaml"))
print("3 an automation agent gets both; a profile with no settings file is left alone")
before = {r: open(os.path.join(d, r)).read() for r in ("config.yaml", "profiles/plutus/config.yaml", "profiles/echo/config.yaml")}
stamp = os.stat(os.path.join(d, "config.yaml")).st_mtime_ns
assert M.main() == 0 and M.apply(os.path.join(d, "config.yaml"), M.BASE) == "ok (unchanged)"
assert before == {r: open(os.path.join(d, r)).read() for r in before} and stamp == os.stat(os.path.join(d, "config.yaml")).st_mtime_ns
assert os.path.exists(os.path.join(d, "profiles/plutus/config.yaml.pre-agent-os-tools"))
print("4 a second run changes nothing; the first change left a backup of each file")
src = open(os.path.join(here, "..", "connectors", "app.py")).read()
assert "call connected_apps: it is the only source of truth" in src
print("5 the chat assistant is told that connected_apps is where to check")
print("ALL OK")
