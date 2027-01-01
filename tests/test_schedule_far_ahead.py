"""A social post can be dated a year ahead; changes to real systems still cannot.

From a real install: the owner asked for a post on every holiday of the year and was told posts
could not be dated more than 14 days out, with at most 40 drafts waiting.
Checks:
  1 a draft dated 300 days ahead is accepted; 401 days and the past are refused,
  2 the owner can move a waiting draft to a date months ahead,
  3 an action on a connected app is still held to 14 days,
  4 100 drafts may wait at once and the 101st is refused,
  5 the calendar asks the posting service for the whole span, and agents are told the new limits.

Run:  python3 tests/test_schedule_far_ahead.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, datetime, inspect
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

A._soc_accounts = lambda fresh=False: [{"id": "li", "name": "Biz", "platform": "linkedin", "handle": "biz"}]
A._social_view = lambda message=None: {"message": message}
ahead = lambda days: (A._now() + datetime.timedelta(days=days)).isoformat()
def new(when, text="Happy holiday from the team"):
    try:
        return A._soc_new(text, ["li"], when, "", "Erato", "holiday calendar", {})
    except A.ToolError as e:
        return "REFUSED: " + str(e)

# 1
far = new(ahead(300)); assert isinstance(far, int), far
assert A._soc_drafts("id=?", (far,))[0]["run_at"][:10] == ahead(300)[:10]
assert new(ahead(401)) == "REFUSED: when must be within the next 400 days."
assert new(ahead(-1)) == "REFUSED: when is in the past."
print("1 a post dated 300 days ahead is accepted; beyond 400 days and the past are refused")

# 2
assert A.social_draft_edit(far, A.SocialDecide(when=ahead(180)), _auth=True)["message"].startswith("Saved")
assert A._soc_drafts("id=?", (far,))[0]["run_at"][:10] == ahead(180)[:10]
try:
    A.social_draft_edit(far, A.SocialDecide(when=ahead(500)), _auth=True); raise SystemExit("accepted 500 days")
except A.HTTPException as e:
    assert e.status_code == 400 and "400 days" in e.detail
print("2 the owner can move a waiting draft months ahead")

# 3
assert A._when(ahead(10)) is not None
try:
    A._when(ahead(20)); raise SystemExit("an app action 20 days out was accepted")
except A.ToolError as e:
    assert str(e) == "when must be within the next 14 days."
assert "_when(a.get(\"when\"))" in inspect.getsource(A.t_propose_action)
print("3 a change to a connected app is still held to 14 days")

# 4
assert A.SOC_PENDING_MAX == 100
for i in range(100 - len(A._soc_drafts("status=?", ("pending",)))):
    r = new(ahead(20 + i), "Holiday post number %d" % i); assert isinstance(r, int), r
try:
    A.t_draft_social_post({"text": "One too many", "accounts": ["li"], "why": "holiday calendar"}); raise SystemExit("the 101st draft was accepted")
except A.ToolError as e:
    assert str(e) == "100 drafts are already waiting for the owner. Wait for those to be decided before writing more.", str(e)
print("4 100 drafts may wait at once; the 101st is refused")

# 5
asked = {}
A._postiz = lambda method, path, **k: (asked.update(k.get("params") or {}) or {"posts": []})
A._SOC_CACHE.pop("cal", None); A._soc_calendar(fresh=True)
span = (A._ts(asked["endDate"]) - A._now()).days
assert 400 <= span <= 408, span
assert "400 days ahead" in A.MCP_TOOLS["draft_social_post"][3]["properties"]["when"]["description"]
print("5 the calendar covers the whole span and agents are told the new limits")
print("ok")
