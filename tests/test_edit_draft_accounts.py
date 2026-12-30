"""The owner can change which accounts a draft post goes to, and a picture post never lands on YouTube.

From a real install: the social agent drafted picture carousels with YouTube among the accounts.
YouTube takes video only, so the posts could not be approved, and "Edit first" let the owner
change the text and the time but not the accounts.
Checks:
  1 a draft with pictures (or nothing) and YouTube is refused when it is written, with words that
    tell the agent to redraft; a video post, and a post whose video is still being made, are fine,
  2 the owner can take an account off a waiting draft and save without sending; the draft keeps
    waiting and an old failure note is cleared,
  3 the owner can add a connected account; adding YouTube to a picture post, Instagram to a
    text-only post, a fifth picture's worth to X, an account that needs reconnecting, an unknown
    account, and a Discord or Reddit account with nowhere chosen are each refused with the reason,
  4 taking every account off is refused; a Discord account's chosen channel goes when the account
    goes and stays while it stays,
  5 "Save and approve" applies the account change before sending, and a decided draft cannot be edited,
  6 the Social page shows the accounts as ticks in edit mode and sends them on both buttons.

Run:  python3 tests/test_edit_draft_accounts.py     (needs connectors/requirements.txt installed)"""
import os, sys, json, tempfile
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'connectors'))
import app as A

ACC = [{"id": "li", "name": "Biz", "platform": "linkedin", "handle": "biz"}, {"id": "yt", "name": "Biz TV", "platform": "youtube", "handle": "biztv"},
       {"id": "ig", "name": "Biz", "platform": "instagram", "handle": "biz"}, {"id": "x1", "name": "Biz", "platform": "x", "handle": "bizx"},
       {"id": "fb", "name": "Biz Page", "platform": "facebook", "handle": "bizpage", "disabled": True},
       {"id": "dc", "name": "Biz Server", "platform": "discord", "handle": ""}, {"id": "rd", "name": "Biz", "platform": "reddit", "handle": "biz"}]
A._soc_accounts = lambda fresh=False: [dict(a) for a in ACC]
A._social_view = lambda message=None: {"message": message}
A._soc_place = lambda acc, name: {"id": "c1", "name": "#" + str(name).lstrip("#")}
PIC = lambda n: "postiz:p%d|https://social.example.com/uploads/p%d.png" % (n, n)
VID = "postiz:v1|https://social.example.com/uploads/clip.mp4"
def new(accounts, image="", images=(), **opts):
    try:
        return A._soc_new("Hello from the team", accounts, "", image, "Erato", "weekly post", dict(opts, images=list(images)))
    except A.ToolError as e:
        return "REFUSED: " + str(e)
def draft(rid): return A._soc_drafts("id=?", (rid,))[0]
def ids(rid): return [a["id"] for a in draft(rid)["accounts"]]
def change(rid, **kw):
    try:
        return A.social_draft_edit(rid, A.SocialDecide(**kw), _auth=True)["message"]
    except A.HTTPException as e:
        return "REFUSED %d: %s" % (e.status_code, e.detail)

# 1
out = new(["li", "yt"], PIC(1), [PIC(2), PIC(3)])
assert out.startswith("REFUSED: YouTube takes video only, and this post has pictures. Leave YouTube off it") and "Draft it again" in out, out
assert new(["yt"]).startswith("REFUSED: YouTube takes video only, and this post has no video"), new(["yt"])
v = new(["li", "yt"], VID); assert isinstance(v, int), v
A._vid_row = lambda jid: {"status": "running", "file_id": None}
w = new(["yt"], video_job=7); assert isinstance(w, int) and draft(w)["video_wait"], w
print("1 a picture post with YouTube is refused when it is written; a video post is fine")

# 2
car = new(["li", "ig", "x1"], PIC(1), [PIC(2), PIC(3)]); assert isinstance(car, int), car
with closing(A.get_db()) as con:
    con.execute("UPDATE social_posts SET result='You need one media' WHERE id=?", (car,)); con.commit()
assert change(car, accounts=["li", "ig"]) == "Saved. The draft is still waiting for your approval."
dd = draft(car)
assert ids(car) == ["li", "ig"] and dd["status"] == "pending" and not dd["result"] and dd["text"] == "Hello from the team"
assert change(car, text="New words", accounts=["ig", "li"]).startswith("Saved") and draft(car)["text"] == "New words" and ids(car) == ["ig", "li"]
print("2 the owner takes an account off and saves; the draft keeps waiting")

# 3
assert change(car, accounts=["li", "ig", "x1"]).startswith("Saved") and ids(car) == ["li", "ig", "x1"]
out = change(car, accounts=["li", "yt"]); assert out.startswith("REFUSED 400: YouTube takes video only"), out
txt = new(["li"]); assert isinstance(txt, int)
assert change(txt, accounts=["li", "ig"]) == "REFUSED 400: An Instagram post needs a picture or video."
big = new(["li"], PIC(1), [PIC(n) for n in range(2, 6)]); assert isinstance(big, int)
assert change(big, accounts=["li", "x1"]).startswith("REFUSED 400: X takes at most 4 pictures")
assert change(car, accounts=["li", "fb"]) == "REFUSED 400: Biz Page needs to be reconnected before a post can go to it."
assert change(car, accounts=["li", "nope"]).startswith("REFUSED 400: One of those accounts is no longer connected")
assert change(car, accounts=["li", "dc"]).startswith("REFUSED 400: Biz Server needs a channel chosen")
assert change(car, accounts=["li", "rd"]).startswith("REFUSED 400: A Reddit post needs a subreddit")
assert ids(car) == ["li", "ig", "x1"], "a refused change leaves the draft as it was"
assert change(v, accounts=["yt"]).startswith("Saved") and change(v, accounts=["yt", "li", "ig"]).startswith("Saved"), "a video post can go to YouTube"
print("3 an account can be added when the post fits it; each misfit is refused with its reason")

# 4
assert change(car, accounts=[]) == "REFUSED 400: Keep at least one account on the post, or decline it."
dis = new(["li", "dc"], PIC(1), channel="general"); assert isinstance(dis, int), dis
assert draft(dis)["extra"]["place"] == {"dc": {"id": "c1", "name": "#general"}}
assert change(dis, accounts=["dc", "li", "x1"]).startswith("Saved") and draft(dis)["extra"]["place"]["dc"]["name"] == "#general"
assert change(dis, accounts=["li"]).startswith("Saved") and "place" not in draft(dis)["extra"]
assert change(dis, accounts=["li", "dc"]).startswith("REFUSED 400: Biz Server needs a channel"), "once removed it needs its channel chosen again"
print("4 the last account cannot be removed; a chosen channel follows its account")

# 5
sent = []
A._soc_publish = lambda rid: (sent.append((rid, ids(rid))) or ("scheduled", "Sent to the posting service.", "pz1"))
r = A.social_draft_approve(car, A.SocialDecide(text="Final words", accounts=["li"]), _auth=True)
assert sent == [(car, ["li"])] and draft(car)["status"] == "scheduled" and draft(car)["text"] == "Final words", (sent, draft(car)["status"])
assert change(car, accounts=["li", "ig"]) == "REFUSED 409: That draft was already decided."
try:
    A.social_draft_approve(txt, A.SocialDecide(accounts=["li", "yt"]), _auth=True); raise SystemExit("approved a text post to YouTube")
except A.HTTPException as e:
    assert e.status_code == 400 and "YouTube takes video only" in e.detail
assert draft(txt)["status"] == "pending" and len(sent) == 1, "a refused change sends nothing"
A.social_draft_approve(txt, A.SocialDecide(), _auth=True)
assert sent[-1] == (txt, ["li"]), "approving without edits leaves the accounts alone"
print("5 Save and approve applies the account change before sending; a decided draft cannot be edited")

# 6
js = open(os.path.join(HERE, "..", "plugins", "suburban-social", "dashboard", "dist", "index.js")).read()
assert 'className: "sx-pick sx-pick-edit"' in js and '"YouTube takes video only"' in js
assert '"/approve", ed ? { text: edit.text, when: toIso(edit.when), accounts: picked(edit) } : {})' in js
assert '"/edit", { text: edit.text, when: toIso(edit.when), accounts: picked(edit) })' in js and '"Save changes"' in js
css = open(os.path.join(HERE, "..", "plugins", "suburban-social", "dashboard", "dist", "style.css")).read()
assert ".sx-pick-edit" in css and ".sx-pick-why" in css
print("6 the Social page shows the accounts as ticks in edit mode and sends them on both buttons")
print("ok")
