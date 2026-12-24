"""How long an agent may work in one go is the owner's setting, not the board's hidden default.

The team board cuts a run off after its adapter's timeoutSec, which defaults to ten minutes. Agent
OS never set it, so a big job stopped part-way and nobody could change that from the dashboard.
Checks:
  1 with nothing chosen the length is 30 minutes, and every agent on the board that still has the
    board's ten-minute default (or any other value) is brought to it; one already right is left alone,
  2 only this install's kind of agent is touched: not another adapter, not a terminated agent,
    and nothing at all when the board is read only,
  3 the owner's choice is validated, saved, applied to every agent straight away and reported,
  4 a board that refuses one agent does not stop the others, and that agent is tried again,
  5 a new hire starts with the chosen length,
  6 tasks tell the agent the real length to aim for and to save as it goes, and the note after a
    run that ran out of time says the conversation is still there.

Run:  python3 tests/test_run_length.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, inspect
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A
from fastapi import HTTPException

AGENTS = [
    {"id": "a1", "name": "Atlas", "adapterType": "hermes_gateway", "status": "idle", "adapterConfig": {"apiBaseUrl": "x", "instructions": "keep me"}},
    {"id": "a2", "name": "Oden", "adapterType": "hermes_gateway", "status": "running", "adapterConfig": {"timeoutSec": 1800}},
    {"id": "a3", "name": "Iris", "adapterType": "hermes_gateway", "status": "idle", "adapterConfig": {"timeoutSec": "900"}},
    {"id": "a4", "name": "Other", "adapterType": "claude_local", "status": "idle", "adapterConfig": {}},
    {"id": "a5", "name": "Gone", "adapterType": "hermes_gateway", "status": "terminated", "adapterConfig": {}},
]
sent, refuse, mode = [], set(), ["bundled"]
def pc_send(method, path, body=None, what=""):
    aid = path.rsplit("/", 1)[-1]
    if aid in refuse:
        raise HTTPException(status_code=502, detail="board busy")
    sent.append((method, path, body))
    for a in AGENTS:
        if a["id"] == aid:
            a["adapterConfig"].update(body["adapterConfig"])        # the board merges, as its PATCH route does
    return {}
A._pc_send = pc_send
A._pc_key = lambda: "key"
A._pc_mode = lambda: mode[0]
A._tool_agents = lambda: ("co1", AGENTS)

# 1
assert A._run_minutes() == 30 and A.RUN_MINUTES_DEFAULT == 30
changed = A._run_limit_sync(force=True)
assert changed == ["Atlas", "Iris"], changed
assert sent == [("PATCH", "/api/agents/a1", {"adapterConfig": {"timeoutSec": 1800}}), ("PATCH", "/api/agents/a3", {"adapterConfig": {"timeoutSec": 1800}})], sent
assert AGENTS[0]["adapterConfig"]["instructions"] == "keep me", "only the run length is sent, so nothing else can be overwritten"
sent.clear()
assert A._run_limit_sync(force=True) == [] and not sent, "nothing to do the second time"
assert A._run_limit_sync() == [], "and an unforced check within five minutes does not even ask the board"
print("1 the default is 30 minutes and every agent on the ten-minute default is brought to it, once")

# 2
assert AGENTS[3]["adapterConfig"] == {} and AGENTS[4]["adapterConfig"] == {}, "another adapter and a terminated agent are left alone"
mode[0] = "external"; A._kv_set("agent_run_minutes", "60")
assert A._run_limit_sync(force=True) == [] and not sent, "a read-only board is never written to"
try:
    A.run_limit_put(A.RunLimitIn(minutes=45), _auth=True); raise SystemExit("a read-only board accepted a change")
except HTTPException as e:
    assert "only reads the team board" in e.detail
assert A.run_limit_get(_auth=True)["read_only"] is True
mode[0] = "bundled"; A._kv_set("agent_run_minutes", "")
print("2 other kinds of agent, terminated agents and a read-only board are left alone")

# 3
for bad in (0, 7, 1000, -5):
    try:
        A.run_limit_put(A.RunLimitIn(minutes=bad), _auth=True); raise SystemExit("accepted %r" % bad)
    except HTTPException as e:
        assert e.status_code == 400 and "Choose one of" in e.detail
v = A.run_limit_put(A.RunLimitIn(minutes=60), _auth=True)
assert v["minutes"] == 60 and v["changed"] == ["Atlas", "Oden", "Iris"] and v["agents"] == 3 and 60 in v["choices"] and v["default"] == 30, v
assert all(a["adapterConfig"]["timeoutSec"] == 3600 for a in AGENTS[:3]) and A._run_minutes() == 60
assert A.run_limit_get(_auth=True)["minutes"] == 60
print("3 the owner's choice is checked, saved and applied to every agent straight away")

# 4
sent.clear(); refuse.add("a2")
v = A.run_limit_put(A.RunLimitIn(minutes=20), _auth=True)
assert v["changed"] == ["Atlas", "Iris"] and AGENTS[1]["adapterConfig"]["timeoutSec"] == 3600, v
refuse.clear()
assert A._run_limit_sync(force=True) == ["Oden"] and AGENTS[1]["adapterConfig"]["timeoutSec"] == 1200, "the one that was refused is done on the next pass"
# the board does not always send settings back: then the record of what was last written is used
bare = [{"id": "a1", "name": "Atlas", "adapterType": "hermes_gateway", "status": "idle"}]
A._tool_agents = lambda: ("co1", bare); sent.clear()
assert A._run_limit_sync(force=True) == [] and not sent, "already written at this length, so not written again"
A._kv_set("agent_run_minutes", "30")
assert A._run_limit_sync(force=True) == ["Atlas"] and sent[-1][2] == {"adapterConfig": {"timeoutSec": 1800}}
A._tool_agents = lambda: ("co1", AGENTS)
print("4 one refusal does not stop the rest, and it is retried; a board that hides settings is handled")

# 5
src = inspect.getsource(A)
i = src.index('"sessionKeyStrategy": "issue",')
assert '"timeoutSec": _run_minutes() * 60' in src[i:i + 200], "a new hire must start with the chosen run length"
print("5 a new hire starts with the chosen length")

# 6
made = []
A._pc_send = lambda method, path, body=None, what="": made.append(body) or {"id": "i1", "identifier": "T-1"}
A._business_for_task = lambda: ""
A._agent_host = lambda ac: ("", True)
A._kv_set("agent_run_minutes", "30")
A._create_issue_rec("co1", {"id": "a1", "adapterConfig": {}}, "Review the workflows", "Look at each one.", "medium")
A._create_issue_rec("co1", {"id": "a1", "adapterConfig": {}}, "Part 1 of 2: first half", "Workflows 1 to 28.", "medium", part=True)
A._create_issue_rec("co1", {"id": "a1", "adapterConfig": {}}, "Idea", "x", "medium", note="--- How to work this task ---\nThis takes a few minutes. Do not split it.")
whole, part, own = (b["description"] for b in made[-3:])
assert "one sitting of about 20 minutes" in whole and "save after each one" in whole and "split_task" in whole, whole
assert "about 20 minutes" in part and "save after each one" in part and "cannot be split again" in part, part
assert "This takes a few minutes" in own, "a task with its own note keeps its wording"
A._kv_set("agent_run_minutes", "90"); A._create_issue_rec("co1", {"id": "a1", "adapterConfig": {}}, "Big", "x", "medium")
assert "about 60 minutes" in made[-1]["description"]
assert "a run lasts %d minutes" in src and "Do not start over: your earlier work in this conversation" in src
assert A.RUN_BOARD_DEFAULT_SEC == 600
print("6 tasks name the real length to aim for and say to save as you go; the retry note says the conversation is still there")
print("ok")
