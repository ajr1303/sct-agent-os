"""The database must stay usable under the load a busy install puts on it.

Several computers report, pages poll and agents call tools at the same moment, each on its own
short connection. This runs writers and readers together, with some readers holding the database
for a while, and fails if anyone gets "database is locked". It also checks that the schema is
applied once per file, not on every open, and again after the file is replaced (a restore).

Run:  python3 tests/test_database_busy.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, threading, time, sqlite3
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

SECONDS = float(os.environ.get("BUSY_SECONDS", "6"))
errors, done = [], {"w": 0, "r": 0, "slow": 0}
stop = time.time() + SECONDS


def writer(n):
    i = 0
    while time.time() < stop:
        i += 1
        try:
            A._kv_set("busy-%d" % n, str(i))
            done["w"] += 1
        except sqlite3.OperationalError as e:
            errors.append("write: " + str(e))


def reader():
    while time.time() < stop:
        try:
            A._kv_get("busy-0")
            done["r"] += 1
        except sqlite3.OperationalError as e:
            errors.append("read: " + str(e))


def slow_reader():
    """A page building a long answer: it keeps reading from one connection for a while."""
    while time.time() < stop:
        try:
            with closing(A.get_db()) as con:
                cur = con.execute("SELECT k, v FROM kv")
                cur.fetchone()
                time.sleep(0.8)
                cur.fetchall()
            done["slow"] += 1
        except sqlite3.OperationalError as e:
            errors.append("slow read: " + str(e))


A._kv_set("busy-0", "0")
threads = [threading.Thread(target=writer, args=(n,)) for n in range(6)] + \
          [threading.Thread(target=reader) for _ in range(6)] + [threading.Thread(target=slow_reader) for _ in range(3)]
for t in threads:
    t.start()
for t in threads:
    t.join()
print("in %.0f s: %d writes, %d reads, %d long reads, %d errors" % (SECONDS, done["w"], done["r"], done["slow"], len(errors)))
if errors:
    print("  first:", errors[0])
assert not errors, "%d operations failed with the database busy" % len(errors)
assert done["w"] > 50 and done["r"] > 50

# The schema runs once per file ...
calls = {"n": 0}
real = A._db_schema


def counting(con):
    calls["n"] += 1
    return real(con)


A._db_schema = counting
for _ in range(50):
    A.get_db().close()
assert calls["n"] == 0, "the schema ran again on an ordinary open (%d times)" % calls["n"]
with closing(A.get_db()) as con:
    mode = con.execute("PRAGMA journal_mode").fetchone()[0]
print("schema runs on ordinary opens: 0 of 50 | journal mode:", mode)
assert mode == "wal"

# ... and again when the file is replaced under the running service, as a restore does.
keep = A._DB_KEEP.pop(A.DB_PATH, None)
if keep:
    keep.close()
sqlite3.connect(A.DB_PATH + ".new").close()        # an empty file stands in for the restored one
os.replace(A.DB_PATH + ".new", A.DB_PATH)          # put in place while the old one still exists: a different file for certain
for ext in ("-wal", "-shm"):
    if os.path.exists(A.DB_PATH + ext):
        os.remove(A.DB_PATH + ext)
with closing(A.get_db()) as con:
    assert con.execute("SELECT count(*) FROM sqlite_master WHERE name='mailboxes'").fetchone()[0] == 1
assert calls["n"] == 1
print("after the file is replaced: schema applied again, once")

# A read-only reader (a diagnostics tool) can open the database while the service runs.
ro = sqlite3.connect("file:%s?mode=ro" % A.DB_PATH, uri=True)
ro.execute("SELECT count(*) FROM kv").fetchone()
ro.close()
print("read-only reader: ok")
print("ALL OK")
