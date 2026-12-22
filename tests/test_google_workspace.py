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
  files     - a PDF, a Word file and an Excel file are read as text, a picture is handed to the
              agent as a picture, a scan says it has no text; a project file and a task file are
              uploaded to Drive byte for byte.
  calendar  - events are listed and added; inviting guests, changing and deleting need approval;
              with Calendar left unticked the actions are hidden and refuse plainly.
  gmail     - the mailbox is added with the sign-in (no password stored), read and sent through
              Gmail's servers with a token; with Gmail left unticked it cannot be added.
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
        self.add("pdf_contract_000001", "Signed contract", "application/zip")

    def add(self, fid, name, mime, text="", tabs=None, parents=None, data=None):
        self.files[fid] = {"id": fid, "name": name, "mimeType": mime, "modifiedTime": "2026-12-20T10:00:00Z", "trashed": False,
                           "webViewLink": "https://docs.google.com/x/d/%s/edit" % fid, "owners": [{"displayName": "Owner"}],
                           "parents": parents or ["root"], "capabilities": {"canEdit": True}, "_text": text, "_tabs": tabs or {}, "_shared": [],
                           "_bytes": data}
        if data is not None:
            self.files[fid]["size"] = str(len(data))
        return self.files[fid]

    def http(self, method, url, headers=None, params=None, json_body=None, data=None, content=None, raw=False):
        self.calls.append((method, url, dict(params or {}), json_body, dict(data or {})))
        self.events = getattr(self, "events", {})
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
        if path == "/upload/drive/v3/files":
            ct = headers["Content-Type"]; mark = ct.split("boundary=")[1].encode()
            parts = content.split(b"--" + mark)
            meta = json.loads(parts[1].split(b"\r\n\r\n", 1)[1].strip())
            head, blob = parts[2].split(b"\r\n\r\n", 1)
            fid = "uploaded_file_%05d" % len(self.files)
            f = self.add(fid, meta["name"], head.split(b"Content-Type: ")[1].strip().decode(), parents=meta.get("parents"), data=blob[:-2])
            return ok(pub(f))
        if path.startswith("/calendar/v3/calendars/primary/events"):
            eid = path.rsplit("/", 1)[1] if path.count("/") > 5 else ""
            if not eid and method == "GET":
                got = sorted(self.events.values(), key=lambda e: e["start"].get("dateTime") or e["start"].get("date"))
                if P.get("q"):
                    got = [e for e in got if P["q"].lower() in e["summary"].lower()]
                return ok({"items": got, "timeZone": "America/New_York"})
            if not eid and method == "POST":
                eid = "event%04d" % (len(self.events) + 1)
                self.events[eid] = dict(json_body, id=eid, htmlLink="https://calendar.google.com/e/" + eid, _sent=P.get("sendUpdates"))
                return ok(self.events[eid])
            if eid not in self.events:
                return err(404, "Not Found", "NOT_FOUND")
            if method == "PATCH":
                self.events[eid].update(json_body)
            if method == "DELETE":
                del self.events[eid]; return 204, {}, ""
            return ok(self.events[eid])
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
                if P.get("alt") == "media":
                    return (200, {}, f["_bytes"] if raw else (f["_text"] if f["_bytes"] is None else f["_bytes"].decode("utf-8", "replace")))
                return ok(pub(f))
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
assert row["fields"] == {"client_id": CID, "client_secret": SEC, "refresh_token": REFRESH, "scopes": BA.GOOGLE_SCOPES,
                         "email": "owner@example.com"} and row["access"] == "write"
assert "Calendar" in v["message"] and "Mailboxes page" in v["message"]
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
for bad, word in ((lambda: act("read_file", file_id="sheet_leads_0000001"), "read_sheet"),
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


# ---- PDFs, Office files and pictures --------------------------------------------------------
import io, zipfile, base64
def pdf(text):
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>"]
    stream = ("BT /F1 12 Tf 20 100 Td (%s) Tj ET" % text).encode() if text else b""
    objs += [b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream), b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    out, offs = b"%PDF-1.4\n", []
    for i, o in enumerate(objs):
        offs.append(len(out)); out += b"%d 0 obj\n%s\nendobj\n" % (i + 1, o)
    x = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offs)
    return out + b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, x)
def zipped(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for n, t in files.items():
            z.writestr(n, t)
    return b.getvalue()
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
G.add("pdf_invoice_0000001", "Invoice 42.pdf", PDF, data=pdf("Invoice 42 total 310.00"))
G.add("pdf_scan_000000001", "Scan", PDF, data=pdf(""))
G.add("docx_letter_000001", "Letter", DOCX, data=zipped({"word/document.xml": "<w:document><w:body><w:p><w:r><w:t>Dear Ana,</w:t></w:r></w:p><w:p><w:r><w:t>Thank you &amp; welcome.</w:t></w:r></w:p></w:body></w:document>"}))
G.add("xlsx_prices_000001", "Prices.xlsx", XLSX, data=zipped({
    "xl/workbook.xml": '<workbook><sheets><sheet name="Price list" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/sharedStrings.xml": "<sst><si><t>Service</t></si><si><t>Price</t></si><si><r><t>Deep </t></r><r><t>clean</t></r></si></sst>",
    "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>'
                                '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>149.5</v></c></row>'
                                '<row r="3"><c r="B3"><v>20</v></c><c r="C3" t="inlineStr"><is><t>note</t></is></c></row></sheetData></worksheet>'}))
PNG = b"\x89PNG\r\n\x1a\n" + b"picture-bytes" * 40
G.add("png_logo_00000000001", "Logo.png", "image/png", data=PNG)
G.add("zip_archive_00000001", "Old site.zip", "application/zip", data=b"PK\x03\x04")
assert "Invoice 42 total 310.00" in act("read_file", file_id="pdf_invoice_0000001")["text"]
assert act("read_file", file_id="docx_letter_000001")["text"] == "Dear Ana,\nThank you & welcome."
assert act("read_file", file_id="xlsx_prices_000001")["text"] == "## Price list\nService\tPrice\nDeep clean\t149.5\n\t20\tnote"
shown = A.t_app_action({"app": "google", "action": "read_file", "params": {"file_id": "png_logo_00000000001"}})
assert shown.images == (("image/png", base64.b64encode(PNG).decode()),) and "attached" in shown and base64.b64encode(PNG).decode()[:40] not in shown
for fid, word in (("pdf_scan_000000001", "looks like a scan"), ("zip_archive_00000001", "cannot be read here")):
    try:
        act("read_file", file_id=fid); raise SystemExit("should have been refused")
    except A.ToolError as e:
        assert word in str(e), str(e)
print("5a a PDF, a Word file and an Excel file are read as text; a picture reaches the agent as a picture; a scan and a zip are explained")

with A.closing(A._proj_db()) as con:
    con.execute("INSERT INTO projects(name, description, instructions, status, created_at, updated_at) VALUES('Launch plan','','','active',?,?)", (A._now().isoformat(),) * 2)
    con.commit(); pid = con.execute("SELECT id FROM projects WHERE name='Launch plan'").fetchone()[0]
blob = bytes(range(256)) * 300
A._proj_add_file(pid, "Brochure.pdf", blob, "application/pdf", "the owner")
r = act("upload_file", project="Launch plan", file="brochure", folder_id="fold_clients_00001", name="Brochure 2027.pdf")
up = G.files[r["id"]]
assert up["_bytes"] == blob and up["name"] == "Brochure 2027.pdf" and up["mimeType"] == "application/pdf" and up["parents"] == ["fold_clients_00001"] and r["link"]
with A.closing(A._files_db()) as con:
    cols = {c[1]: c for c in con.execute("PRAGMA table_info(team_files)").fetchall()}
    vals = {"task_key": "ABC-12", "name": "report.md", "mime": "text/markdown", "size": 9, "text": "# Report"}
    for c, info in cols.items():        # fill whatever else the table insists on
        if c not in vals and c != "id" and info[3] and info[4] is None:
            vals[c] = 0 if "INT" in str(info[2]).upper() else ("2026-12-22T00:00:00+00:00" if c.endswith("_at") else "x")
    use = [c for c in vals if c in cols]
    con.execute("INSERT INTO team_files(%s) VALUES(%s)" % (",".join(use), ",".join("?" * len(use))), [vals[c] for c in use])
    fid = con.execute("SELECT id FROM team_files WHERE name='report.md'").fetchone()[0]
    con.execute("INSERT INTO team_blobs(file_id, data) VALUES(?,?)", (fid, b"# Report\n"))
    con.commit()
r = act("upload_file", task="ABC-12", file="report.md")
assert G.files[r["id"]]["_bytes"] == b"# Report\n" and G.files[r["id"]]["name"] == "report.md"
for params, word in ((dict(file="nope", project="Launch plan"), "No file matches"), (dict(file="report.md"), "Say where the file is")):
    try:
        act("upload_file", **params); raise SystemExit("should have been refused")
    except A.ToolError as e:
        assert word in str(e), str(e)
print("5b a project file and a task file are uploaded to Drive byte for byte, renamed and into a folder when asked")

# ---- calendar -------------------------------------------------------------------------------
ev = act("create_event", title="Site visit", start="2027-01-15T14:00:00-05:00", end="2027-01-15T15:00:00-05:00", location="Office")
assert ev["title"] == "Site visit" and G.events[ev["id"]]["_sent"] is None and "attendees" not in G.events[ev["id"]]
act("create_event", title="Tax deadline", start="2027-04-15", end="2027-04-16")
got = act("list_events", **{"from": "2027-01-01T00:00:00-05:00"})
assert [e["title"] for e in got["events"]] == ["Site visit", "Tax deadline"] and got["events"][1]["start"] == "2027-04-15"
assert act("list_events", query="tax")["count"] == 1
for params, word in ((dict(title="x", start="tomorrow 2pm", end="2027-01-15T15:00:00-05:00"), "full time with its offset"),
                     (dict(title="x", start="2027-01-15T16:00:00-05:00", end="2027-01-15T15:00:00-05:00"), "ends before it starts"),
                     (dict(title="x", start="2027-01-15", end="2027-01-15T15:00:00-05:00"), "both be times or both be dates")):
    try:
        act("create_event", **params); raise SystemExit("bad event accepted")
    except A.ToolError as e:
        assert word in str(e), str(e)
CAL = {"create_event_with_guests": dict(title="Kickoff", start="2027-02-01T10:00:00-05:00", end="2027-02-01T11:00:00-05:00", guests=["ana@example.com", "ben@example.com"]),
       "change_event": dict(event_id=ev["id"], start="2027-01-16T09:00:00-05:00", end="2027-01-16T10:00:00-05:00", title="Site visit (moved)"),
       "delete_event": dict(event_id=[k for k, e in G.events.items() if e["summary"] == "Tax deadline"][0])}
n_ev = len(G.events)
for name, params in CAL.items():
    try:
        act(name, **params); raise SystemExit(name + " ran without approval")
    except A.ToolError as e:
        assert "propose_action" in str(e)
assert len(G.events) == n_ev and G.events[ev["id"]]["summary"] == "Site visit"
ccards = {}
for name, params in CAL.items():
    A.t_propose_action({"app": "google", "action": name, "params": params, "why": "The owner asked for this calendar change today."})
    ccards[name] = A._action_rows("action=? AND status='pending'", (name,))[0]
assert ccards["create_event_with_guests"]["target"] == "Kickoff (new calendar event)" and "ana@example.com, ben@example.com" in ccards["create_event_with_guests"]["detail"] and "emails each" in ccards["create_event_with_guests"]["detail"]
assert ccards["change_event"]["target"].startswith("Site visit (calendar event, 2027-01-15T14:00") and "move it to 2027-01-16T09:00:00-05:00" in ccards["change_event"]["detail"] and 'ename it to "Site visit (moved)"' in ccards["change_event"]["detail"]
assert ccards["delete_event"]["target"].startswith("Tax deadline (calendar event") and "Remove it" in ccards["delete_event"]["detail"]
try:
    A.t_propose_action({"app": "google", "action": "delete_event", "params": {"event_id": "nosuchevent"}, "why": "Remove a duplicate from the calendar."}); raise SystemExit("card for a missing event")
except A.ToolError as e:
    assert "list_events" in str(e), str(e)
for name in CAL:
    A._action_set(ccards[name]["id"], status="approved"); A._action_run(ccards[name]["id"])
    assert A._action_rows("id=?", (ccards[name]["id"],))[0]["status"] == "done", (name, A._action_rows("id=?", (ccards[name]["id"],))[0]["result"])
kick = [e for e in G.events.values() if e["summary"] == "Kickoff"][0]
assert [a["email"] for a in kick["attendees"]] == ["ana@example.com", "ben@example.com"] and kick["_sent"] == "all"
assert G.events[ev["id"]]["summary"] == "Site visit (moved)" and G.events[ev["id"]]["start"]["dateTime"].startswith("2027-01-16T09")
assert not [e for e in G.events.values() if e["summary"] == "Tax deadline"]
assert A.BOOKING_PROVIDERS["google"]["fields"] == []
up2 = A.fetch_google_calendar({}, A._now(), 10)
assert [e["title"] for e in up2] == ["Site visit (moved)", "Kickoff"] and up2[1]["who"] == "ana@example.com, ben@example.com", up2
print("5c events are listed and added; inviting guests, changing and deleting wait for approval and then happen; Bookings can show the calendar")

# ---- gmail through the sign-in ----------------------------------------------------------------
class FakeIMAP:
    seen = []
    def __init__(self, host, port, **kw): self.host = host
    def authenticate(self, mech, cb): FakeIMAP.seen.append((self.host, mech, cb(b""))); return "OK", [b""]
    def login(self, u, p): raise SystemExit("a password login was tried for the Google mailbox")
    def logout(self): pass
A.imaplib.IMAP4_SSL = FakeIMAP
st = A.google_mailbox_state(_auth=True)
assert st == {"connected": True, "granted": True, "email": "owner@example.com", "added": False}, st
mid = A.google_mailbox_add(A.GoogleMailboxIn(agent_access=True), _auth=True)["id"]
host, mech, auth = FakeIMAP.seen[-1]
assert host == "imap.gmail.com" and mech == "XOAUTH2" and auth.startswith(b"user=owner@example.com\x01auth=Bearer at-") and auth.endswith(b"\x01\x01")
with A.closing(A.get_db()) as con:
    r = con.execute("SELECT email, provider, imap_host, username, secret, agent_access FROM mailboxes WHERE id=?", (mid,)).fetchone()
assert r[:4] == ("owner@example.com", "gmail", "imap.gmail.com", "owner@example.com") and r[5] == 1 and A.fernet.decrypt(r[4]).decode() == A.GOOGLE_MAIL_SECRET
assert A.google_mailbox_state(_auth=True)["added"] is True
try:
    A.google_mailbox_add(A.GoogleMailboxIn(), _auth=True); raise SystemExit("added twice")
except HTTPException as e:
    assert "already connected" in e.detail
class FakeSMTP:
    cmds = []
    def docmd(self, cmd, args=""): FakeSMTP.cmds.append((cmd, args)); return 235, b"2.7.0 Accepted"
    def login(self, u, p): raise SystemExit("a password login was tried for the Google mailbox")
A._smtp_login(FakeSMTP(), "owner@example.com", A.GOOGLE_MAIL_SECRET)
cmd, arg = FakeSMTP.cmds[-1]
assert cmd == "AUTH" and arg.startswith("XOAUTH2 ") and base64.b64decode(arg[8:]).startswith(b"user=owner@example.com\x01auth=Bearer at-")
class RefusingSMTP(FakeSMTP):
    def docmd(self, cmd, args=""): return (334, b"eyJzdGF0dXMiOiI0MDAifQ==") if cmd == "AUTH" else (535, b"5.7.8 Username and Password not accepted")
import smtplib
try:
    A._smtp_login(RefusingSMTP(), "owner@example.com", A.GOOGLE_MAIL_SECRET); raise SystemExit("a refused sign-in was accepted")
except smtplib.SMTPAuthenticationError:
    pass
class PwSMTP:
    def login(self, u, p): self.got = (u, p)
ps = PwSMTP(); A._smtp_login(ps, "a@b.co", "app-password"); assert ps.got == ("a@b.co", "app-password")
print("5d the Gmail mailbox is added with the sign-in: no password stored, mail read and sent with a token; other mailboxes unchanged")

# ---- Gmail and Calendar left unticked ---------------------------------------------------------
keep = A._app_row("google")["fields"]
def set_scopes(sc):
    f = dict(keep, scopes=sc)
    with A.closing(A.get_db()) as con:
        con.execute("UPDATE business_apps SET secret=? WHERE app='google'", (A.fernet.encrypt(json.dumps(f).encode()),)); con.commit()
set_scopes(BA.GOOGLE_SCOPES[:3])
listing = A.t_connected_apps({"app": "google"})
assert "find_files" in listing and "list_events" not in listing and "create_event" not in listing
for fn in (lambda: act("list_events"), lambda: act("create_event", title="x", start="2027-01-15", end="2027-01-16")):
    try:
        fn(); raise SystemExit("calendar used without the permission")
    except A.ToolError as e:
        assert "Calendar was not ticked" in str(e)
try:
    A.fetch_google_calendar({}, A._now(), 5); raise SystemExit("Bookings read the calendar without the permission")
except PermissionError as e:
    assert "Calendar was not ticked" in str(e)
assert A.google_mailbox_state(_auth=True)["granted"] is False
try:
    A.imap_connect("imap.gmail.com", 993, True, "owner@example.com", A.GOOGLE_MAIL_SECRET); raise SystemExit("mail opened without the permission")
except ValueError as e:
    assert "Gmail was not ticked" in str(e)
card = [a for a in A.apps_list(_auth=True)["apps"] if a["id"] == "google"][0]
assert card["granted"] == {"mail": False, "calendar": False} and act("find_files", query="Leads")["count"] == 1
set_scopes(BA.GOOGLE_SCOPES)
assert [a for a in A.apps_list(_auth=True)["apps"] if a["id"] == "google"][0]["granted"] == {"mail": True, "calendar": True}
print("5e with Gmail and Calendar left unticked: Drive still works, calendar actions are hidden and refuse, the mailbox cannot open")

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
