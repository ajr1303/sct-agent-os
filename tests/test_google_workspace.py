"""Google Workspace (Drive, Docs, Sheets) connects by the owner signing in, and agents use it
within the owner's limits. Google itself is replaced here by a small stand-in that keeps files
in memory and answers the same calls, so every step runs through the real code.

Checks:
  sign-in   - the link carries the right address, permissions and a lasting-access request; the
              return is trusted only with the one-time state; nothing is saved when Google is
              cancelled, hands over no Drive permission or no lasting sign-in; a good return saves
              the login encrypted and names the account.
  reading   - find (with quotes in the search words), file info, a Doc's text, a sheet's tabs
              and cells; a pasted link works as well as an id.
  adding    - new Doc (in a folder), new Sheet with rows, added rows and text run straight away.
  changing  - overwriting cells, replacing text, renaming, moving, trashing and sharing are
              refused through app_action and only run from an approval, whose card names the
              real file and says in plain words what changes.
  limits    - read only blocks every change; an expired sign-in says where to sign in again;
              no key or token appears in anything an agent or the page is given.

Run:  python3 tests/test_google_workspace.py     (needs connectors/requirements.txt installed)"""
import json, os, re, sys, tempfile, urllib.parse
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d, DASHBOARD_PUBLIC_HOST='box.example.com')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A
import business_apps as BA
from fastapi import HTTPException

CID, SEC, REFRESH = "123456789012-abcdefghij0123456789.apps.googleusercontent.com", "GOCSPX-test_secret_value_1", "1//refresh-token-value-XYZ"
DOC, SHEET, FOLDER, PDF = "application/vnd.google-apps.document", "application/vnd.google-apps.spreadsheet", "application/vnd.google-apps.folder", "application/pdf"


class Google:
    """Just enough of Google to answer what Agent OS asks."""
    def __init__(self):
        self.calls, self.n, self.refresh_ok, self.token_scope, self.give_refresh = [], 0, True, " ".join(BA.GOOGLE_SCOPES), True
        self.files = {}
        self.add("fold_clients_00001", "Clients", FOLDER)
        self.add("doc_proposal_000001", "Proposal for O'Brien & Sons", DOC, text="Scope of work.\nPrice: 1,200.")
        self.add("sheet_leads_0000001", "Leads 2026", SHEET, tabs={"Leads": [["Name", "Email"], ["Ana", "ana@example.com"]], "Old": []})
        self.add("pdf_contract_000001", "Signed contract", PDF)

    def add(self, fid, name, mime, text="", tabs=None, parents=None):
        self.files[fid] = {"id": fid, "name": name, "mimeType": mime, "modifiedTime": "2026-12-20T10:00:00Z", "trashed": False,
                           "webViewLink": "https://docs.google.com/x/d/%s/edit" % fid, "owners": [{"displayName": "Owner"}],
                           "parents": parents or ["root"], "capabilities": {"canEdit": True}, "_text": text, "_tabs": tabs or {}, "_shared": []}
        return self.files[fid]

    def http(self, method, url, headers=None, params=None, json_body=None, data=None):
        self.calls.append((method, url, dict(params or {}), json_body, dict(data or {})))
        u = urllib.parse.urlparse(url); path = urllib.parse.unquote(u.path); P = params or {}
        ok = lambda o: (200, {}, json.dumps(o))
        err = lambda st, msg, status="": (st, {}, json.dumps({"error": {"code": st, "message": msg, "status": status}}))
        pub = lambda f: {k: v for k, v in f.items() if not k.startswith("_")}
        if url == BA.GOOGLE_TOKEN:
            if data.get("client_secret") != SEC:
                return 401, {}, json.dumps({"error": "invalid_client"})
            if data["grant_type"] == "authorization_code":
                if data["code"] != "good-code" or data["redirect_uri"] != "https://box.example.com/api/connectors/apps/google/callback":
                    return 400, {}, json.dumps({"error": "invalid_grant", "error_description": "Bad Request"})
                out = {"access_token": "at-1", "expires_in": 3600, "scope": self.token_scope}
                if self.give_refresh:
                    out["refresh_token"] = REFRESH
                return ok(out)
            if not self.refresh_ok or data.get("refresh_token") != REFRESH:
                return 400, {}, json.dumps({"error": "invalid_grant", "error_description": "Token has been expired or revoked."})
            self.n += 1
            return ok({"access_token": "at-%d" % self.n, "expires_in": 3600})
        if not str((headers or {}).get("Authorization", "")).startswith("Bearer at-"):
            return err(401, "Invalid Credentials", "UNAUTHENTICATED")
        if path == "/drive/v3/about":
            return ok({"user": {"emailAddress": "owner@example.com"}})
        if path == "/drive/v3/files" and method == "GET":
            q = P.get("q", ""); got = [f for f in self.files.values() if not f["trashed"]]
            m = re.search(r"name contains '((?:[^'\\]|\\.)*)'", q)
            if m:
                w = m.group(1).replace("\\'", "'").replace("\\\\", "\\").lower()
                got = [f for f in got if w in f["name"].lower() or w in f["_text"].lower()]
            m = re.search(r"mimeType = '([^']+)'", q)
            if m:
                got = [f for f in got if f["mimeType"] == m.group(1)]
            m = re.search(r"'([^']+)' in parents", q)
            if m:
                got = [f for f in got if m.group(1) in f["parents"]]
            return ok({"files": [pub(f) for f in got][: int(P.get("pageSize", 100))]})
        if path == "/drive/v3/files" and method == "POST":
            fid = "new_folder_%07d" % len(self.files)
            return ok(pub(self.add(fid, json_body["name"], json_body["mimeType"], parents=json_body.get("parents"))))
        m = re.match(r"^/drive/v3/files/([^/]+)(/export|/permissions)?$", path)
        if m:
            f = self.files.get(m.group(1))
            if not f:
                return err(404, "File not found: %s." % m.group(1), "NOT_FOUND")
            if m.group(2) == "/export":
                return 200, {}, "\ufeff" + f["_text"]
            if m.group(2) == "/permissions":
                f["_shared"].append((json_body["emailAddress"], json_body["role"])); return ok({"id": "perm1"})
            if method == "GET":
                return (200, {}, f["_text"]) if P.get("alt") == "media" else ok(pub(f))
            if method == "PATCH":
                if P.get("addParents"):
                    f["parents"] = [P["addParents"]]
                for k in ("name", "trashed"):
                    if json_body and k in json_body:
                        f[k] = json_body[k]
                return ok(pub(f))
        if path == "/v1/documents" and method == "POST":
            fid = "new_doc_%010d" % len(self.files); self.add(fid, json_body["title"], DOC); return ok({"documentId": fid})
        m = re.match(r"^/v1/documents/([^/:]+):batchUpdate$", path)
        if m:
            f = self.files[m.group(1)]; replies = []
            for r in json_body["requests"]:
                if "insertText" in r:
                    f["_text"] += r["insertText"]["text"]; replies.append({})
                if "replaceAllText" in r:
                    a = r["replaceAllText"]; n = f["_text"].count(a["containsText"]["text"])
                    f["_text"] = f["_text"].replace(a["containsText"]["text"], a["replaceText"]); replies.append({"replaceAllText": {"occurrencesChanged": n}})
            return ok({"replies": replies})
        if path == "/v4/spreadsheets" and method == "POST":
            fid = "new_sheet_%08d" % len(self.files); self.add(fid, json_body["properties"]["title"], SHEET, tabs={"Sheet1": []})
            return ok({"spreadsheetId": fid, "sheets": [{"properties": {"title": "Sheet1"}}]})
        m = re.match(r"^/v4/spreadsheets/([^/]+)$", path)
        if m:
            f = self.files.get(m.group(1))
            if not f:
                return err(404, "Requested entity was not found.", "NOT_FOUND")
            return ok({"properties": {"title": f["name"]}, "spreadsheetUrl": f["webViewLink"],
                       "sheets": [{"properties": {"title": t, "gridProperties": {"rowCount": 1000, "columnCount": 26}}} for t in f["_tabs"]]})
        m = re.match(r"^/v4/spreadsheets/([^/]+)/values/(.+?)(:append)?$", path)
        if m:
            f = self.files[m.group(1)]; rng = m.group(2); tab = re.match(r"^'((?:[^']|'')*)'", rng).group(1).replace("''", "'")
            rows = f["_tabs"][tab]
            if m.group(3):
                rows.extend(json_body["values"]); return ok({"updates": {"updatedRange": "%s!A%d" % (tab, len(rows))}})
            if method == "PUT":
                start = int(re.search(r"!([A-Z]+)(\d+)$", rng).group(2)) - 1
                for i, r in enumerate(json_body["values"]):
                    while len(rows) <= start + i:
                        rows.append([])
                    rows[start + i] = r
                return ok({"updatedRange": rng, "updatedCells": sum(len(r) for r in json_body["values"])})
            return ok({"range": rng, "values": rows})
        return err(400, "the stand-in does not know %s %s" % (method, path))


G = Google(); BA._g_http = G.http
A._pc_get = lambda *a, **k: None
say = lambda r: json.loads(r) if isinstance(r, str) and r[:1] in "{[" else r
act = lambda action, **params: say(A.t_app_action({"app": "google", "action": action, "params": params}))

# ---- sign-in ------------------------------------------------------------------------------
cat = [a for a in A.apps_list(_auth=True)["apps"] if a["id"] == "google"][0]
assert cat["oauth"] == "google" and cat["redirect"] == "https://box.example.com/api/connectors/apps/google/callback" and not cat["connected"]
assert [f["key"] for f in cat["fields"]] == ["client_id", "client_secret"], cat["fields"]
assert not [c for c in A.apps_list(_auth=True)["coming"] if c["id"] == "google"], "still listed as coming"
for bad in ({"client_id": "nope", "client_secret": SEC}, {"client_id": CID, "client_secret": ""}):
    try:
        A.apps_google_signin(A.AppConnect(fields=bad), _auth=True); raise SystemExit("bad keys accepted: %r" % bad)
    except HTTPException as e:
        assert e.status_code == 400
try:
    A.apps_connect("google", A.AppConnect(fields={"client_id": CID, "client_secret": SEC}), _auth=True); raise SystemExit("connected without signing in")
except HTTPException as e:
    assert e.status_code == 400 and "Sign in" in e.detail

def start(access="write"):
    url = A.apps_google_signin(A.AppConnect(fields={"client_id": CID, "client_secret": SEC}, access=access), _auth=True)["url"]
    return url, urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
def came_back(**kw):
    r = A.apps_google_callback(**kw)
    assert r.status_code == 303 and r.headers["location"] == "/connections"
    return A.apps_list(_auth=True)
url, q = start()
assert url.startswith("https://accounts.google.com/o/oauth2/v2/auth?") and q["client_id"] == [CID] and q["access_type"] == ["offline"]
assert q["prompt"] == ["consent"] and q["redirect_uri"] == [cat["redirect"]] and SEC not in url
assert set(q["scope"][0].split()) == set(BA.GOOGLE_SCOPES)
print("1 the sign-in link asks for Drive, Docs and Sheets with lasting access, and carries no secret")

v = came_back(code="good-code", state="made-up-state")
assert "old or not started" in v["error"] and not A._app_row("google")
v = came_back(code="good-code", state=q["state"][0])       # the state was used up by the try above
assert "old or not started" in v["error"] and not A._app_row("google")
_u, q = start(); v = came_back(error="access_denied", state=q["state"][0])
assert "Test users" in v["error"] and not A._app_row("google")
_u, q = start(); G.token_scope = "https://www.googleapis.com/auth/spreadsheets"
v = came_back(code="good-code", state=q["state"][0]); G.token_scope = " ".join(BA.GOOGLE_SCOPES)
assert "not ticked" in v["error"] and not A._app_row("google")
_u, q = start(); G.give_refresh = False
v = came_back(code="good-code", state=q["state"][0]); G.give_refresh = True
assert "lasting sign-in" in v["error"] and not A._app_row("google")
_u, q = start(); v = came_back(code="wrong-code", state=q["state"][0])
assert "did not complete" in v["error"] and not A._app_row("google")
print("2 a made-up or reused state, a cancel, a missing Drive permission, no lasting sign-in, a bad code: nothing saved")

_u, q = start(); v = came_back(code="good-code", state=q["state"][0])
assert "connected (owner@example.com)" in v.get("message", ""), v.get("error")
row = A._app_row("google")
assert row["fields"] == {"client_id": CID, "client_secret": SEC, "refresh_token": REFRESH} and row["access"] == "write"
raw = open(os.path.join(d, 'c.db'), 'rb').read()
assert REFRESH.encode() not in raw and SEC.encode() not in raw, "a Google secret is stored unencrypted"
assert "message" not in A.apps_list(_auth=True), "the sign-in result is shown more than once"
page = json.dumps(A.apps_list(_auth=True))
assert REFRESH not in page and SEC not in page and "at-1" not in page
print("3 a good return connects as owner@example.com; the keys are stored encrypted and never sent to the page")

# ---- reading ------------------------------------------------------------------------------
r = act("find_files", query="O'Brien")
assert [f["name"] for f in r["files"]] == ["Proposal for O'Brien & Sons"] and r["files"][0]["type"] == "doc"
assert "O\\'Brien" in [c for c in G.calls if c[1].endswith("/drive/v3/files")][-1][2]["q"]
assert len(act("find_files")["files"]) == 4 and [f["name"] for f in act("find_files", type="sheet")["files"]] == ["Leads 2026"]
assert act("file_info", file_id="https://docs.google.com/document/d/doc_proposal_000001/edit?tab=t.0")["name"].startswith("Proposal")
r = act("read_file", file_id="doc_proposal_000001")
assert r["text"] == "Scope of work.\nPrice: 1,200." and r["name"].startswith("Proposal")
assert [t["tab"] for t in act("sheet_info", file_id="sheet_leads_0000001")["tabs"]] == ["Leads", "Old"]
r = act("read_sheet", file_id="sheet_leads_0000001")
assert r["tab"] == "Leads" and r["rows"][1] == ["Ana", "ana@example.com"]
for bad, word in ((lambda: act("read_file", file_id="sheet_leads_0000001"), "read_sheet"), (lambda: act("read_file", file_id="pdf_contract_000001"), "cannot be read"),
                  (lambda: act("read_file", file_id="no_such_file_000001"), "find_files"), (lambda: act("read_sheet", file_id="sheet_leads_0000001", tab="Nope"), "Its tabs: Leads, Old"),
                  (lambda: act("file_info", file_id="../../etc"), "id or link"), (lambda: act("find_files", type="exe"), "type is one of")):
    try:
        bad(); raise SystemExit("should have been refused")
    except A.ToolError as e:
        assert word in str(e), (word, str(e))
print("4 find (with a quote in the words), file info from a pasted link, a Doc's text, a sheet's tabs and cells; wrong asks explained")

# ---- adding -------------------------------------------------------------------------------
r = act("create_doc", title="Meeting notes", text="Agenda", folder_id="fold_clients_00001")
new_doc = r["id"]; assert G.files[new_doc]["_text"] == "Agenda" and G.files[new_doc]["parents"] == ["fold_clients_00001"] and r["link"]
r = act("create_sheet", title="Invoices", rows=[["No", "Amount"], [1, 250.5]])
assert G.files[r["id"]]["_tabs"]["Sheet1"] == [["No", "Amount"], [1, 250.5]]
r = act("append_rows", file_id="sheet_leads_0000001", rows=[["Ben", "ben@example.com"]])
assert r["added_rows"] == 1 and G.files["sheet_leads_0000001"]["_tabs"]["Leads"][-1] == ["Ben", "ben@example.com"] and len(G.files["sheet_leads_0000001"]["_tabs"]["Leads"]) == 3
act("append_text", file_id=new_doc, text="Next steps")
assert G.files[new_doc]["_text"] == "Agenda\nNext steps"
assert act("create_folder", name="Archive", parent_id="fold_clients_00001")["type"] == "folder"
try:
    act("append_rows", file_id="sheet_leads_0000001", rows="not rows"); raise SystemExit("bad rows accepted")
except A.ToolError as e:
    assert "list of rows" in str(e)
print("5 a new Doc in a folder, a new Sheet with rows, added rows, added text and a new folder run straight away")

# ---- changing: only with the owner's approval -----------------------------------------------
CHANGES = {"update_cells": dict(file_id="sheet_leads_0000001", start_cell="A2", rows=[["Ana Maria", "ana@example.com"]]),
           "replace_text": dict(file_id="doc_proposal_000001", find="1,200", replace="1,500"),
           "rename_file": dict(file_id="doc_proposal_000001", name="Proposal v2"),
           "move_file": dict(file_id="doc_proposal_000001", folder_id="fold_clients_00001"),
           "trash_file": dict(file_id="pdf_contract_000001"),
           "share_file": dict(file_id="sheet_leads_0000001", email="partner@example.org", role="editor")}
before = json.dumps({k: {x: v[x] for x in ("name", "trashed", "parents", "_text", "_tabs", "_shared")} for k, v in G.files.items()}, sort_keys=True)
for name, params in CHANGES.items():
    try:
        act(name, **params); raise SystemExit(name + " ran without approval")
    except A.ToolError as e:
        assert "propose_action" in str(e), str(e)
assert before == json.dumps({k: {x: v[x] for x in ("name", "trashed", "parents", "_text", "_tabs", "_shared")} for k, v in G.files.items()}, sort_keys=True)
print("6 overwriting cells, replacing text, renaming, moving, trashing and sharing are refused without approval; nothing changed")

cards = {}
for name, params in CHANGES.items():
    out = A.t_propose_action({"app": "google", "action": name, "params": params, "why": "The owner asked for this change in chat today."})
    assert "card" in out, out
    cards[name] = A._action_rows("action=? AND status='pending'", (name,))[0]
c = cards
assert c["update_cells"]["target"] == "Leads 2026 (Google Sheet)" and "starting at A2" in c["update_cells"]["detail"] and 'tab "Leads"' in c["update_cells"]["detail"] and "Ana Maria" in c["update_cells"]["detail"]
assert c["replace_text"]["target"] == "Proposal for O'Brien & Sons (Google Doc)" and '"1,200" with "1,500"' in c["replace_text"]["detail"]
assert 'folder "Clients"' in c["move_file"]["detail"] and "30 days" in c["trash_file"]["detail"]
assert "partner@example.org as an editor" in c["share_file"]["detail"] and "emails them" in c["share_file"]["detail"]
for bad in (dict(file_id="no_such_file_000001"), ):
    try:
        A.t_propose_action({"app": "google", "action": "trash_file", "params": bad, "why": "Cleaning up an old duplicate file."}); raise SystemExit("card for a file that does not exist")
    except A.ToolError as e:
        assert "find_files" in str(e)
try:
    A.t_propose_action({"app": "google", "action": "replace_text", "params": dict(file_id="sheet_leads_0000001", find="a", replace="b"), "why": "Fix the wording in this file."})
    raise SystemExit("replace_text proposed on a spreadsheet")
except A.ToolError as e:
    assert "works on a Google Doc" in str(e)
print("7 each card names the real file and says in plain words what changes; a missing or wrong kind of file gets no card")

for name in CHANGES:
    A._action_set(cards[name]["id"], status="approved"); A._action_run(cards[name]["id"])
    done = A._action_rows("id=?", (cards[name]["id"],))[0]
    assert done["status"] == "done", (name, done["result"])
assert G.files["sheet_leads_0000001"]["_tabs"]["Leads"][1] == ["Ana Maria", "ana@example.com"] and len(G.files["sheet_leads_0000001"]["_tabs"]["Leads"]) == 3
assert "1,500" in G.files["doc_proposal_000001"]["_text"] and G.files["doc_proposal_000001"]["name"] == "Proposal v2"
assert G.files["doc_proposal_000001"]["parents"] == ["fold_clients_00001"] and G.files["pdf_contract_000001"]["trashed"] is True
assert G.files["sheet_leads_0000001"]["_shared"] == [("partner@example.org", "writer")]
print("8 once approved, each change is made exactly as the card said")

# ---- limits -------------------------------------------------------------------------------
A.apps_access("google", A.AppAccess(access="read"), _auth=True)
for name, params in (("create_doc", dict(title="x")), ("append_rows", dict(file_id="sheet_leads_0000001", rows=[["x"]]))):
    try:
        act(name, **params); raise SystemExit(name + " ran while read only")
    except A.ToolError as e:
        assert "read only" in str(e)
try:
    A.t_propose_action({"app": "google", "action": "trash_file", "params": dict(file_id="doc_proposal_000001"), "why": "Remove the superseded proposal."})
    raise SystemExit("a change was proposed while read only")
except A.ToolError as e:
    assert "read only" in str(e)
assert act("find_files", query="Leads")["count"] == 1
listing = A.t_connected_apps({"app": "google"})
assert "read only" in listing and "find_files" in listing and "create_doc" not in listing and "trash_file" not in listing
A.apps_access("google", A.AppAccess(access="write"), _auth=True)
listing = A.t_connected_apps({"app": "google"})
assert "create_doc" in listing and "trash_file [needs the owner's approval" in listing
print("9 read only blocks every change and hides them from the agent's list; reading still works")

n0 = G.n; act("find_files"); act("find_files"); assert G.n == n0, "a new access token was made for every call"
BA._G_TOKENS.clear(); G.refresh_ok = False
try:
    act("find_files"); raise SystemExit("worked with a withdrawn sign-in")
except A.ToolError as e:
    assert "signs in again on the Connections page" in str(e) and REFRESH not in str(e) and SEC not in str(e)
try:
    A.apps_test("google", _auth=True); raise SystemExit("Test passed with a withdrawn sign-in")
except HTTPException as e:
    assert e.status_code == 400 and REFRESH not in e.detail
G.refresh_ok = True
assert "owner@example.com" in A.apps_test("google", _auth=True)["message"]
log = json.dumps(A.apps_list(_auth=True)["activity"])
assert REFRESH not in log and SEC not in log and "at-" not in log and "append rows" not in log and "append_rows" in log
print("10 the access token is reused; a withdrawn sign-in says where to sign in again; no key or token in errors or the activity list")

v = A.apps_disconnect("google", _auth=True) if hasattr(A, "apps_disconnect") else None
print("ALL OK")
