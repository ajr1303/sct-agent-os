"""Parking a task to wait for others must not wake its own agent in a loop.

The team board wakes a task's agent on every new comment. wait_for_tasks used to post a comment
on every call, so an agent that correctly parked its task was woken seconds later, parked it
again, and was woken again, until the six-try limit stopped a task that had done nothing wrong
(seen live: three parts of one job halted within three minutes of being created).

Checks, with the board replaced by a stand-in that records what is written to it:
  - the first call parks the task and posts one note,
  - a second and third call for the same tasks write nothing at all,
  - if the board has taken the task out of "waiting" in between, it is put back without a new note,
  - waiting on an extra task is a real change and is noted once,
  - when everything waited for is finished, the agent is told to carry on.

Run:  python3 tests/test_wait_does_not_loop.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

BOARD = {
    "SCT-2": {"id": "i2", "identifier": "SCT-2", "status": "in_progress", "assigneeAgentId": "a1", "blockedBy": []},
    "SCT-1": {"id": "i1", "identifier": "SCT-1", "status": "in_progress", "assigneeAgentId": "a9"},
    "SCT-3": {"id": "i3", "identifier": "SCT-3", "status": "todo", "assigneeAgentId": "a9"},
}
BY_ID = {v["id"]: v for v in BOARD.values()}
WRITES = []
REMEMBERS_RELATIONS = {"on": True}       # whether the stand-in board reports what a task waits on


def pc_get(path):
    key = path.rsplit("/", 1)[1]
    row = BOARD.get(key) or BY_ID.get(key)
    if not row:
        raise RuntimeError("not found")
    return dict(row)


def pc_send(method, path, body=None, what=""):
    WRITES.append(dict(body or {}))
    row = BY_ID[path.rsplit("/", 1)[1]]
    if "status" in body:
        row["status"] = body["status"]
    if "blockedByIssueIds" in body and REMEMBERS_RELATIONS["on"]:
        row["blockedBy"] = [{"id": i, "identifier": BY_ID[i]["identifier"]} for i in body["blockedByIssueIds"]]
    return {}


A._pc_get, A._pc_send = pc_get, pc_send
A._require_bundled = lambda: None


def wait(*keys):
    return A.t_wait_for_tasks({"task": "SCT-2", "agent_id": "a1", "tasks": list(keys)})


def notes():
    return [w for w in WRITES if w.get("comment")]


# 1. First call parks it with one note.
out = wait("SCT-1")
assert "now waiting on SCT-1" in out, out
assert len(WRITES) == 1 and len(notes()) == 1 and BOARD["SCT-2"]["status"] == "blocked", WRITES
print("1 first call: parked, one note")

# 2. Woken again with nothing new: no write, no note, told to stop.
for _ in range(5):
    out = wait("SCT-1")
    assert "already waiting on SCT-1" in out and "Stop now" in out, out
assert len(WRITES) == 1 and len(notes()) == 1, WRITES
print("2 five more calls: nothing written, so nothing wakes the agent again")

# 3. The board moved the task out of "waiting" (as it may when a run starts): put it back, silently.
BOARD["SCT-2"]["status"] = "in_progress"
out = wait("SCT-1")
assert "already waiting" in out and BOARD["SCT-2"]["status"] == "blocked", (out, BOARD["SCT-2"])
assert len(WRITES) == 2 and len(notes()) == 1 and "comment" not in WRITES[-1], WRITES
print("3 status put back to waiting without a new note")

# 4. The same holds when the board does not report what a task waits on (we remember it ourselves).
REMEMBERS_RELATIONS["on"] = False
BOARD["SCT-2"]["blockedBy"] = []
before = len(WRITES)
out = wait("SCT-1")
assert "already waiting" in out and len(WRITES) == before and len(notes()) == 1, (out, WRITES)
REMEMBERS_RELATIONS["on"] = True
print("4 still silent when the board does not list what the task waits on")

# 5. Waiting on one more task is a real change: noted once, then silent again.
out = wait("SCT-1", "SCT-3")
assert "now waiting on SCT-1, SCT-3" in out and len(notes()) == 2, (out, WRITES)
n = len(WRITES)
wait("SCT-1", "SCT-3"); wait("SCT-3")
assert len(WRITES) == n and len(notes()) == 2, WRITES
print("5 a new task to wait for is noted once")

# 6. Everything waited for is finished: carry on, write nothing.
BOARD["SCT-1"]["status"] = "done"; BOARD["SCT-3"]["status"] = "cancelled"
n = len(WRITES)
out = wait("SCT-1", "SCT-3")
assert "all finished already" in out and len(WRITES) == n, out
print("6 all finished: told to carry on")
print("ALL OK")
