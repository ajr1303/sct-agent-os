"""One list for "waiting on you".

Every place that tells the owner how many things wait on them must give the same number for
the same data: the Overview strip and panel, the Orchestration stat, the Tasks cards, Live and
the spoken brief. This runs the real routes against a stand-in team board and fails if any two
disagree, if a closed task keeps its card, or if this server's own approvals (email, social,
automations, new computers) drop out when the board is down or was never set up.

Run:  python3 tests/test_waiting_count.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, json, datetime
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

now = A._now().isoformat()
B = {"key": None, "up": True, "issues": [], "attention": [], "fail": set()}     # the fake team board


def pc_get(path):
    if "attention?all" in path:
        if "attention" in B["fail"]:
            raise RuntimeError("board said no")
        return {"items": B["attention"]}
    if "/attention/summary" in path:
        return {"totalCount": 99}                       # the raw number pages must NOT show
    if "/agents" in path:
        return [{"id": "ag1", "name": "Lead", "role": "ceo", "status": "idle"}]
    if "issues?status=in_review,blocked" in path:
        if "waiting" in B["fail"]:
            raise RuntimeError("board said no")
        return {"issues": [i for i in B["issues"] if i["status"] in ("blocked", "in_review")]}
    if "/issues?" in path:
        st = path.split("status=")[1].split("&")[0].split(",")
        return {"issues": [i for i in B["issues"] if i["status"] in st]}
    if "/dashboard" in path or "/costs" in path:
        return {}
    return {}


def pc_send(method, path, body=None, what=""):
    if method == "PATCH" and "/api/issues/" in path:
        k = path.rsplit("/", 1)[1]
        for i in B["issues"]:
            if k in (i["id"], i["identifier"]):
                i["status"] = body["status"]
                return i
    return {}


A._pc_key = lambda: B["key"]
A._pc_up = lambda: B["up"]
A._pc_company_id = lambda: "c1"
A._pc_get = pc_get
A._pc_send = pc_send
A._pc_mode = lambda: "bundled"
A._agents_down = lambda: {}
A._agent_health = lambda: {}
A._watch_recent = lambda: False
A._team_triage = lambda a=None: False
A._summary_runs = lambda *a, **k: {"count": 0, "heavy": [], "has_cost": False, "cost": None, "tokens": 0, "ratio": None, "failed": 0}


def fresh():
    A._DEC_CACHE.clear()
    A._LIVE_CACHE.clear()


def surfaces():
    """The count as each page would get it."""
    fresh()
    ov = A.orchestration_overview()
    out = {"overview panel + Orchestration stat": (ov["owner"]["decisions"], ov["owner"]["checked"])}
    dec = A.decisions_get()
    out["Tasks cards"] = (dec["total"], dec["ok"])
    midnight = datetime.datetime.now().replace(hour=0, minute=0, second=0).timestamp()
    sm = A.orchestration_summary(since=midnight, until=midnight + 86400, label="today")
    out["Overview strip"] = (sm["numbers"].get("need_you"), sm["numbers"].get("need_checked"))
    w = A._waiting_public()
    out["Live + spoken brief"] = (w["count"], w["ok"])
    return out


def same(label, want_count, want_ok):
    got = surfaces()
    vals = set(got.values())
    print("%-52s %s" % (label, got if len(vals) > 1 else "all %d pages: %s" % (len(got), vals.pop())))
    assert set(got.values()) == {(want_count, want_ok)}, got


def q(sql, args=()):
    with closing(A.get_db()) as con:
        con.execute(sql, args)
        con.commit()


# A. No team board at all: this server's own approvals still count.
q("INSERT INTO mail_outbox(mailbox_id, mailbox, kind, to_addr, subject, body, agent, why, issue_key, status, created_at) "
  "VALUES(1,'Office','new','someone@example.com','Hello','Body','Lead','why','SCT-5','pending',?)", (now,))
q("INSERT INTO social_posts(text, accounts, status, agent, why, created_at) VALUES('A post','[]','pending','Writer','because',?)", (now,))
q("INSERT INTO social_changes(kind, payload, summary, agent, why, status, created_at) VALUES('x','{}','Change the bio','Writer','why','pending',?)", (now,))
q("INSERT INTO workflow_requests(workflow_id, workflow_name, summary, requested_by, status, created_at) VALUES('w1','Lead alert','Sends an alert','Builder','pending',?)", (now,))
q("INSERT INTO computers(name, token_hash, os, created_at, status) VALUES('FRONT-DESK','h1','windows',?, 'pending')", (now,))
same("A  no team board; 5 local approvals", 5, True)
kinds = sorted(c["tag"].split(" · ")[0] for c in A.decisions_get()["decisions"])
print("   card kinds:", kinds)
assert kinds == ["Automation", "Email", "New computer", "Social change", "Social post"]

# B. Board set up and readable, one question on a blocked task.
B["key"] = "k"
B["issues"] = [{"id": "i1", "identifier": "SCT-1", "title": "Pick a vendor", "status": "blocked", "assigneeAgentId": "ag1"},
               {"id": "i2", "identifier": "SCT-2", "title": "Waiting on Writer", "status": "blocked", "assigneeAgentId": "ag1"},
               {"id": "i5", "identifier": "SCT-5", "title": "Email the client", "status": "in_progress", "assigneeAgentId": "ag1"}]
with closing(A._asks_db()) as con:
    con.execute("INSERT INTO owner_asks(issue_id, key, agent_id, summary, question, recommendation, asked_at) VALUES('i1','SCT-1','ag1','s','Which?','A',?)", (now,))
    con.commit()
same("B  board up; +1 question on a blocked task", 6, True)
fresh()
rows = {t["key"]: t.get("waiting_on") for t in A.list_tasks()["tasks"]}
print("   row labels:", rows)
assert rows["SCT-1"] == "owner" and rows["SCT-2"] == "team"
assert rows["SCT-5"] == "owner", "a task waiting on an email approval is the owner's"

# C. The board cannot be read: nobody claims a clean count, rows do not guess.
B["fail"] = {"attention"}
same("C  board read fails: count is a floor, not checked", 6, False)
fresh()
rows = {t["key"]: t.get("waiting_on") for t in A.list_tasks()["tasks"]}
assert rows["SCT-2"] == "unknown" and rows["SCT-1"] == "owner", rows
B["fail"] = {"waiting"}
same("C2 waiting-task read fails: question is kept", 6, False)
B["fail"] = set()

# D. The owner closes the only task with a question, and nothing else is blocked.
B["issues"] = [i for i in B["issues"] if i["id"] != "i2"]
A.task_set_status("SCT-1", A.TaskStatus(status="done"))
same("D  the only waiting task is closed: its card goes", 5, True)

# E. Answering the new kinds from the card runs the page's own code.
A._n8n_send = lambda *a, **k: {}
ids = {c["tag"].split(" · ")[0]: c["id"] for c in A.decisions_get()["decisions"]}
print("   ", A.decisions_act(A.DecisionAct(id=ids["Automation"], action="approve"))["message"])
print("   ", A.decisions_act(A.DecisionAct(id=ids["New computer"], action="approve"))["message"])
print("   ", A.decisions_act(A.DecisionAct(id=ids["Social post"], action="decline"))["message"])
print("   ", A.decisions_act(A.DecisionAct(id=ids["Social change"], action="decline"))["message"])
with closing(A.get_db()) as con:
    st = [con.execute(s).fetchone()[0] for s in ("SELECT status FROM workflow_requests", "SELECT status FROM computers",
                                                 "SELECT status FROM social_posts", "SELECT status FROM social_changes")]
assert st == ["approved", "ok", "declined", "declined"], st
same("E  four answered from their cards", 1, True)

# F. Read-only (external) board: this server's own cards can still be answered here.
A._pc_mode = lambda: "external"
c = A.decisions_get()["decisions"][0]
assert c["can_act"] is True and c["tag"].startswith("Email")
A._pc_mode = lambda: "bundled"

# G. An email cut off mid-send comes back as failed; a send in progress is left alone.
old = (A._now() - datetime.timedelta(minutes=30)).isoformat()
q("UPDATE mail_outbox SET status='sending', decided_at=?", (now,))
fresh()
assert A.mail_outbox()["waiting"] == [] and A.decisions_get()["total"] == 0
q("UPDATE mail_outbox SET decided_at=?", (old,))
w = A.mail_outbox()["waiting"]
assert len(w) == 1 and w[0]["status"] == "failed", w
same("G  email cut off mid-send returns as failed", 1, True)

# H. Board switched off after being set up: local cards stay, and the count is not called complete.
B["up"] = False
same("H  board down: email card still there", 1, False)
print("ALL OK")
