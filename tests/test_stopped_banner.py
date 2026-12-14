"""The "stopped after too many tries" banner on Tasks shows only what still needs the owner.

It lists a halted task only while that task is open and has no decision card of its own. Halted
runs of finished, cancelled or deleted tasks are dropped and forgotten, a failed read of the
board never deletes anything, and closing a task forgets its halted runs.

Run:  python3 tests/test_stopped_banner.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A
import httpx

ISSUES = {"open1": {"id": "open1", "identifier": "SCT-1", "title": "Build the weekly report", "status": "blocked"},
          "open2": {"id": "open2", "identifier": "SCT-2", "title": "Has a card already", "status": "blocked"},
          "done1": {"id": "done1", "identifier": "SCT-3", "title": "Finished long ago", "status": "done"},
          "canc1": {"id": "canc1", "identifier": "SCT-4", "title": "Cancelled", "status": "cancelled"}}
FAIL = {"on": False}


def pc_get(path):
    iid = path.rsplit("/", 1)[1]
    if FAIL["on"]:
        raise RuntimeError("board did not answer")
    if iid not in ISSUES:
        req = httpx.Request("GET", "http://board" + path)
        raise httpx.HTTPStatusError("404", request=req, response=httpx.Response(404, request=req))
    return ISSUES[iid]


A._pc_get = pc_get
A._pc_key = lambda: "k"
A._pc_up = lambda: True
A._pc_mode = lambda: "bundled"
A._decisions = lambda fresh=False: {"issue_ids": ["open2"]}
A._pc_send = lambda method, path, body=None, what="": dict(ISSUES[[k for k, v in ISSUES.items() if v["identifier"] == path.rsplit("/", 1)[1]][0]], status=body["status"])
A._ask_close = lambda iid: None

now = A._now().isoformat()


def seed():
    with closing(A.get_db()) as con:
        con.execute("DELETE FROM run_budget")
        for iid in list(ISSUES) + ["gone1"]:
            con.execute("INSERT INTO run_budget(session_key, issue_key, attempts, blocked, first_at, last_at, blocked_at) VALUES(?,?,?,?,?,?,?)",
                        ("paperclip:company:c:agent:a:issue:" + iid, iid, 6, 1, now, now, now))
        con.execute("INSERT INTO run_budget(session_key, issue_key, attempts, blocked, first_at, last_at) VALUES('s:issue:open9','open9',2,0,?,?)", (now, now))
        con.commit()
    A._GW_ISSUE_SEEN.clear()


def left():
    with closing(A.get_db()) as con:
        return sorted(r[0] for r in con.execute("SELECT issue_key FROM run_budget WHERE blocked=1"))


seed()
r = A.gateway_blocked()
print("shown:", [(b["key"], b["title"]) for b in r["blocked"]], "| with a card:", r["with_card"], "| kept on record:", left())
assert [(b["key"], b["title"]) for b in r["blocked"]] == [("SCT-1", "Build the weekly report")]
assert r["with_card"] == 1 and r["checked"] is True
assert left() == ["open1", "open2"], "finished, cancelled and deleted tasks are forgotten; open ones are kept"

seed()
FAIL["on"] = True
r = A.gateway_blocked()
assert r["blocked"] == [] and r["checked"] is False and len(left()) == 5, "a failed read must not delete anything"
print("board not answering: nothing shown, nothing deleted, checked =", r["checked"])
FAIL["on"] = False

seed()
A.task_set_status("SCT-1", A.TaskStatus(status="cancelled"))
assert "open1" not in left()
print("cancelling a task forgets its halted runs")

seed()
A.gateway_unblock(A.GwUnblock(session_key="paperclip:company:c:agent:a:issue:open1"))
assert A.gateway_blocked()["blocked"] == []
print("Release still works")
print("ALL OK")
