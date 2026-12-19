"""A hire is one card, and the owner's Approve creates the agent.

Before this, the only hiring tool asked the lead agent for a recommendation. The owner approved
that recommendation and nothing created the agent, so every hire ended in an error message.

Checks, with the team board replaced by a stand-in:
  - proposing files exactly one card and creates nothing,
  - Approve creates the agent once, with the instructions from the card,
  - a second Approve, or one after Decline, creates nothing,
  - when the board refuses, the card stays open with the reason and can be approved again,
  - a name taken between the proposal and the Approve creates nothing and says why,
  - a model that cannot be set does not undo the hire or reopen the card,
  - bad proposals are refused in plain words (duplicate, placeholder, secret, too short, too many),
  - only the chat assistant and the lead agent may propose.

Run:  python3 tests/test_propose_agent.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A
from fastapi import HTTPException

TEAM = [{"id": "lead1", "name": "Morgan", "role": "ceo", "status": "idle"},
        {"id": "eng1", "name": "Riley", "role": "engineer", "status": "idle"},
        {"id": "old1", "name": "Sam", "role": "general", "status": "terminated"}]
CREATED, NOTES, PATCHES = [], [], []
BOARD = {"refuse": None, "model_fails": False}


def create_agent(a, _auth=None):
    if BOARD["refuse"]:
        raise HTTPException(status_code=400, detail=BOARD["refuse"])
    new = {"id": "new%d" % (len(CREATED) + 1), "name": a.name, "role": a.role, "status": "idle"}
    CREATED.append({"name": a.name, "role": a.role, "instructions": a.instructions})
    TEAM.append(new)
    return {"ok": True, "agent": {"id": new["id"], "name": a.name}}


def pc_send(method, path, body=None, what=""):
    (NOTES if path.endswith("/comments") else PATCHES).append((path, body))
    return {}


def model_set(aid, m, _auth=None):
    if BOARD["model_fails"]:
        raise HTTPException(status_code=400, detail="That machine did not list this model.")
    return {"ok": True}


A.create_agent, A._pc_send, A.team_model_set = create_agent, pc_send, model_set
A._tool_agents = lambda: ("co1", [x for x in TEAM])
A._pc_get = lambda path: {"id": "task1", "identifier": "SCT-9"}
A._require_bundled = lambda: None
A._task_writable = lambda: None

TEXT = ("You are the bookkeeper for a small services business. You report to Morgan. You own the monthly "
        "close, invoice follow-up and a weekly cash summary. You do not move money: payments are the owner's. "
        "Hand engineering needs to Riley. Done means the books match the bank and the summary is saved as a file.")
assert len(TEXT) >= 200


def propose(**kw):
    args = dict(name="Penny", role="cfo", summary="Keeps the books and chases unpaid invoices. Read-only on the bank.",
                instructions=TEXT)
    args.update(kw)
    return A.t_propose_agent(args)


def refused(**kw):
    try:
        propose(**kw)
    except A.ToolError as e:
        return str(e)
    raise AssertionError("was not refused: %r" % kw)


def cards():
    return [c for c in A._local_cards_more() if c["ref"][0] == "hire"]


def clear():
    with closing(A.get_db()) as con:
        con.execute("DELETE FROM agent_proposals")
        con.commit()


def fail(detail_has, rid, yes=True):
    try:
        A._hire_decide(rid, yes)
    except HTTPException as e:
        assert detail_has in str(e.detail), e.detail
        return e
    raise AssertionError("expected a refusal containing %r" % detail_has)


# 1. Proposing files one card and creates nothing.
out = propose(task="task1")
assert "Proposed Penny" in out, out
cs = cards()
assert len(cs) == 1 and cs[0]["title"] == "Add Penny to your team" and "Role: cfo." in cs[0]["summary"], cs
assert TEXT[:60] in cs[0]["summary"] and [b["id"] for b in cs[0]["buttons"]] == ["approve", "decline"]
assert "hire" in A._LOCAL_CARD_TYPES and not CREATED
assert "already proposed" in propose()                       # asking twice does not make a second card
assert len(cards()) == 1
rid = int(cs[0]["ref"][1])
print("1 proposing: one card, nothing created")

# 2. The board refuses: the card stays, with the reason, and can be approved again.
BOARD["refuse"] = "Paperclip could not create the agent: budget not set"
fail("budget not set", rid)
cs = cards()
assert len(cs) == 1 and "budget not set" in cs[0]["summary"] and not CREATED
BOARD["refuse"] = None
print("2 board refuses: card stays open with the reason")

# 3. Approve creates it once, as written, reporting to the lead; the task is told.
said = A._hire_decide(rid, True)
assert said.startswith("Created Penny."), said
assert len(CREATED) == 1 and CREATED[0] == {"name": "Penny", "role": "cfo", "instructions": TEXT}
assert not cards()
assert any(b == {"reportsTo": "lead1"} for _p, b in PATCHES), PATCHES
assert any("/issues/task1/comments" in p and "now on the team" in b["body"] for p, b in NOTES), NOTES
fail("no longer waiting", rid)                               # a second tap
fail("no longer waiting", rid, yes=False)
assert len(CREATED) == 1
print("3 approve: created once, a second tap creates nothing")

# 4. Decline creates nothing, and cannot be approved afterwards.
propose(name="Quinn", role="designer")
rid = int(cards()[0]["ref"][1])
assert A._hire_decide(rid, False).startswith("Declined")
fail("no longer waiting", rid)
assert len(CREATED) == 1 and not cards()
print("4 decline: nothing created")

# 5. The name is taken between the proposal and the Approve.
propose(name="Avery")
rid = int(cards()[0]["ref"][1])
TEAM.append({"id": "x9", "name": "avery", "role": "general", "status": "idle"})
fail("already on your team", rid)
assert len(CREATED) == 1 and len(cards()) == 1
A._hire_decide(rid, False)
print("5 name taken meanwhile: nothing created, reason shown")

# 6. The model cannot be set: the agent still exists and the card does not come back.
propose(name="Blake", provider="anthropic", model="some-model")
rid = int(cards()[0]["ref"][1])
BOARD["model_fails"] = True
said = A._hire_decide(rid, True)
assert "Created Blake." in said and "model was not changed" in said, said
assert len(CREATED) == 2 and not cards()
fail("no longer waiting", rid)
assert len(CREATED) == 2
BOARD["model_fails"] = False
print("6 model not set: hire stands, card closed")

# 7. A create that never reported back is offered again, and cannot make a duplicate.
propose(name="Casey")
rid = int(cards()[0]["ref"][1])
A._hire_set(rid, status="creating", decided_at="2020-01-01T00:00:00+00:00")
assert len(cards()) == 1 and "did not finish" in cards()[0]["summary"]
TEAM.append({"id": "c1", "name": "Casey", "role": "general", "status": "idle"})      # it had been created after all
fail("already on your team", rid)
assert len(CREATED) == 2
clear()
print("7 interrupted create: offered again, no duplicate")

# 8. Bad proposals are refused in plain words.
assert "already on the team" in refused(name="Riley")
propose(name="Sam")                                           # a terminated agent's name is free again
clear()
assert "placeholder" in refused(instructions=TEXT + " Work for [Company Name].")
assert "password, key or token" in refused(instructions=TEXT + " api_key: abcd1234efgh5678")
assert "200 to 12,000" in refused(instructions="Do the books.")
assert "summary" in refused(summary="Books.")
assert "name" in refused(name="x")
assert "not both" in refused(template_id="bookkeeping")
assert "no template" in refused(template_id="nope", instructions="")
assert "Proposed Tully" in propose(name="Tully", template_id="bookkeeping", instructions="", extra="We invoice monthly.", summary="")
clear()
for i in range(A.HIRE_PENDING_MAX):
    propose(name="Agent %d" % i)
assert "already waiting" in refused(name="One too many")
clear()
assert not CREATED[2:]
print("8 bad proposals: each refused with a plain reason")

# 9. Who may propose: the chat assistant and the lead agent only.
assert "Only the lead agent" in refused(name="Dana", agent_id="eng1")
assert "Proposed Dana" in propose(name="Dana", agent_id="lead1")
assert cards()[0]["agent"] == "Morgan"
clear()
assert "propose_agent" in A.MCP_TOOLS and "propose_agent" not in A._REMOTE_TOOL_NAMES
print("9 who may propose: chat and the lead agent")
print("ALL OK")
