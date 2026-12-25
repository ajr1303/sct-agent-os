"""A used-up AI plan is named for what it is, Chat can say why an agent stopped, and a command
nobody can approve is refused in seconds, not after five minutes.

From a real morning: an agent on a subscription plan got "HTTP 429: The usage limit has been
reached" for hours. Agent OS called it "busy or rate-limited" and retried it like a hiccup; the
chat assistant, asked why work kept stopping, guessed. Separately, each server command the engine
flagged in Chat waited five minutes for an approval the Chat page cannot show.
Checks:
  1 the real error text is read as a used-up plan, with advice that fits; a brief rate limit, an
    overloaded provider, a rejected key and no credit keep their own names,
  2 a used-up plan is retried on a slow clock (30, 60, 120 minutes), not within minutes,
  3 list_agents tells the assistant which agents cannot work, why, and what fixes it, and says
    nothing extra about healthy agents,
  4 the settings sync shortens the engine's five-minute approval wait in every profile, leaves a
    wait someone chose alone, keeps every other setting, and changes nothing on a second run,
  5 the assistant is told a flagged command is refused here and not to route around it.

Run:  python3 tests/test_plan_used_up.py     (needs connectors/requirements.txt installed)"""
import os, sys, json, tempfile, inspect, yaml
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d, CHAT_TOOLS_TOKEN='tok-123')
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, '..', 'connectors'))
import app as A
import mcp_config as M

# 1
A._pc_get = lambda path: {"runs": []}
def cause(text):
    return A._err_diagnose({"id": "a1", "errorReason": text}, "co1")
REAL = "HTTP 429: The usage limit has been reached HTTP 429: The usage limit has been reached hermes_gateway_run_failed"
c = cause(REAL)
assert c["id"] == "plan" and "allowance is used up" in c["plain"] and c["owner"] is False, c
for text in ("Error code: 429 - {'error': {'type': 'usage_limit_reached', 'resets_in_seconds': 13711}}",
             "You've hit your usage limit. Your limit resets at 3pm.", "Rate limited. Resets in ~3h 48m."):
    assert cause(text)["id"] == "plan", text
for text, want in (("HTTP 429: Rate limit exceeded, please try again later", "limit"), ("529 overloaded_error", "limit"),
                   ("too many requests", "limit"), ("HTTP 401: invalid api key", "auth"),
                   ("Your credit balance is too low", "credit"), ("Hermes gateway run timed out after 1800s", "timeout"),
                   ("exceeded your current quota, please check your plan and billing details", "credit")):
    assert cause(text)["id"] == want, (text, cause(text)["id"])
fix = A._ERR_FIX_REPEAT["plan"]
assert "tries it again by itself" in fix and "Change model" in fix
down = A._down_cause({"errors": [REAL.lower()] * 3, "windows": []})
assert down["cause"] == "plan" and "allowance is used up" in down["why"] and "Change model" in down["fix"] and down["owner"] is False, down
print("1 the real error is read as a used-up plan; other failures keep their own names")

# 2
src = inspect.getsource(A.stuck_watch_run)
assert 'if d["id"] == "plan":' in src and "(30, 60, 120)" in src
print("2 a used-up plan is retried on a slow clock")

# 3
AG = [{"id": "atlas", "name": "Atlas", "role": "engineer", "status": "error", "title": "Automation Engineer"},
      {"id": "oden", "name": "Oden", "role": "ceo", "status": "idle", "title": "Chief Executive"},
      {"id": "navi", "name": "Navi", "role": "engineer", "status": "error"},
      {"id": "geo", "name": "George", "role": "engineer", "status": "paused"}]
A._tool_agents = lambda: ("co1", AG)
A._kv_set("agent_down", json.dumps({"atlas": dict(down, name="Atlas", streak=5), "geo": {"why": "x", "paused": True}}))
A._kv_set("agent_health", json.dumps({"navi": {"state": "retrying", "why": "it ran out of time on a job that was too big", "fix": "Split it."},
                                       "oden": {"state": "ok", "why": "old news"}}))
out = A.t_list_agents({})
rows = {l.split(" | ")[0][2:]: l for l in out.split("\n")}
assert "CANNOT WORK RIGHT NOW: its AI plan's allowance is used up until the plan resets (5 runs in a row did not finish)." in rows["Atlas"] and "Change model" in rows["Atlas"], rows["Atlas"]
assert "CANNOT WORK RIGHT NOW: it ran out of time on a job that was too big. Split it." in rows["Navi"]
assert "CANNOT WORK" not in rows["Oden"] and "CANNOT WORK" not in rows["George"], "a healthy agent and one the owner paused get no warning"
desc = A.MCP_TOOLS["list_agents"][2]
assert "why work stopped" in desc and "Do not guess a cause" in desc
A._kv_set("agent_down", "not json"); A._kv_set("agent_health", "[]")
assert "CANNOT WORK" not in A.t_list_agents({}), "broken records never break the list"
print("3 the assistant is told which agents cannot work, why, and what fixes it")

# 4
M.HOME = d
def put(rel, cfg):
    p = os.path.join(d, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    yaml.safe_dump(cfg, open(p, "w")); return p
get = lambda rel: yaml.safe_load(open(os.path.join(d, rel)))
put("config.yaml", {"model": {"default": "sonnet"}, "approvals": {"mode": "manual", "deny": ["rm -rf /"]}})
put("profiles/atlas-automation/config.yaml", {"model": {"default": "gpt"}})
put("profiles/plutus/config.yaml", {"approvals": {"timeout": 300}})
put("profiles/echo/config.yaml", {"approvals": {"timeout": 60}})
put("profiles/iris/config.yaml", {"approvals": {"timeout": 900, "mode": "smart"}})
assert M.main() == 0
main = get("config.yaml")
assert main["approvals"] == {"mode": "manual", "deny": ["rm -rf /"], "timeout": 15, "unattended_mode": "approve"} and main["model"] == {"default": "sonnet"}, main
assert get("profiles/atlas-automation/config.yaml")["approvals"] == {"timeout": 15, "unattended_mode": "approve"}
assert get("profiles/plutus/config.yaml")["approvals"]["timeout"] == 15, "the engine's own default, written out, is shortened too"
assert get("profiles/echo/config.yaml")["approvals"]["timeout"] == 60 and get("profiles/iris/config.yaml")["approvals"] == {"timeout": 900, "mode": "smart", "unattended_mode": "approve"}
before = {r: open(os.path.join(d, r)).read() for r in ("config.yaml", "profiles/plutus/config.yaml", "profiles/echo/config.yaml")}
assert M.main() == 0 and before == {r: open(os.path.join(d, r)).read() for r in before}, "a second run changes nothing"
assert M.APPROVAL_WAIT == 15 and M.APPROVAL_ENGINE_DEFAULT == 300
print("4 the five-minute approval wait becomes 15 seconds in every profile; a chosen wait and every other setting are kept")

# 5
full = inspect.getsource(A)
assert "refused in this chat within seconds" in full and "do not retry it or try" in full
print("5 the assistant is told a flagged command is refused here and not to route around it")
print("ok")
