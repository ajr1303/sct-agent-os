"""A read that failed is reported as "could not check", never as "none", "off" or "not set up".

Each case below used to give the owner a confident wrong answer when a service was briefly
unreachable. Checked on the server side, where the answer is formed:
  - the stuck-agent watch and daily summary: n8n unreadable is known=False, not "not installed",
    and switching the watch on while n8n is unreadable is refused (it used to install a second copy),
  - Social: a saved key with the posting service down is "unreachable", not "not linked",
  - Usage: the team board down is "unknown", not "no AI provider",
  - Memory: an error from the memory service is an error, not "nothing yet",
  - Projects: a task missing from the open list is looked up; if the board does not answer it is "unknown".

Run:  python3 tests/test_unknown_is_not_empty.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A
import httpx
from fastapi import HTTPException


def status_error(code):
    req = httpx.Request("GET", "http://n8n/x")
    return httpx.HTTPStatusError(str(code), request=req, response=httpx.Response(code, request=req))


# 1. n8n: unreadable is not "not installed".
N8N = {"mode": "ok"}
A._n8n_conn = lambda: {"base_url": "http://n8n", "api_key": "k"}
A._pc_key = lambda: "k"
A._pc_mode = lambda: "bundled"
A._ssh_hosts = lambda: {}
A._kv_set("stuck_watch_workflow_id", "wf1")
A._kv_set("task_summary_workflow_id", "wf2")


def n8n_api(path, params=None):
    if N8N["mode"] == "down":
        raise httpx.ConnectError("refused")
    if N8N["mode"] == "500":
        raise status_error(500)
    if N8N["mode"] == "gone":
        raise status_error(404)
    return {"id": path.rsplit("/", 1)[1], "active": True}


A._n8n_api = n8n_api
s = A._watch_status()
assert s["installed"] and s["active"] and s["known"] is True, s
for mode in ("down", "500"):
    N8N["mode"] = mode
    s, t = A._watch_status(), A._summary_status()
    assert s["known"] is False and t["known"] is False, (mode, s, t)
    for fn in (A.stuck_watch_on, A.stuck_watch_off, A.task_summary_create):
        try:
            fn(_auth=True)
            raise AssertionError("%s went ahead with n8n %s" % (fn.__name__, mode))
        except HTTPException as e:
            assert e.status_code == 502 and "nothing was changed" in e.detail, e.detail
N8N["mode"] = "gone"
s = A._watch_status()
assert s["known"] is True and not s["installed"], s            # deleted inside n8n really is "not installed"
print("1 n8n unreadable: 'could not check', and nothing is switched on blind")

# 2. Social: a saved key with the service down is not "not linked".
A._soc_key = lambda: "a-saved-key-0123456789"
A._soc_up = lambda: False
A._meta_view = lambda: {"pages": []}
v = A._social_view()
assert v["has_key"] and v["unreachable"] and not v["linked"] and "not answering" in v["error"], v
A._soc_up = lambda: True


def postiz_down(*a, **k):
    raise A.ToolError("The social posting service is not answering. It may still be starting.")


A._postiz = postiz_down
v = A._social_view()
assert v["unreachable"] and "not answering" in v["error"], v


def postiz_refused(*a, **k):
    raise A.ToolError("The social posting service refused the saved key. Link it again on the Social page.")


A._postiz = postiz_refused
v = A._social_view()
assert not v["unreachable"] and not v["linked"], v              # a refused key really is "link it again"
A._soc_key = lambda: None
v = A._social_view()
assert not v["has_key"] and not v["unreachable"], v
print("2 social: service down is 'unreachable'; a refused or missing key is still 'not linked'")

# 3. Usage: the board down is "unknown".
A._agent_models = lambda: {"a1": {"provider": "anthropic", "model": "m"}}
A._pc_up = lambda: False
A._usage_row = lambda pid: None
u = A.usage_get(_auth=True)
assert u["providers"] == [] and "could not be read" in u.get("unknown", ""), u
A._agent_models = lambda: {}
u = A.usage_get(_auth=True)
assert "unknown" not in u, u                                   # nothing on record at all: that really is "none yet"
print("3 usage: board down is 'unknown', not 'no AI provider'")

# 4. Memory: an error answer is not an empty memory.
A._mem_conf = lambda: {"workspace": "w", "owner": "o", "assistant": "a"}
MEM = {"facts": 500}


def mem_call(method, path, body=None, params=None, ok=(200, 201, 204)):
    if path.endswith("/card"):
        return 200, {"peer_card": []}
    if path.endswith("/conclusions/list"):
        return MEM["facts"], ({"items": [], "total": 0} if MEM["facts"] == 200 else None)
    return 200, {"items": []}


A._mem_call = mem_call
m = A.memory_get(_auth=True)
assert m["available"] and m["facts"] == [] and "not an empty memory" in m.get("facts_error", ""), m
MEM["facts"] = 200
m = A.memory_get(_auth=True)
assert "facts_error" not in m, m
print("4 memory: an error from the service is reported, not shown as 'nothing yet'")

# 5. Projects: tasks not in the open list are looked up one by one.
with closing(A._proj_db()) as con:
    now = A._now().isoformat()
    cols = [r[1] for r in con.execute("PRAGMA table_info(projects)")]
    vals = {"name": "Website", "description": "", "instructions": "", "status": "active", "created_at": now, "updated_at": now}
    use = [c for c in cols if c in vals]
    con.execute("INSERT INTO projects(%s) VALUES(%s)" % (",".join(use), ",".join("?" * len(use))), [vals[c] for c in use])
    pid = con.execute("SELECT id FROM projects").fetchone()[0]
    for k in ("SCT-1", "SCT-2", "SCT-3"):
        con.execute("INSERT INTO project_tasks(project_id, task_key, title, added_at) VALUES(?,?,?,?)", (pid, k, "Task " + k, now))
    con.commit()
A.list_tasks = lambda agent="", _auth=None: {"tasks": [{"key": "SCT-1", "status": "in_progress", "agentName": "Riley", "title": "Task SCT-1"}]}


def pc_get(path):
    if path.endswith("/SCT-2"):
        return {"status": "done", "title": "Task SCT-2"}
    raise RuntimeError("board did not answer")


A._pc_get = pc_get
tasks = {t["key"]: t["status"] for t in A._proj_detail(pid)["tasks"]}
assert tasks == {"SCT-1": "in_progress", "SCT-2": "done", "SCT-3": "unknown"}, tasks
print("5 projects: finished shows as done, unreadable as unknown, never 'Not started'")
print("ALL OK")
