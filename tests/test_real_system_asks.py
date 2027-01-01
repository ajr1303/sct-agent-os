"""A question about changing a real machine reaches the owner, and the lead agent is never left with nowhere to go.

From a real install: 130 tasks sat blocked while the owner's queue was empty. Agents needed the owner
for work on real servers (installing tools with an admin login, a new maintenance window), but those
questions were refused as "operating decisions", so the agent wrote the question in a comment and
parked the task. Stuck tasks were then sent to the lead agent, whose own question was refused the same way.
Checks:
  1 questions about installing software, an admin login, a restart, a maintenance window, firewall or
    network settings on a real machine are accepted,
  2 an ordinary operating question is still refused, and the refusal now says not to park the task
    with the question in a comment,
  3 the lead agent's question is accepted even when it names none of the owner's subjects, up to a
    daily limit; another agent's same question is refused; a paused lead gets no such pass,
  4 the earlier rules still apply to the lead: leave to look is refused, and so is an ask that
    promises more asks.

Run:  python3 tests/test_real_system_asks.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile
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
TEAM = [{"id": "ceo1", "name": "Odin", "role": "ceo", "status": "idle"}, {"id": "ag1", "name": "Argus", "role": "engineer", "status": "idle"}]
A._tool_agents = lambda: ("co1", TEAM)
SUM = "I prepared the work and wrote up what is needed on the task. The details are in the file saved there."
def ask(q, who="ag1", rec="Yes. It is the safest way to finish this."):
    t = make("A task", who)
    try:
        out = A.t_need_owner_input({'task': t['identifier'], 'agent_id': who, 'summary': SUM, 'question': q, 'recommendation': rec})
    except A.ToolError as e:
        out = "REFUSED: " + str(e)
    A._ask_close(t['id'])
    return out
ok = lambda out: out.startswith("The task is now waiting on the owner")

# 1
for q in ("Do you approve installing the deployment tools on the virtual machine host?",
          "May I use the administrator session on the host to run the setup?",
          "Do you approve a restart of the file server tonight after the update?",
          "Which evening suits you for a new window to rebind the server's network cards?",
          "Do you approve changing the firewall rule that lets the cameras reach the recorder?",
          "Do you approve the DNS change for the mail server?",
          "Is a short outage of the office Wi-Fi acceptable on Saturday morning?"):
    out = ask(q); assert ok(out), (q, out)
print("1 questions about changing a real machine or network reach the owner")

# 2
out = ask("Should the weekly report use a table or a list for the numbers?")
assert out.startswith("REFUSED: That is an operating decision") and "Never leave the task blocked with the question written in a comment" in out \
    and "hand it to the lead agent with hand_off_task" in out and "a change to a real machine or network" in out, out
print("2 an ordinary operating question is still refused, and the agent is told not to park the task")

# 3
Q = "Three tasks in the backup chain are parked with nothing holding them. Should the chain be continued or closed?"
assert ask(Q).startswith("REFUSED: That is an operating decision"), "another agent gets no pass"
assert ok(ask(Q, "ceo1")), ask(Q, "ceo1")
used = 0
while ok(ask("Should chain number %d be continued or closed, given nothing is holding it?" % used, "ceo1")):
    used += 1
    assert used < 40
with A.closing(A._asks_db()) as con:
    total = con.execute("SELECT count(*) FROM owner_asks WHERE agent_id='ceo1'").fetchone()[0]
assert total == A.LEAD_ASKS_PER_DAY == 12, (total, used)
assert ok(ask("Do you approve a restart of the file server tonight?", "ceo1")), "past the limit the lead is held to the same rules as anyone, no stricter"
TEAM[0]["status"] = "paused"
with A.closing(A._asks_db()) as con:
    con.execute("DELETE FROM owner_asks"); con.commit()
assert ask(Q, "ceo1").startswith("REFUSED: That is an operating decision"), "a paused lead is not the lead"
TEAM[0]["status"] = "idle"
print("3 the lead agent's question goes through, up to 12 a day; nobody else gets the pass")

# 4
assert ask("May I continue with the read-only review of the parked tasks?", "ceo1").startswith("REFUSED: Do it; this does not need the owner")
assert ask("Do you approve closing the parked chain, with each reopening asked separately?", "ceo1").startswith("REFUSED: Ask once for the whole plan")
print("4 the lead is still told to just look, and to ask once for a whole plan")
print("ok")
