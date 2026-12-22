"""Changes that must not be able to destroy or take over something.

  1. Saving an agent with an empty instructions box does not erase its instructions, and both
     pages that edit an agent save through the same code.
  2. Observe-only mode (an external team board): every route that would change that board says no.
  3. A connected login keeps its saved secret when the secret box is left blank.
  4. The enrollment key alone cannot take over a computer that is alive, inherit its approval,
     or be locked out by junk requests.

Run:  python3 tests/test_data_safety.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, json, datetime
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A
from fastapi import HTTPException

MODE = {"v": "bundled"}
A._pc_mode = lambda: MODE["v"]
A._pc_key = lambda: "k"


def refused(fn, *a, **k):
    try:
        fn(*a, **k)
    except HTTPException as e:
        return e.status_code, str(e.detail)
    return None, ""


# ---- 1. instructions cannot be wiped --------------------------------------------------------
AG = {"inline": {"id": "a1", "name": "Writer", "role": "researcher", "adapterConfig": {"instructions": "Write the weekly post."}},
      "file": {"id": "a2", "name": "Lead", "role": "ceo", "adapterConfig": {}},
      "odd": {"id": "a3", "name": "Guest", "role": "night-watch", "adapterConfig": {"instructions": "Watch."}}}
FILES = {"a2": "Run the team. Never promise dates."}
sent = []


def pc_send(method, path, body=None, what=""):
    aid = path.split("/api/agents/")[1].split("/")[0]
    ag = next(a for a in AG.values() if a["id"] == aid)
    if method == "GET":
        return ag
    sent.append((method, path.split(aid, 1)[1], body))
    return {}


def pc_get(path):
    aid = path.split("/api/agents/")[1].split("/")[0]
    if path.endswith("/instructions-bundle"):
        return {"entryFile": "AGENTS.md", "files": [{"path": "AGENTS.md"}]} if aid in FILES else {}
    if "/instructions-bundle/file" in path:
        return {"content": FILES[aid], "contentHash": "h1"}
    return {}


A._pc_send, A._pc_get = pc_send, pc_get
A._agent_host = lambda ac: ("this server", False)

# the bug: the Orchestration form failed to load, so it sent {role, instructions: ""}
code, why = refused(A.update_agent, "a1", A.AgentUpdate(role="researcher", instructions=""))
assert code == 400 and "nothing was saved" in why and not sent, (code, why, sent)
code, why = refused(A.update_agent, "a2", A.AgentUpdate(instructions="   "))
assert code == 400 and not sent
print("1a empty instructions refused, nothing sent to the board")

A.update_agent("a2", A.AgentUpdate(instructions="Run the team. Never promise dates. Ask before spending."))
assert sent == [("PUT", "/instructions-bundle/file", {"path": "AGENTS.md", "content": "Run the team. Never promise dates. Ask before spending.", "baseHash": "h1"})], sent
print("1b an agent that keeps its instructions in a file is saved to that file, from either page")
sent.clear()
A.update_agent("a1", A.AgentUpdate(instructions="Write the weekly post and one short tip."))
assert sent[0][0] == "PATCH" and "Write the weekly post and one short tip." in sent[0][2]["adapterConfig"]["instructions"]
sent.clear()
A.update_agent("a3", A.AgentUpdate(role="night-watch", instructions="Watch."))        # nothing changed
assert not sent, sent
code, why = refused(A.update_agent, "a3", A.AgentUpdate(role="made-up"))
assert code == 400 and not sent
print("1c an unlisted role is left alone when unchanged, and an unknown one is refused, not turned into General")

# ---- 2. observe-only refuses every change ----------------------------------------------------
MODE["v"] = "external"
calls = {
    "create agent": lambda: A.create_agent(A.AgentCreate(name="X", instructions="y", role="general")),
    "delete agent": lambda: A.delete_agent("a1"),
    "edit agent (Orchestration)": lambda: A.update_agent("a1", A.AgentUpdate(instructions="new")),
    "edit agent (Team)": lambda: A.team_update("a1", A.TeamUpdate(title="t")),
    "pause agent": lambda: A.pause_agent("a1"),
    "resume agent": lambda: A.resume_agent("a1"),
    "invite an agent": lambda: A.invite_prompt(A.InvitePrompt()),
    "pause team": lambda: A.pause_company(),
    "resume team": lambda: A.resume_company(),
    "set spending limit": lambda: A.set_budget(A.BudgetSet(budget_cents=0)),
    "close a task": lambda: A.task_set_status("SCT-1", A.TaskStatus(status="done")),
}
for name, fn in calls.items():
    code, why = refused(fn)
    assert code == 400 and "read-only" in why, (name, code, why)
assert not sent, sent
print("2  observe-only: %d changing routes refused, nothing sent to the board" % len(calls))
MODE["v"] = "bundled"

# ---- 3. a blank secret keeps the saved one ---------------------------------------------------
BA = A.BA
app_id, spec = next((k, v) for k, v in BA.CATALOG.items() if not v.get("oauth") and any(f.get("secret") and not f.get("optional") for f in v["fields"]))
sec = next(f["key"] for f in spec["fields"] if f.get("secret") and not f.get("optional"))
first = {f["key"]: ("https://example.com" if "url" in f["key"] or "host" in f["key"] or "address" in f["key"] else "value-" + f["key"]) for f in spec["fields"]}
BA.prepare = lambda a, f: f
BA.test = lambda a, f: "tester"
A._app_n8n_sync = lambda *a, **k: (None, "")
A._apps_view = lambda: {}
A._devices_scan = lambda: None
A.apps_connect(app_id, A.AppConnect(fields=first))
again = dict(first)
again[sec] = ""                                   # "Leave blank to keep the saved one"
other = next((f["key"] for f in spec["fields"] if f["key"] != sec), None)
if other:
    again[other] = first[other] + "-changed"
A.apps_connect(app_id, A.AppConnect(fields=again))
saved = A._app_row(app_id)["fields"]
assert saved[sec] == first[sec], "the saved secret was lost"
assert not other or saved[other].endswith("-changed")
print("3  %s: blank secret kept the saved one, the other change was saved" % spec["label"])

# ---- 4. enrollment ----------------------------------------------------------------------------
class Req:
    def __init__(self, key):
        self.headers = {"authorization": "Bearer " + key}


KEY = "k" * 30
A._kv_set("computer_enroll", json.dumps({"hash": A._tok_hash(KEY), "approve": True}))
for _ in range(400):                              # junk from the internet
    assert refused(A.computers_enroll, A.EnrollReq(host="X", os="linux"), Req("wrong"))[0] == 403
tok1 = A.computers_enroll(A.EnrollReq(host="FRONT-DESK", os="windows"), Req(KEY))["token"]
print("4a 400 wrong-key requests did not lock a real enrollment out")


def row():
    with closing(A.get_db()) as con:
        return con.execute("SELECT status, token_hash, last_seen FROM computers WHERE name='FRONT-DESK'").fetchone()


with closing(A.get_db()) as con:                  # the owner approves it, and it reports
    con.execute("UPDATE computers SET status='ok', last_seen=? WHERE name='FRONT-DESK'", (A._now().isoformat(),))
    con.commit()
code, why = refused(A.computers_enroll, A.EnrollReq(host="front-desk", os="windows"), Req(KEY))
assert code == 409 and "already reporting" in why and row()[1] == A._tok_hash(tok1), (code, why)
print("4b a computer that is alive cannot be taken over by name: its token is unchanged")
with closing(A.get_db()) as con:                  # it has been off for a day: setting it up again is allowed ...
    con.execute("UPDATE computers SET last_seen=? WHERE name='FRONT-DESK'", ((A._now() - datetime.timedelta(days=1)).isoformat(),))
    con.commit()
tok2 = A.computers_enroll(A.EnrollReq(host="FRONT-DESK", os="windows"), Req(KEY))["token"]
st = row()
assert tok2 != tok1 and st[1] == A._tok_hash(tok2) and st[0] == "pending", st
print("4c ... but it waits for the owner's approval again instead of inheriting the old one")
print("ALL OK")
