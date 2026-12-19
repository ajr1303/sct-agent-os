"""The try limit can tell a system loop from a task that keeps failing.

Both are stopped at the same number of starts, because both would keep spending. But they are
different problems for the owner: a task started six times in three minutes was not failing at
its work, something was starting it over and over.

Checks, driving the same route the gateway calls before every run:
  - six quick starts are stopped and labelled a loop; six slow ones are stopped as "too many tries",
  - a slow start in the middle breaks a burst,
  - the list for the Tasks page says which is which,
  - after an update (a different version), tasks stopped by a loop are released by themselves,
    once; tasks stopped for too many tries are never released that way,
  - a task that loops again under the new version stays stopped (no release-and-loop cycle),
  - "release all" releases the loops and leaves the others,
  - a database made by an older version gets the new columns.

Run:  python3 tests/test_loop_aware_limit.py     (needs connectors/requirements.txt installed)"""
import os, sqlite3, sys, tempfile, datetime
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
DB = os.path.join(d, 'c.db')
# A run_budget table exactly as versions up to 0.102.3 made it, with one row in it.
with closing(sqlite3.connect(DB)) as con:
    con.execute("CREATE TABLE run_budget (session_key TEXT PRIMARY KEY, issue_key TEXT, attempts INTEGER NOT NULL DEFAULT 0, "
                "blocked INTEGER NOT NULL DEFAULT 0, first_at TEXT, last_at TEXT, blocked_at TEXT)")
    con.execute("INSERT INTO run_budget VALUES('s:issue:old1','old1',6,1,'2026-12-01T00:00:00+00:00','2026-12-01T00:05:00+00:00','2026-12-01T00:05:00+00:00')")
    con.commit()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=DB, AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

CLOCK = {"t": datetime.datetime(2026, 12, 19, 12, 0, 0, tzinfo=datetime.timezone.utc)}
VERSION = {"v": "1.0.0"}
A._now = lambda: CLOCK["t"]
A._tpl_version = lambda: VERSION["v"]
OPEN = {}
A._pc_key = lambda: "k"
A._pc_up = lambda: True
A._decisions = lambda fresh=False: {"issue_ids": []}
A._gw_issue = lambda iid: OPEN.get(iid)


class Req:
    method = "POST"

    def __init__(self, skey):
        self.headers = {"X-Gw-Method": "POST", "X-Gw-Uri": "/v1/runs", "X-Hermes-Session-Key": skey}


def start(issue, wait_s):
    CLOCK["t"] += datetime.timedelta(seconds=wait_s)
    OPEN.setdefault(issue, {"id": issue, "identifier": issue.upper(), "title": "Task " + issue, "status": "in_progress"})
    return A.gateway_authorize(Req("paperclip:company:c:agent:a:issue:" + issue)).status_code


def row(issue):
    with closing(A.get_db()) as con:
        r = con.execute("SELECT attempts, blocked, burst, cause, version FROM run_budget WHERE issue_key=?", (issue,)).fetchone()
    return r and dict(zip(("attempts", "blocked", "burst", "cause", "version"), r))


def listed():
    out = A.gateway_blocked(_auth=True)
    return {b["issue_key"]: b["cause"] for b in out["blocked"]}, out.get("auto_released")


# 0. An old database gets the new columns, and its row still reads as "too many tries".
assert row("old1") == {"attempts": 6, "blocked": 1, "burst": 0, "cause": None, "version": None}, row("old1")
OPEN["old1"] = {"id": "old1", "identifier": "OLD-1", "title": "Stopped under an old version", "status": "blocked"}
print("0 a database from an older version is upgraded in place")

# 1. Six quick starts, then the seventh is refused and labelled a loop.
codes = [start("loop1", 25) for _ in range(7)]
assert codes == [200] * 6 + [403], codes
assert row("loop1")["cause"] == "loop" and row("loop1")["version"] == "1.0.0", row("loop1")
print("1 six starts 25 s apart: stopped, labelled a system loop")

# 2. Six starts an hour apart: stopped, but as too many tries.
codes = [start("slow1", 3600) for _ in range(7)]
assert codes[-1] == 403 and row("slow1")["cause"] == "tries", (codes, row("slow1"))
print("2 six starts an hour apart: stopped as too many tries")

# 3. A pause breaks a burst: quick pairs with long pauses between them never reach four in a row.
for gap in (20, 5000, 20, 5000, 20, 5000, 20):
    last = start("mixed1", gap)
assert last == 403 and row("mixed1")["cause"] == "tries", row("mixed1")
# ... but four quick ones at the end are.
for gap in (5000, 5000, 20, 20, 20, 20, 20):
    last = start("mixed2", gap)
assert last == 403 and row("mixed2")["cause"] == "loop", row("mixed2")
print("3 a pause breaks a burst; four quick starts in a row make one")

# 4. The Tasks page is told which is which.
causes, freed = listed()
assert causes == {"loop1": "loop", "mixed2": "loop", "slow1": "tries", "mixed1": "tries", "old1": "tries"}, causes
assert freed is None, freed
print("4 the list says which were loops and which were tries")

# 5. After an update, the loops are released by themselves; the others are not.
VERSION["v"] = "1.0.1"
causes, freed = listed()
assert causes == {"slow1": "tries", "mixed1": "tries", "old1": "tries"}, causes
assert freed == {"n": 2, "version": "1.0.1"}, freed
assert row("loop1") is None and start("loop1", 600) == 200
print("5 after an update: 2 loop-stopped tasks released by themselves, the rest left for the owner")

# 6. It loops again under the new version: stopped, and NOT released again on this version.
for _ in range(7):
    last = start("loop1", 20)
assert last == 403 and row("loop1")["cause"] == "loop" and row("loop1")["version"] == "1.0.1", row("loop1")
causes, _f = listed(); causes2, _f = listed()
assert causes.get("loop1") == "loop" and causes2.get("loop1") == "loop", (causes, causes2)
print("6 looping again on the new version stays stopped: no release-and-loop cycle")

# 7. "Release all" takes the loops and leaves the others.
out = A.gateway_unblock(A.GwUnblock(cause="loop"), _auth=True)
assert out == {"ok": True, "released": 1}, out
causes, _f = listed()
assert causes == {"slow1": "tries", "mixed1": "tries", "old1": "tries"}, causes
A.gateway_unblock(A.GwUnblock(session_key="paperclip:company:c:agent:a:issue:slow1"), _auth=True)
assert "slow1" not in listed()[0]
print("7 release all: loops released, tasks stopped for tries left alone")
print("ALL OK")
