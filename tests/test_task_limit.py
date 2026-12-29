"""The hourly task limit is the owner's to set, starts at 100, and does not count split parts.

One counter covers every task created on the install. It was fixed at 20 an hour, which a team of
a dozen agents reaches in ordinary work; after that agents were told to stop.
Checks:
  1 with nothing chosen the limit is 100; the 101st task in an hour is refused with how long to
    wait and where the owner can raise it,
  2 the parts of a split task are created past the limit and do not use it up,
  3 the owner's choice is saved, applies at once, and only the listed values are accepted; the view
    reports the limit, the choices and how many were created in the last hour,
  4 a task older than an hour no longer counts,
  5 the Orchestration page has the control and sends the change.

Run:  python3 tests/test_task_limit.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, time
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
os.environ.pop("CHAT_TASKS_PER_HOUR", None)
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, '..', 'connectors'))
import app as A

made = []
A._pc_send = lambda method, path, body=None, **k: (made.append(body) or {"id": "i%d" % len(made), "identifier": "SUBA-%d" % len(made)})
A._tool_agents = lambda: ("co1", [])
A._pc_mode = lambda: "bundled"
AG = {"id": "ag1", "name": "Atlas"}
def new(part=False):
    return A._create_issue("co1", AG, "A task", "Do the thing.", "medium", part=part)

# 1
assert A.CHAT_TASKS_PER_HOUR == 100 and A._tasks_per_hour() == 100
for _ in range(100):
    new()
try:
    new(); raise SystemExit("the 101st task was created")
except A.ToolError as e:
    msg = str(e)
assert "100 tasks in the last hour" in msg and "in about 60 minutes" in msg and "Orchestration page" in msg and "Do not retry in a loop" in msg, msg
assert len(made) == 100
print("1 the limit starts at 100; past it the agent is told how long to wait and where the owner raises it")

# 2
for _ in range(A.SPLIT_MAX):
    new(part=True)
assert len(made) == 100 + A.SPLIT_MAX and A._tasks_this_hour() == 100
print("2 the parts of a split task are created past the limit and do not use it up")

# 3
v = A.run_limit_put(A.RunLimitIn(tasks_per_hour=200), _auth=True)
assert v["tasks_per_hour"] == 200 and v["tasks_default"] == 100 and v["tasks_choices"] == [20, 50, 100, 200, 500] and v["tasks_this_hour"] == 100, v
assert v["minutes"] == 30, "the run length is untouched"
new(); assert len(made) == 101 + A.SPLIT_MAX
for bad in (0, 19, 1000, -1):
    try:
        A.run_limit_put(A.RunLimitIn(tasks_per_hour=bad), _auth=True); raise SystemExit("accepted %r" % bad)
    except A.HTTPException as e:
        assert e.status_code == 400
try:
    A.run_limit_put(A.RunLimitIn(), _auth=True); raise SystemExit("an empty change was accepted")
except A.HTTPException as e:
    assert e.status_code == 400
A.run_limit_put(A.RunLimitIn(tasks_per_hour=20), _auth=True)
try:
    new(); raise SystemExit("lowering the limit did not apply at once")
except A.ToolError as e:
    assert "20 tasks in the last hour" in str(e)
A._kv_set("tasks_per_hour", "junk"); assert A._tasks_per_hour() == 100, "a broken saved value falls back"
print("3 the owner's choice is saved, applies at once, and only the listed values are accepted")

# 4
A.run_limit_put(A.RunLimitIn(tasks_per_hour=20), _auth=True)
A._task_times[:] = [time.time() - 3700] * 20
assert A._tasks_this_hour() == 0
new()
assert A._tasks_this_hour() == 1 and len(A._task_times) == 1
print("4 a task older than an hour no longer counts")

# 5
js = open(os.path.join(here, "..", "plugins", "suburban-orchestration", "dashboard", "dist", "index.js")).read()
assert "HOW MANY TASKS THE TEAM MAY CREATE IN AN HOUR" in js and 'JSON.stringify({ tasks_per_hour: n })' in js and "runLen.tasks_choices" in js
assert 'CHAT_TASKS_PER_HOUR: "${CHAT_TASKS_PER_HOUR:-100}"' in open(os.path.join(here, "..", "docker-compose.yml")).read()
print("5 the Orchestration page has the control and sends the change")
print("ok")
