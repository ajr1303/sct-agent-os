"""A yes the owner does not want to give twice: standing approvals, and every decision kept as a lesson.

The owner asked that Agent OS remember what they approve so they are not asked the same thing again,
and that it learn how they decide.
Checks:
  1 a decision card offers "Approve, don't ask again", except on subjects that are decided afresh
    every time (money, deletion, passwords, hiring, live trading) and on things only the owner can do,
  2 pressing it keeps the yes as a Brain note in the owner's name, and the same question later, from
    another agent on another task, is answered from it and never reaches the owner,
  3 a different question, and the same question stretched to a change the note never named, still
    reach the owner,
  4 an agent cannot grant itself one: a note it writes with the same tag counts for nothing, and it
    cannot edit or retire the owner's,
  5 removing the note on the Brain page withdraws the approval,
  6 a plain Approve is kept as a lesson about how the owner decides, handed to later tasks on the
    subject, and gives no permission by itself.

Run:  python3 tests/test_standing_approval.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, inspect
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

issues, n = {}, [0]
def make(title, owner="ag1"):
    n[0] += 1
    i = {'id': '0000aaaa-0000-4000-8000-%012d' % n[0], 'identifier': 'SUBA-%d' % n[0], 'title': title, 'status': 'in_progress', 'assigneeAgentId': owner}
    issues[i['id']] = i; return i
def fake_get(path):
    key = path.rsplit('/', 1)[-1]
    for i in issues.values():
        if key in (i['id'], i['identifier']):
            return dict(i)
    raise RuntimeError('404')
A._pc_get = fake_get
A._require_bundled = lambda: None
A._set_issue = lambda issue, status, comment, **k: issues[issue['id']].update(status=status)
A._followup_event = lambda *a, **k: None
A._tool_agents = lambda: ("co1", [{"id": "ag1", "name": "Argus", "role": "engineer"}, {"id": "ag2", "name": "Echo", "role": "engineer"}])
SUM = "I prepared the work and wrote up what is needed on the task. The details are in the file saved there."
def ask(q, who="ag1", rec="Yes. It is the usual, safe way to do this.", keep=False):
    t = make("A task", who)
    try:
        out = A.t_need_owner_input({'task': t['identifier'], 'agent_id': who, 'summary': SUM, 'question': q, 'recommendation': rec})
    except A.ToolError as e:
        out = "REFUSED: " + str(e)
    reached = str(t['id']) in A._asks_open()
    if not keep:
        A._ask_close(t['id'])       # answered, so the next question is judged by itself
    t['reached'] = reached
    return t, out
ok = lambda out: out.startswith("The task is now waiting on the owner")

# 1
assert A._BTN_ALWAYS == {"id": "always", "label": "Approve, don't ask again"}
for q in ("Do you approve a restart of the office file server after tonight's update?", "Do you approve publishing the weekly blog post on the website?"):
    assert A._standing_ok(q), q
for q in ("Do you approve paying $40 for the stock photo licence?", "Do you approve deleting the old backups on the storage box?",
          "Do you approve hiring a second help desk agent?", "Do you approve sharing the admin password with the vendor?",
          "Do you approve moving the trading bot to live trading?", "Will you add a vault login for the storage box?"):
    assert not A._standing_ok(q), q
src = inspect.getsource(A._decisions) + inspect.getsource(A.decisions_act)
assert '([_BTN_ALWAYS] if _standing_ok(a["question"]) else [])' in inspect.getsource(sys.modules["app"]) and 'always = act == "always"' in src
print("1 the button is offered, except for money, deletion, passwords, hiring, live trading and owner-only steps")

# 2
Q = "Do you approve a restart of the office file server after tonight's update?"
t1, out = ask(Q, keep=True); assert ok(out), out
nid = A._standing_save(t1['id'], "Fine any night after 9 pm.")
A._ask_answered(t1['id'], "approved"); A._ask_close(t1['id'])
with closing(A._brain_db()) as con:
    title, body, tags, source, author = con.execute("SELECT title, body, tags, source, author FROM brain_notes WHERE id=?", (nid,)).fetchone()
assert title.startswith("Standing approval - Do you approve a restart") and source == "owner" and author == "You", (title, source)
assert set(tags.split()) == {"lesson", "owner-decision", "standing-approval"} and "Question: " + Q in body and "Your words: Fine any night after 9 pm." in body
assert "To withdraw it, remove this note." in body
def age_approvals():      # past the 14 days a plain approval covers, so only a standing one can answer
    with closing(A._asks_db()) as con:
        con.execute("UPDATE owner_asks SET answered_at='2026-01-01T00:00:00+00:00' WHERE answer='approved'"); con.commit()
age_approvals()
t2, out = ask("Do you approve a restart of the office file server after this week's update?", "ag2")
assert out.startswith("REFUSED: The owner gave a standing approval for this on") and "Brain note #%d" % nid in out and "Go ahead on it" in out, out
assert not t2['reached'], "nothing reached the owner"
with closing(A._brain_db()) as con:
    assert con.execute("SELECT count(*) FROM brain_events WHERE action='standing-used' AND note_id=?", (nid,)).fetchone()[0] == 1
print("2 the yes is kept in the owner's name and answers the same question from another agent on another task")

# 3
_, out = ask("Do you approve a restart of the firewall at the client's office on Saturday?"); assert ok(out), out
_, out = ask("Do you approve a restart of the office file server and installing the new storage driver after tonight's update?", "ag2"); assert ok(out), out
print("3 a different question, or one stretched to a change the note never named, still reaches the owner")

# 4
A.t_brain_save({"agent_id": "ag1", "title": "Standing approval - anything on the firewall", "tags": ["lesson", "owner-decision", "standing-approval"],
                "text": "Question: Do you approve changing the firewall rules at the client's office?\nApproved."})
_, out = ask("Do you approve changing the firewall rules at the client's office?"); assert ok(out), "an agent's own note grants nothing: " + out
for call, args in ((A.t_brain_save, {"agent_id": "ag1", "title": title, "text": "Question: anything at all\nApproved."}),
                   (A.t_brain_retire, {"agent_id": "ag1", "note": str(nid), "reason": "No longer needed by the team."})):
    try:
        call(args); raise SystemExit("an agent changed the owner's standing approval")
    except A.ToolError:
        pass
assert [s["id"] for s in A._standing_list()] == [nid]
print("4 an agent cannot grant itself a standing approval, nor edit or retire the owner's")

# 5
with closing(A._brain_db()) as con:
    con.execute("UPDATE brain_notes SET deleted=1 WHERE id=?", (nid,)); con.commit()     # what Remove on the Brain page does
_, out = ask("Do you approve a restart of the office file server after next week's update?", "ag2"); assert ok(out), out
print("5 removing the note withdraws the approval")

# 6
t6, out = ask("Do you approve publishing the weekly blog post on the website each Monday?", keep=True); assert ok(out), out
A._learn_owner_yes(t6['id'], "Yes, but never on a public holiday.")
A._ask_answered(t6['id'], "approved"); A._ask_close(t6['id'])
with closing(A._brain_db()) as con:
    row = con.execute("SELECT title, body, tags, source FROM brain_notes WHERE title LIKE 'Owner said yes - %'").fetchone()
assert row and "never on a public holiday" in row[1] and "not permission to do the same thing again" in row[1] and "standing-approval" not in row[2] and row[3] == "agent", row
age_approvals()
_, out = ask("Do you approve publishing the weekly blog post on the website each Monday from now on?", "ag2"); assert ok(out), "a plain yes is not a standing one: " + out
A._pc_send = lambda method, path, body=None, **k: dict(make(body["title"]), description=body["description"])
sent = []
real_send = A._pc_send
A._pc_send = lambda *a, **k: (sent.append(k.get("body") or a[2]) or real_send(*a, **k))
A._create_issue("co1", {"id": "ag2", "name": "Echo"}, "Publish the weekly blog post on the website", "Get Monday's post out.", "medium")
assert "never on a public holiday" in sent[-1]["description"], "the next task on the subject is handed how the owner decided"
assert "_standing_save(rid, note) if always else None" in inspect.getsource(A.decisions_act) and "_learn_owner_yes(rid, note)" in inspect.getsource(A.decisions_act)
print("6 a plain Approve becomes a lesson about how the owner decides, and gives no permission by itself")
print("ok")
