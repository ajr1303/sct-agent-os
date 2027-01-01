"""Starting a task again does not strand the tasks that were waiting on it.

From a real install: a stuck task was started fresh, which makes a new task and cancels the old
one. Three other tasks were waiting on the old one, and went on waiting on a cancelled task.
Checks:
  1 tasks waiting on the old task are moved to wait on the new one, keeping their other blockers,
    before the old task is cancelled; tasks waiting on something else are not touched,
  2 both ways the board can list what a task waits on are understood,
  3 a board that cannot list or update waiting tasks never stops the fresh start itself.

Run:  python3 tests/test_restart_keeps_waiters.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

OLD = {"id": "old-1", "identifier": "SUBA-10", "companyId": "co1", "title": "Rebuild the report", "description": "Do it.", "priority": "high", "assigneeAgentId": "ag1"}
def board(fail_list=False, fail_patch=False):
    log = []
    waiting = [{"id": "w1", "blockedByIssueIds": ["old-1"]}, {"id": "w2", "blockedByIssueIds": ["other", "old-1"]},
               {"id": "w3", "blockedBy": [{"id": "old-1"}, {"id": "x9"}]}, {"id": "w4", "blockedByIssueIds": ["other"]}, {"id": "w5"}]
    def get(path):
        if "/issues?status=blocked" in path:
            if fail_list:
                raise RuntimeError("board down")
            return {"issues": waiting}
        return dict(OLD)
    def send(method, path, body=None, **k):
        log.append((method, path.rsplit("/", 1)[-1], body))
        if method == "POST":
            return {"id": "new-1", "identifier": "SUBA-99"}
        if fail_patch and "blockedByIssueIds" in (body or {}):
            raise A.HTTPException(status_code=502, detail="no")
        return {}
    A._pc_get, A._pc_send = get, send
    return log

# 1 and 2
log = board()
assert A._restart_fresh("old-1") == "SUBA-99"
moves = {x[1]: x[2]["blockedByIssueIds"] for x in log if x[0] == "PATCH" and "blockedByIssueIds" in (x[2] or {})}
assert moves == {"w1": ["new-1"], "w2": ["new-1", "other"], "w3": ["new-1", "x9"]}, moves
order = [x[1] for x in log if x[0] == "PATCH"]
assert order[-1] == "old-1" and log[-1][2]["status"] == "cancelled", "the old task closes only after its waiters have moved"
print("1 tasks waiting on the old task now wait on the new one and keep their other blockers; others are untouched")
print("2 both forms of the board's waiting list are understood")

# 3
for kw in ({"fail_list": True}, {"fail_patch": True}):
    log = board(**kw)
    assert A._restart_fresh("old-1") == "SUBA-99" and log[-1][1] == "old-1" and log[-1][2]["status"] == "cancelled", kw
print("3 a board that cannot list or update waiting tasks never stops the fresh start")
print("ok")
