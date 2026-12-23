"""Microsoft 365 (OneDrive, SharePoint files, Excel, Outlook calendar and mail) connects by the owner
signing in, and agents use it within the owner's limits. Microsoft is replaced here by a stand-in
that keeps files, workbooks and events in memory and answers the same calls, so every step runs
through the real code.

Checks:
  1 sign-in   - the link goes to the right directory with the right permissions; bad ids and a
                pasted Secret ID are refused with the reason; the return is trusted only with the
                one-time state; nothing is saved when Microsoft is cancelled, gives no file
                permission or no lasting sign-in; a good return saves the login encrypted.
  2 renewal   - Microsoft replaces the refresh token on every use: the new one is saved, so the
                sign-in keeps working after the old one has run out.
  3 reading   - find in OneDrive, search across SharePoint for a work account, a pasted link,
                Word, Excel, PDF, a picture; a workbook's tabs and cells.
  4 adding    - a new Word document and a new workbook are real files that read back; rows are
                added below the last used row; a folder; an upload from a project, byte for byte.
  5 changing  - overwriting cells, renaming, moving, the recycle bin and sharing are refused
                through app_action and only run from an approval whose card names the real file.
  6 calendar  - events listed and added in UTC, all-day events, guests / changes / deletes need
                approval; with the calendar permission missing the actions are hidden.
  7 mail      - the mailbox is added with the sign-in (no password stored), read over IMAP with
                a token for Outlook's servers and sent through Microsoft Graph; left out at
                sign-in, it cannot be added.
  8 limits    - read only blocks every change; a withdrawn sign-in and a run-out client secret
                each say what to do; no secret or token appears in anything shown.

Run:  python3 tests/test_microsoft_365.py     (needs connectors/requirements.txt installed)"""
import base64, io, json, os, re, sys, tempfile, urllib.parse, zipfile
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d, DASHBOARD_PUBLIC_HOST='box.example.com')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A
import business_apps as BA
from fastapi import HTTPException

CID, TEN, SEC = "11111111-2222-3333-4444-555555555555", "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "abC8Q~secret.Value_for-tests-0123456789"
REDIRECT = "https://box.example.com/api/connectors/apps/microsoft/callback"
DRV, SP = "b!ownerdrive001", "b!sharepointlib9"
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")


class Microsoft:
    """Just enough of Microsoft's sign-in service and Graph to answer what Agent OS asks."""
    def __init__(self):
        self.calls, self.n, self.rt, self.dead_rt, self.withdrawn, self.secret_ok = [], 0, 0, set(), False, True
        self.scope = "openid email User.Read Files.ReadWrite.All Calendars.ReadWrite Mail.Send"
        self.give_refresh, self.mail_ok, self.tid, self.sent, self.events, self.items = True, True, TEN, [], {}, {}
        self.add("ROOT", "root", folder=True, parent=None)
        self.add("FCLIENTS", "Clients", folder=True)
        self.add("WPROPOSAL", "Proposal O'Brien.docx", data=BA._docx_make("Scope of work.\nPrice: 1,200."))
        self.add("XLEADS", "Leads 2026.xlsx", data=b"x", tabs={"Leads": [["Name", "Email"], ["Ana", "ana@example.com"]], "Old": []})
        self.add("SPPOLICY", "Travel policy.pdf", data=b"%PDF-fake", drive=SP)
        self.add("PLOGO", "logo.png", data=b"\x89PNG\r\n\x1a\n" + b"p" * 40)
        self.add("TNOTES", "notes.txt", data="Call the client on Monday.".encode())
        self.add("ZOLD", "archive.zip", data=b"PK")

    def add(self, iid, name, folder=False, data=None, tabs=None, parent="ROOT", drive=DRV):
        self.n += 1
        it = {"id": iid, "name": name, "webUrl": "https://contoso%s.sharepoint.com/x/%s" % ("-my" if drive == DRV else "", iid),
              "lastModifiedDateTime": "2026-12-%02dT10:00:00Z" % min(28, self.n), "createdBy": {"user": {"displayName": "Owner"}},
              "parentReference": {"driveId": drive, "id": parent} if parent else {"driveId": drive}, "_bytes": data, "_tabs": tabs, "_shared": []}
        if folder:
            it["folder"] = {"childCount": 0}
        else:
            it["file"] = {}; it["size"] = len(data or b"")
        self.items[(drive, iid)] = it
        return it

    def token(self, url, data):
        if not url.endswith("/%s/oauth2/v2.0/token" % self.tenant_expected):
            return 400, {}, json.dumps({"error": "invalid_request", "error_description": "AADSTS90002: Tenant not found."})
        if data.get("client_id") != CID:
            return 400, {}, json.dumps({"error": "unauthorized_client", "error_description": "AADSTS700016: Application was not found in the directory."})
        if data.get("client_secret") != SEC or not self.secret_ok:
            return 401, {}, json.dumps({"error": "invalid_client", "error_description": "AADSTS7000222: The provided client secret keys are expired."})
        out = {"token_type": "Bearer", "expires_in": 3600}
        if data["grant_type"] == "authorization_code":
            if data["code"] != "good-code" or data["redirect_uri"] != REDIRECT:
                return 400, {}, json.dumps({"error": "invalid_grant", "error_description": "AADSTS50011: The redirect URI does not match."})
            assert "outlook.office.com" not in data["scope"], "the code is redeemed for one service only"
            out.update(access_token="graph-at-0", scope=self.scope, id_token="h.%s.s" % b64({"tid": self.tid, "email": "owner@contoso.com"}))
        else:
            if self.withdrawn or data["refresh_token"] in self.dead_rt or not data["refresh_token"].startswith("rt-"):
                return 400, {}, json.dumps({"error": "invalid_grant", "error_description": "AADSTS70000: The refresh token has expired."})
            mail = "outlook.office.com/IMAP" in data["scope"]
            assert mail or "graph.microsoft.com/Files.ReadWrite.All" in data["scope"], data["scope"]
            assert not (mail and "graph.microsoft.com" in data["scope"]), "one service per token"
            if mail and not self.mail_ok:
                return 400, {}, json.dumps({"error": "invalid_grant", "error_description": "AADSTS65001: consent_required for IMAP.AccessAsUser.All"})
            self.n += 1
            out.update(access_token=("mail-at-%d" if mail else "graph-at-%d") % self.n, scope=data["scope"])
        if self.give_refresh:
            self.rt += 1; out["refresh_token"] = "rt-%d" % self.rt
        return 200, {}, json.dumps(out)
    tenant_expected = TEN

    def pub(self, it):
        return {k: v for k, v in it.items() if not k.startswith("_")}

    def kids(self, drive, iid):
        return [self.pub(x) for (dr, _i), x in self.items.items() if dr == drive and (x["parentReference"].get("id") == iid) and not x.get("_gone")]

    def http(self, method, url, headers=None, params=None, json_body=None, data=None, content=None, raw=False):
        self.calls.append((method, url, dict(params or {}), json_body, dict(data or {}), dict(headers or {})))
        ok = lambda o, st=200: (st, {}, json.dumps(o))
        err = lambda st, code, msg="": (st, {}, json.dumps({"error": {"code": code, "message": msg or code}}))
        if "/oauth2/v2.0/token" in url:
            return self.token(url, data)
        tok = (headers or {}).get("Authorization", "")
        if not tok.startswith("Bearer graph-at-") or self.withdrawn:
            return err(401, "InvalidAuthenticationToken")
        u = urllib.parse.urlparse(url); path = urllib.parse.unquote(u.path)
        assert path.startswith("/v1.0/"), url
        path = path[5:]; P = dict(urllib.parse.parse_qsl(u.query), **(params or {}))
        if path == "/me":
            return ok({"userPrincipalName": "owner@contoso.com", "mail": "owner@contoso.com"})
        if path == "/me/sendMail":
            assert headers["Content-Type"] == "text/plain"
            self.sent.append(base64.b64decode(content)); return 202, {}, ""
        # ---- calendar
        if path == "/me/calendarView":
            if "Calendars.ReadWrite" not in self.scope:
                return err(403, "ErrorAccessDenied")
            assert headers.get("Prefer") == 'outlook.timezone="UTC"' and P["$orderby"] == "start/dateTime"
            ev = [e for e in self.events.values() if P["startDateTime"] <= e["end"]["dateTime"] and e["start"]["dateTime"] <= P["endDateTime"]]
            return ok({"value": sorted(ev, key=lambda e: e["start"]["dateTime"])})
        m = re.match(r"^/me/events(?:/([^/]+))?$", path)
        if m:
            if method == "POST":
                eid = "AAMkEvent%04d_-=" % (len(self.events) + 1)
                e = dict(json_body, id=eid, webLink="https://outlook.office.com/calendar/item/" + eid, bodyPreview=(json_body.get("body") or {}).get("content", ""))
                self.events[eid] = e; return ok(e, 201)
            e = self.events.get(m.group(1))
            if not e:
                return err(404, "ErrorItemNotFound")
            if method == "PATCH":
                e.update(json_body); e["bodyPreview"] = (e.get("body") or {}).get("content", ""); return ok(e)
            if method == "DELETE":
                del self.events[m.group(1)]; return 204, {}, ""
            return ok(e)
        # ---- files
        if path == "/search/query":
            q = json_body["requests"][0]; assert q["entityTypes"] == ["driveItem"]
            w = q["query"]["queryString"].lower()
            hits = [{"resource": self.pub(x)} for x in self.items.values() if w in x["name"].lower() and not x.get("_gone")]
            return ok({"value": [{"hitsContainers": [{"hits": hits}]}]})
        m = re.match(r"^/shares/(u![A-Za-z0-9_-]+)/driveItem$", path)
        if m:
            link = base64.urlsafe_b64decode(m.group(1)[2:] + "==").decode()
            hit = [x for x in self.items.values() if x["webUrl"] == link]
            return ok(self.pub(hit[0])) if hit else err(404, "itemNotFound")
        m = re.match(r"^/me/drive/root/search\(q='(.*)'\)$", path)
        if m:
            w = m.group(1).replace("''", "'").lower()
            return ok({"value": [self.pub(x) for (dr, _i), x in self.items.items() if dr == DRV and w in x["name"].lower() and x["id"] != "ROOT"]})
        if path == "/me/drive/root/children":
            if method == "POST":
                return self.mkdir(DRV, "ROOT", json_body)
            return ok({"value": self.kids(DRV, "ROOT")})
        m = re.match(r"^/me/drive/root:/([^:]+):/content$", path)
        if m and method == "PUT":
            return self.put(DRV, "ROOT", m.group(1), content, headers, P)
        m = re.match(r"^/drives/([^/]+)/items/([^/:]+)(.*)$", path)
        if not m:
            return err(400, "BadRequest", "the stand-in does not know %s %s" % (method, path))
        key, rest = (m.group(1), m.group(2)), m.group(3)
        it = self.items.get(key)
        if not it or it.get("_gone"):
            return err(404, "itemNotFound", "The resource could not be found.")
        if rest == "":
            if method == "PATCH":
                if it.get("_readonly"):
                    return err(403, "accessDenied", "Access denied")
                if "name" in json_body:
                    it["name"] = json_body["name"]
                if "parentReference" in json_body:
                    it["parentReference"]["id"] = json_body["parentReference"]["id"]
                return ok(self.pub(it))
            if method == "DELETE":
                it["_gone"] = True; return 204, {}, ""
            return ok(self.pub(it))
        if rest == "/children":
            if method == "POST":
                return self.mkdir(key[0], key[1], json_body)
            return ok({"value": self.kids(*key)})
        mm = re.match(r"^:/([^:]+):/content$", rest)
        if mm and method == "PUT":
            return self.put(key[0], key[1], mm.group(1), content, headers, P)
        if rest == "/content":
            return 200, {}, (it["_bytes"] if raw else it["_bytes"].decode("utf-8", "replace"))
        if rest == "/invite":
            it["_shared"].append((json_body["recipients"][0]["email"], json_body["roles"][0], json_body["requireSignIn"], json_body["sendInvitation"]))
            return ok({"value": []})
        if rest == "/workbook/worksheets":
            return ok({"value": [{"name": t, "position": i} for i, t in enumerate(it["_tabs"])]})
        mm = re.match(r"^/workbook/worksheets\('((?:[^']|'')+)'\)/(usedRange\(valuesOnly=true\)|range\(address='([A-Z]+\d*:?[A-Z]*\d*)'\))$", rest)
        if mm:
            rows = it["_tabs"][mm.group(1).replace("''", "'")]
            if mm.group(2).startswith("usedRange"):
                w = max([len(r) for r in rows] or [1])
                vals = [r + [""] * (w - len(r)) for r in rows] or [[""]]
                return ok({"address": "%s!A1:%s%d" % (mm.group(1), BA._m_col(w), len(vals)), "rowIndex": 0, "rowCount": len(vals), "columnCount": w, "values": vals})
            a = re.match(r"^([A-Z]+)(\d+):([A-Z]+)(\d+)$", mm.group(3))
            if method == "PATCH":
                if it.get("_locked"):
                    return err(423, "resourceLocked", "The resource you are attempting to access is locked")
                c0, r0 = BA._m_cell(a.group(1) + a.group(2)); c1, r1 = BA._m_cell(a.group(3) + a.group(4))
                vals = json_body["values"]
                assert len(vals) == r1 - r0 + 1 and all(len(r) == c1 - c0 + 1 for r in vals), "the values must fill the range exactly"
                for i, r in enumerate(vals):
                    while len(rows) < r0 + i:
                        rows.append([])
                    row = rows[r0 - 1 + i]
                    while len(row) < c0 - 1 + len(r):
                        row.append("")
                    row[c0 - 1:c0 - 1 + len(r)] = r
                return ok({"address": mm.group(3)})
            c0, r0 = BA._m_cell(a.group(1) + a.group(2)); c1, r1 = BA._m_cell(a.group(3) + a.group(4))
            return ok({"address": "%s!%s" % (mm.group(1), mm.group(3)), "values": [(r + [""] * c1)[c0 - 1:c1] for r in rows[r0 - 1:r1]]})
        return err(400, "BadRequest", "the stand-in does not know %s %s" % (method, path))

    def mkdir(self, drive, parent, body):
        assert body["@microsoft.graph.conflictBehavior"] == "rename" and body["folder"] == {}
        return 201, {}, json.dumps(self.pub(self.add("F%04d" % len(self.items), body["name"], folder=True, parent=parent, drive=drive)))

    def put(self, drive, parent, name, content, headers, P):
        assert P.get("@microsoft.graph.conflictBehavior") == "rename", "an upload must never overwrite"
        taken = [x["name"] for x in self.items.values() if x["parentReference"].get("id") == parent and not x.get("_gone")]
        if name in taken:
            stem, ext = name.rsplit(".", 1); name = "%s 1.%s" % (stem, ext)
        it = self.add("N%04d" % len(self.items), name, data=bytes(content), parent=parent, drive=drive)
        it["_ctype"] = headers.get("Content-Type")
        return 201, {}, json.dumps(self.pub(it))


M = Microsoft(); BA._g_http = M.http
A._pc_get = lambda *a, **k: None
BA.EXTRACT = lambda name, blob: ("PDF TEXT: travel must be approved" if blob.startswith(b"%PDF-fake") else A._drive_extract(name, blob))
say = lambda r: json.loads(r) if isinstance(r, str) and r[:1] in "{[" else r
act = lambda action, **params: say(A.t_app_action({"app": "microsoft", "action": action, "params": params}))
def refused(fn, *words):
    try:
        fn()
    except (A.ToolError, HTTPException, RuntimeError, ValueError, PermissionError) as e:
        text = str(getattr(e, "detail", e))
        assert all(w in text for w in words), (words, text)
        return text
    raise SystemExit("should have been refused: %r" % (words,))
fields = lambda: A._app_row("microsoft")["fields"]

# ---- 1 sign-in ------------------------------------------------------------------------------
cat = [a for a in A.apps_list(_auth=True)["apps"] if a["id"] == "microsoft"][0]
assert cat["oauth"] == "microsoft" and cat["redirect"] == REDIRECT and not cat["connected"] and cat["category"] == "Docs & knowledge"
assert [f["key"] for f in cat["fields"]] == ["client_id", "tenant", "client_secret"]
assert [a for a in A.apps_list(_auth=True)["apps"] if a["id"] == "google"][0]["redirect"].endswith("/apps/google/callback")
assert not [c for c in A.apps_list(_auth=True)["coming"] if c["id"] == "microsoft"], "still listed as coming"
for bad, word in (({"client_id": "nope", "client_secret": SEC}, "Application (client) ID"), ({"client_id": CID, "client_secret": ""}, "Value"),
                  ({"client_id": CID, "client_secret": TEN}, "Secret ID"), ({"client_id": CID, "client_secret": SEC, "tenant": "contoso"}, "Directory (tenant) ID")):
    refused(lambda: A.apps_microsoft_signin(A.AppConnect(fields=bad), _auth=True), word)
refused(lambda: A.apps_connect("microsoft", A.AppConnect(fields={"client_id": CID, "client_secret": SEC}), _auth=True), "Sign in")

def start(access="write", **extra):
    url = A.apps_microsoft_signin(A.AppConnect(fields=dict({"client_id": CID, "client_secret": SEC, "tenant": TEN}, **extra), access=access), _auth=True)["url"]
    return url, urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
def came_back(**kw):
    r = A.apps_microsoft_callback(**kw)
    assert r.status_code == 303 and r.headers["location"] == "/connections"
    return A.apps_list(_auth=True)
url, q = start()
assert url.startswith("https://login.microsoftonline.com/%s/oauth2/v2.0/authorize?" % TEN) and q["client_id"] == [CID] and q["redirect_uri"] == [REDIRECT]
sc = q["scope"][0].split()
assert {"offline_access", "User.Read", "Files.ReadWrite.All", "Calendars.ReadWrite", "Mail.Send", "IMAP.AccessAsUser.All"} <= set(sc) and SEC not in url
assert not [x for x in sc if "outlook.office" in x], "Microsoft refuses a sign-in that mixes its mail servers' address with Graph permissions"
assert not [s for s in sc if "Sites." in s or "Teams" in s or "Mail.Read" in s], "no more than is used"
url2, q2 = start(mail="no")
assert "IMAP" not in q2["scope"][0] and "Mail.Send" not in q2["scope"][0]
u3 = A.apps_microsoft_signin(A.AppConnect(fields={"client_id": CID, "client_secret": SEC}), _auth=True)["url"]
assert "/common/oauth2/v2.0/authorize" in u3, "no directory id means any organization or personal account"

url, q = start()
v = came_back(code="good-code", state="not-the-state")
assert "old or not started" in v["error"] and not A._app_row("microsoft")
v = came_back(code="good-code", state=q["state"][0])
assert "old or not started" in v["error"], "a state works once"
url, q = start(); v = came_back(state=q["state"][0], error="access_denied", error_description="The user cancelled")
assert "not accepted" in v["error"] and not A._app_row("microsoft")
url, q = start(); v = came_back(state=q["state"][0], error="invalid_scope", error_description="AADSTS70011: The provided value for scope IMAP is not valid.")
assert "untick Outlook mail" in v["error"]
url, q = start(); v = came_back(code="wrong-code", state=q["state"][0])
assert "redirect address" in v["error"] and SEC not in v["error"]
M.scope = "openid email User.Read"; url, q = start(); v = came_back(code="good-code", state=q["state"][0])
assert "Files.ReadWrite.All" in v["error"] and not A._app_row("microsoft")
M.scope = "openid email User.Read Files.ReadWrite.All Calendars.ReadWrite Mail.Send"
M.give_refresh = False; url, q = start(); v = came_back(code="good-code", state=q["state"][0])
assert "offline_access" in v["error"] and not A._app_row("microsoft"); M.give_refresh = True
M.secret_ok = False; url, q = start(); v = came_back(code="good-code", state=q["state"][0])
assert "client secret is not right or has run out" in v["error"]; M.secret_ok = True

url, q = start(); v = came_back(code="good-code", state=q["state"][0])
assert "Microsoft 365 is connected (owner@contoso.com)" in v["message"] and "SharePoint" in v["message"] and "Mailboxes page" in v["message"], v
me = [a for a in v["apps"] if a["id"] == "microsoft"][0]
assert me["connected"] and me["connected_as"] == "owner@contoso.com" and me["granted"] == {"mail": True, "calendar": True} and me["tenant"] == TEN
assert "message" not in A.apps_list(_auth=True), "the notice shows once"
f = fields()
assert f["scopes"] == ["User.Read", "Files.ReadWrite.All", "Calendars.ReadWrite", "Mail.Send"] and f["mail"] and not f["personal"] and f["email"] == "owner@contoso.com"
with A.closing(A.get_db()) as con:
    raw = con.execute("SELECT secret FROM business_apps WHERE app='microsoft'").fetchone()[0]
assert SEC.encode() not in bytes(raw) and b"rt-" not in bytes(raw), "stored encrypted"
page = json.dumps(A.apps_list(_auth=True))
assert SEC not in page and "rt-" not in page and "graph-at" not in page
print("1 sign-in: right directory and permissions, bad ids explained, one-time state, nothing saved on a refusal, saved encrypted")

# ---- 2 renewal ------------------------------------------------------------------------------
first = fields()["refresh_token"]
BA._MS_TOKENS.clear(); act("find_files")
second = fields()["refresh_token"]
assert second != first and second.startswith("rt-"), "the renewed refresh token must be saved"
M.dead_rt.add(first)                         # Microsoft lets the old one run out
BA._MS_TOKENS.clear(); assert act("find_files")["count"] > 0, "still signed in after the first token ran out"
n = len([c for c in M.calls if "/token" in c[1]]); act("find_files"); act("file_info", file_id=DRV + ":XLEADS")
assert len([c for c in M.calls if "/token" in c[1]]) == n, "a live token is reused, not renewed on every call"
print("2 a renewed refresh token is saved, so the sign-in outlives the first one; a live token is reused")

# ---- 3 reading ------------------------------------------------------------------------------
r = act("find_files")
assert {x["name"] for x in r["files"]} >= {"Clients", "Leads 2026.xlsx", "logo.png"} and "top folder" in r["note"] and r["files"][0]["modified"] >= r["files"][-1]["modified"]
lead = [x for x in r["files"] if x["name"] == "Leads 2026.xlsx"][0]
assert lead["id"] == DRV + ":XLEADS" and lead["type"] == "excel" and lead["folder_id"] == DRV + ":ROOT" and lead["link"]
r = act("find_files", query="policy")
assert [x["name"] for x in r["files"]] == ["Travel policy.pdf"] and r["files"][0]["id"] == SP + ":SPPOLICY" and r["files"][0]["where"] == "SharePoint"
assert M.calls[-1][1].endswith("/search/query"), "a work account searches OneDrive and SharePoint together"
assert act("find_files", query="O'Brien")["files"][0]["name"] == "Proposal O'Brien.docx"
assert [x["name"] for x in act("find_files", type="folder")["files"]] == ["Clients"]
refused(lambda: act("find_files", type="spreadsheet"), "type is one of")
assert act("file_info", file_id="https://contoso.sharepoint.com/x/SPPOLICY")["name"] == "Travel policy.pdf", "a pasted link works"
refused(lambda: act("file_info", file_id="just-words"), "id from find_files")
refused(lambda: act("file_info", file_id=DRV + ":NOSUCH"), "no file with that id")
assert "Price: 1,200." in act("read_file", file_id=DRV + ":WPROPOSAL")["text"], "a Word file made here reads back"
assert "travel must be approved" in act("read_file", file_id=SP + ":SPPOLICY")["text"]
assert act("read_file", file_id=DRV + ":TNOTES")["text"] == "Call the client on Monday."
shown = A.t_app_action({"app": "microsoft", "action": "read_file", "params": {"file_id": DRV + ":PLOGO"}})
assert shown.images and shown.images[0][0] == "image/png" and base64.b64decode(shown.images[0][1]).startswith(b"\x89PNG")
refused(lambda: act("read_file", file_id=DRV + ":ZOLD"), "cannot be read here")
refused(lambda: act("read_file", file_id=DRV + ":FCLIENTS"), "is a folder")
info = act("sheet_info", file_id=DRV + ":XLEADS")
assert info["tabs"] == [{"tab": "Leads", "rows": 2, "columns": 2}, {"tab": "Old", "rows": 1, "columns": 1}], info
assert act("read_sheet", file_id=DRV + ":XLEADS")["rows"] == [["Name", "Email"], ["Ana", "ana@example.com"]]
assert act("read_sheet", file_id=DRV + ":XLEADS", cells="A2:B2")["rows"] == [["Ana", "ana@example.com"]]
assert act("read_sheet", file_id=DRV + ":XLEADS", tab="Old")["rows"] == []
refused(lambda: act("read_sheet", file_id=DRV + ":XLEADS", tab="Nope"), "no tab named", "Leads, Old")
refused(lambda: act("sheet_info", file_id=DRV + ":WPROPOSAL"), "not an Excel workbook")
print("3 reading: OneDrive, SharePoint search, a pasted link, Word, PDF, text, a picture, a workbook's tabs and cells")

# ---- 4 adding -------------------------------------------------------------------------------
doc = act("create_doc", title="Meeting notes", text="First line\n\nA & B <agreed> \"yes\"", folder_id=DRV + ":FCLIENTS")
it = M.items[(DRV, doc["id"].split(":")[1])]
assert it["name"] == "Meeting notes.docx" and it["parentReference"]["id"] == "FCLIENTS" and doc["type"] == "word" and "wordprocessingml" in it["_ctype"]
z = zipfile.ZipFile(io.BytesIO(it["_bytes"])); assert z.testzip() is None and {"[Content_Types].xml", "_rels/.rels", "word/document.xml"} <= set(z.namelist())
back = act("read_file", file_id=doc["id"])["text"]
assert "First line" in back and 'A & B <agreed> "yes"' in back, back
wb = act("create_sheet", title="Price list", rows=[["Item", "Price", "In stock"], ["Camera", 129.5, True], ["Cable <3m>", 9, False]])
it = M.items[(DRV, wb["id"].split(":")[1])]
assert it["name"] == "Price list.xlsx" and wb["type"] == "excel"
text = BA._xlsx_text(it["_bytes"])
assert "Item\tPrice\tIn stock" in text and "Camera\t129.5\t1" in text and "Cable <3m>\t9\t0" in text, text
try:
    import openpyxl
    ws = openpyxl.load_workbook(io.BytesIO(it["_bytes"])).active
    assert [c.value for c in ws[2]] == ["Camera", 129.5, True] and ws["A3"].value == "Cable <3m>", "a spreadsheet program reads it the same way"
except ImportError:
    pass
again = act("create_sheet", title="Price list")
assert M.items[(DRV, again["id"].split(":")[1])]["name"] == "Price list 1.xlsx", "a taken name gets a number; nothing is overwritten"
r = act("append_rows", file_id=DRV + ":XLEADS", rows=[["Ben", "ben@example.com"], ["Cy"]])
assert r["where"] == "Leads!A3:B4" and M.items[(DRV, "XLEADS")]["_tabs"]["Leads"][2:] == [["Ben", "ben@example.com"], ["Cy", ""]], r
r = act("append_rows", file_id=DRV + ":XLEADS", tab="Old", rows=[["first"]])
assert r["where"] == "Old!A1:A1" and M.items[(DRV, "XLEADS")]["_tabs"]["Old"] == [["first"]], "an empty tab starts at row 1"
M.items[(DRV, "XLEADS")]["_locked"] = True
refused(lambda: act("append_rows", file_id=DRV + ":XLEADS", rows=[["x"]]), "locked", "closed it"); M.items[(DRV, "XLEADS")]["_locked"] = False
fo = act("create_folder", name="2027 / Q1: plans?", parent_id=DRV + ":FCLIENTS")
assert fo["type"] == "folder" and M.items[(DRV, fo["id"].split(":")[1])]["name"] == "2027   Q1  plans", "characters OneDrive forbids are removed"
with A.closing(A._proj_db()) as con:
    con.execute("INSERT INTO projects(name, description, instructions, status, created_at, updated_at) VALUES('Launch plan','','','active',?,?)", (A._now().isoformat(),) * 2)
    con.commit(); pid = con.execute("SELECT id FROM projects WHERE name='Launch plan'").fetchone()[0]
blob = bytes(range(256)) * 300
A._proj_add_file(pid, "Brochure.pdf", blob, "application/pdf", "the owner")
r = act("upload_file", project="Launch plan", file="brochure", folder_id=fo["id"], name="Brochure 2027.pdf")
up = M.items[(DRV, r["id"].split(":")[1])]
assert up["_bytes"] == blob and up["name"] == "Brochure 2027.pdf" and up["_ctype"] == "application/pdf" and up["parentReference"]["id"] == fo["id"].split(":")[1]
print("4 adding: a Word document and a workbook that read back, rows below the last used row, a folder, an upload byte for byte")

# ---- 5 changes need approval ----------------------------------------------------------------
CHANGES = {"update_cells": dict(file_id=DRV + ":XLEADS", start_cell="b2", rows=[["ana.maria@example.com"]]),
           "rename_file": dict(file_id=DRV + ":WPROPOSAL", name="Proposal O'Brien v2.docx"),
           "move_file": dict(file_id=DRV + ":TNOTES", folder_id=DRV + ":FCLIENTS"),
           "trash_file": dict(file_id=DRV + ":ZOLD"),
           "share_file": dict(file_id=SP + ":SPPOLICY", email="partner@example.org", role="editor")}
before = json.dumps({str(k): (v["name"], v["parentReference"], v.get("_gone"), v["_shared"], v["_tabs"]) for k, v in M.items.items()}, sort_keys=True, default=str)
for name, params in CHANGES.items():
    refused(lambda: act(name, **params), "propose_action")
assert before == json.dumps({str(k): (v["name"], v["parentReference"], v.get("_gone"), v["_shared"], v["_tabs"]) for k, v in M.items.items()}, sort_keys=True, default=str)
cards = {}
for name, params in CHANGES.items():
    out = A.t_propose_action({"app": "microsoft", "action": name, "params": params, "why": "The owner asked for this change in chat today."})
    assert "card" in out, out
    cards[name] = A._action_rows("action=? AND status='pending' AND app='microsoft'", (name,))[0]
c = cards
assert c["update_cells"]["target"] == "Leads 2026.xlsx (Excel workbook)" and "starting at B2" in c["update_cells"]["detail"] and 'tab "Leads"' in c["update_cells"]["detail"] and "is replaced" in c["update_cells"]["detail"]
assert c["rename_file"]["target"] == "Proposal O'Brien.docx (Word document)" and "v2.docx" in c["rename_file"]["detail"]
assert 'folder "Clients"' in c["move_file"]["detail"] and "recycle bin" in c["trash_file"]["detail"]
assert c["share_file"]["target"] == "Travel policy.pdf (PDF, SharePoint)" and "partner@example.org as an editor" in c["share_file"]["detail"] and "emails them" in c["share_file"]["detail"]
refused(lambda: A.t_propose_action({"app": "microsoft", "action": "trash_file", "params": dict(file_id=DRV + ":NOSUCH"), "why": "Cleaning up an old duplicate file."}), "no file with that id")
refused(lambda: A.t_propose_action({"app": "microsoft", "action": "move_file", "params": dict(file_id=DRV + ":TNOTES", folder_id=SP + ":SPPOLICY"), "why": "Tidy the notes into the shared library."}), "not a folder")
for name in CHANGES:
    A._action_set(cards[name]["id"], status="approved"); A._action_run(cards[name]["id"])
    row = A._action_rows("id=?", (cards[name]["id"],))[0]
    assert row["status"] == "done", (name, row["result"])
assert M.items[(DRV, "XLEADS")]["_tabs"]["Leads"][1] == ["Ana", "ana.maria@example.com"] and M.items[(DRV, "WPROPOSAL")]["name"] == "Proposal O'Brien v2.docx"
assert M.items[(DRV, "TNOTES")]["parentReference"]["id"] == "FCLIENTS" and M.items[(DRV, "ZOLD")]["_gone"] and M.items[(SP, "SPPOLICY")]["_shared"] == [("partner@example.org", "write", True, True)]
print("5 overwriting cells, renaming, moving, the recycle bin and sharing wait for an approval whose card names the real file, then run as written")

# ---- 6 calendar -----------------------------------------------------------------------------
ev = act("create_event", title="Site visit", start="2027-01-15T14:00:00-05:00", end="2027-01-15T15:30:00-05:00", location="Tampa", description="Bring the ladder")
e = M.events[ev["id"]]
assert e["start"] == {"dateTime": "2027-01-15T19:00:00", "timeZone": "UTC"} and e["end"]["dateTime"] == "2027-01-15T20:30:00" and not e["isAllDay"] and "attendees" not in e
assert ev["start"] == "2027-01-15T19:00:00Z" and ev["location"] == "Tampa" and ev["link"]
day = act("create_event", title="Tax deadline", start="2027-04-15", end="2027-04-15")
e = M.events[day["id"]]
assert e["isAllDay"] and e["start"]["dateTime"] == "2027-04-15T00:00:00" and e["end"]["dateTime"] == "2027-04-16T00:00:00", "an all-day event ends at the next midnight"
assert day["start"] == "2027-04-15" and day["end"] == "2027-04-15"
refused(lambda: act("create_event", title="Bad", start="2027-01-15T14:00:00", end="2027-01-15T15:00:00"), "with its offset")
refused(lambda: act("create_event", title="Bad", start="2027-01-16T14:00:00Z", end="2027-01-15T15:00:00Z"), "ends before it starts")
refused(lambda: act("create_event", title="Bad", start="2027-01-16", end="2027-01-16T15:00:00Z"), "both be times or both be dates")
got = act("list_events", **{"from": "2027-01-01T00:00:00Z", "to": "2027-12-31T00:00:00Z"})
assert [x["title"] for x in got["events"]] == ["Site visit", "Tax deadline"] and got["timezone"] == "UTC"
assert [x["title"] for x in act("list_events", **{"from": "2027-01-01T00:00:00Z", "to": "2027-12-31T00:00:00Z", "query": "tax"})["events"]] == ["Tax deadline"]
CAL = {"create_event_with_guests": dict(title="Kickoff", start="2027-02-01T10:00:00-05:00", end="2027-02-01T11:00:00-05:00", guests=["ana@example.com", "ben@example.com"]),
       "change_event": dict(event_id=ev["id"], title="Site visit (moved)", start="2027-01-16T09:00:00-05:00", end="2027-01-16T10:00:00-05:00"),
       "delete_event": dict(event_id=day["id"])}
n_ev = len(M.events)
for name, params in CAL.items():
    refused(lambda: act(name, **params), "propose_action")
assert len(M.events) == n_ev and M.events[ev["id"]]["subject"] == "Site visit"
cc = {}
for name, params in CAL.items():
    A.t_propose_action({"app": "microsoft", "action": name, "params": params, "why": "The owner asked for this calendar change today."})
    cc[name] = A._action_rows("action=? AND status='pending' AND app='microsoft'", (name,))[0]
assert cc["create_event_with_guests"]["target"] == "Kickoff (new calendar event)" and "ana@example.com, ben@example.com" in cc["create_event_with_guests"]["detail"] and "emails each" in cc["create_event_with_guests"]["detail"]
assert cc["change_event"]["target"].startswith("Site visit (calendar event, 2027-01-15T19:00") and 'ename it to "Site visit (moved)"' in cc["change_event"]["detail"]
assert cc["delete_event"]["target"].startswith("Tax deadline (calendar event") and "Remove it" in cc["delete_event"]["detail"]
refused(lambda: A.t_propose_action({"app": "microsoft", "action": "delete_event", "params": {"event_id": "AAMkNoSuchEvent"}, "why": "Remove a duplicate from the calendar."}), "list_events")
for name in CAL:
    A._action_set(cc[name]["id"], status="approved"); A._action_run(cc[name]["id"])
    assert A._action_rows("id=?", (cc[name]["id"],))[0]["status"] == "done", (name, A._action_rows("id=?", (cc[name]["id"],))[0]["result"])
kick = [e for e in M.events.values() if e["subject"] == "Kickoff"][0]
assert [a["emailAddress"]["address"] for a in kick["attendees"]] == ["ana@example.com", "ben@example.com"] and kick["start"]["dateTime"] == "2027-02-01T15:00:00"
assert M.events[ev["id"]]["subject"] == "Site visit (moved)" and M.events[ev["id"]]["start"]["dateTime"] == "2027-01-16T14:00:00" and day["id"] not in M.events
M.events["soon"] = {"id": "soon", "subject": "Dentist", "isAllDay": False, "start": {"dateTime": A.time.strftime("%Y-%m-%dT%H:%M:%S", A.time.gmtime(A.time.time() + 86400))},
                    "end": {"dateTime": A.time.strftime("%Y-%m-%dT%H:%M:%S", A.time.gmtime(A.time.time() + 90000))}}
up = A.fetch_microsoft_calendar("", A._now(), 10)
assert [x["title"] for x in up] == ["Dentist", "Site visit (moved)", "Kickoff"] and up[2]["who"] == "ana@example.com, ben@example.com" and up[0]["start"].startswith(A.time.strftime("%Y-%m-%d", A.time.gmtime(A.time.time() + 86400))), up
assert "microsoft" in A.BOOKING_PROVIDERS and A.BOOKING_PROVIDERS["microsoft"]["fields"] == []
print("6 calendar: times stored in UTC, all-day events, guests / changes / deletes wait for approval, and the Bookings page reads it")

# ---- 7 mail ---------------------------------------------------------------------------------
class FakeIMAP:
    seen = []
    def __init__(self, host, port, **kw): self.host = host
    def authenticate(self, mech, cb): FakeIMAP.seen.append((self.host, mech, cb(b""))); return "OK", [b""]
    def login(self, u, p): raise SystemExit("a password login was tried for the Microsoft mailbox")
    def logout(self): pass
A.imaplib.IMAP4_SSL = FakeIMAP
assert A.microsoft_mailbox_state(_auth=True) == {"connected": True, "granted": True, "email": "owner@contoso.com", "added": False}
mid = A.microsoft_mailbox_add(A.GoogleMailboxIn(agent_access=True), _auth=True)["id"]
host, mech, auth = FakeIMAP.seen[-1]
assert host == "outlook.office365.com" and mech == "XOAUTH2" and auth.startswith(b"user=owner@contoso.com\x01auth=Bearer mail-at-") and auth.endswith(b"\x01\x01"), auth
assert b"graph-at" not in auth, "Outlook's mail servers get their own token, not the Graph one"
with A.closing(A.get_db()) as con:
    r = con.execute("SELECT email, provider, imap_host, username, secret, agent_access FROM mailboxes WHERE id=?", (mid,)).fetchone()
assert r[:4] == ("owner@contoso.com", "outlook", "outlook.office365.com", "owner@contoso.com") and r[5] == 1 and A.fernet.decrypt(r[4]).decode() == A.MS_MAIL_SECRET
refused(lambda: A.microsoft_mailbox_add(A.GoogleMailboxIn(), _auth=True), "already connected")
import smtplib
smtplib.SMTP = smtplib.SMTP_SSL = lambda *a, **k: (_ for _ in ()).throw(SystemExit("SMTP was opened for a Microsoft sign-in mailbox"))
why = A._mail_send({"mailbox_id": mid, "to_addr": "client@example.org", "subject": "Your quote", "body": "Hello,\nthe quote is attached.", "in_reply_to": "<abc@example.org>"})
assert why is None, why
mime = M.sent[-1].decode()
assert "To: client@example.org" in mime and "Subject: Your quote" in mime and "From: owner@contoso.com" in mime and "In-Reply-To: <abc@example.org>" in mime and "the quote is attached." in mime
assert A.google_mailbox_state(_auth=True)["connected"] is False, "the Google mailbox strip is unaffected"
M.mail_ok = False; BA._MS_TOKENS.clear()
refused(lambda: A.imap_connect("outlook.office365.com", 993, True, "owner@contoso.com", A.MS_MAIL_SECRET), "leaves Outlook mail ticked")
url, q = start(mail="no"); v = came_back(code="good-code", state=q["state"][0])
assert "Outlook mail was left out" in v["message"] and [a for a in v["apps"] if a["id"] == "microsoft"][0]["granted"] == {"mail": False, "calendar": True}
with A.closing(A.get_db()) as con:
    con.execute("DELETE FROM mailboxes"); con.commit()
refused(lambda: A.microsoft_mailbox_add(A.GoogleMailboxIn(), _auth=True), "leave Outlook mail ticked")
assert "Mail.Send" not in fields()["scopes"]
why = A._mail_send({"mailbox_id": mid, "to_addr": "x@example.org", "subject": "s", "body": "b"})
assert why == "That mailbox is no longer connected."
M.mail_ok = True
url, q = start(); v = came_back(code="good-code", state=q["state"][0]); assert fields()["mail"] is True
M.mail_ok = False; BA._MS_TOKENS.clear(); url, q = start(); v = came_back(code="good-code", state=q["state"][0])
assert "connected" in v["message"] and "Outlook mail could not be set up" in v["message"] and fields()["mail"] is False, "files still connect when only the mail part is refused"
M.mail_ok = True; url, q = start(); came_back(code="good-code", state=q["state"][0])
print("7 mail: added with the sign-in, read with a token for Outlook's servers, sent through Microsoft Graph; left out, it cannot be added")

# ---- 8 limits -------------------------------------------------------------------------------
M.scope = "openid email User.Read Files.ReadWrite.All Mail.Send"; url, q = start(); v = came_back(code="good-code", state=q["state"][0])
assert "calendar permission was not granted" in v["message"]
listed = A.t_connected_apps({})
assert "find_files" in listed and "list_events" not in listed and "create_event" not in listed, "calendar actions are hidden without the permission"
refused(lambda: act("list_events"), "calendar permission was not granted")
try:
    A.fetch_microsoft_calendar("", A._now(), 5); raise SystemExit("the calendar was read without the permission")
except PermissionError as e:
    assert "cannot be read" in str(e) and "Sign in again" in str(e), str(e)
M.scope = "openid email User.Read Files.ReadWrite.All Calendars.ReadWrite Mail.Send"
url, q = start(access="read"); v = came_back(code="good-code", state=q["state"][0])
assert "read only" in v["message"]
n_items = len(M.items)
for name, params in (("create_doc", dict(title="x")), ("create_folder", dict(name="x")), ("append_rows", dict(file_id=DRV + ":XLEADS", rows=[["x"]])),
                     ("create_event", dict(title="x", start="2027-03-01", end="2027-03-01")), ("upload_file", dict(project="Launch plan", file="brochure"))):
    refused(lambda: act(name, **params), "read only")
refused(lambda: A.t_propose_action({"app": "microsoft", "action": "trash_file", "params": dict(file_id=DRV + ":PLOGO"), "why": "Remove the superseded logo file."}), "read only")
assert len(M.items) == n_items and act("find_files")["count"] > 0, "reading still works"
url, q = start(); came_back(code="good-code", state=q["state"][0])
M.secret_ok = False; BA._MS_TOKENS.clear()
t = refused(lambda: act("find_files"), "client secret", "makes a new secret")
assert SEC not in t
M.secret_ok = True; M.withdrawn = True; BA._MS_TOKENS.clear()
t = refused(lambda: act("find_files"), "expired or was withdrawn", "Microsoft 365 card")
M.withdrawn = False
for c in A._apps_view()["activity"]:
    assert SEC not in json.dumps(c) and "rt-" not in json.dumps(c) and "graph-at" not in json.dumps(c)
out = json.dumps(act("find_files")) + A.t_connected_apps({})
assert SEC not in out and "rt-" not in out and "-at-" not in out
v = A.apps_disconnect("microsoft", _auth=True)
assert "disconnected" in v["message"] and not A._app_row("microsoft")
refused(lambda: act("find_files"), "not connected")
# a personal account: no SharePoint, and search stays inside OneDrive
M.tid = BA.MS_PERSONAL_TENANT; M.tenant_expected = "common"
url = A.apps_microsoft_signin(A.AppConnect(fields={"client_id": CID, "client_secret": SEC, "tenant": ""}), _auth=True)["url"]
v = came_back(code="good-code", state=urllib.parse.parse_qs(urllib.parse.urlparse(url).query)["state"][0])
assert "connected" in v["message"] and "SharePoint" not in v["message"] and fields()["personal"] is True and fields()["tenant"] == "common", v
r = act("find_files", query="leads")
assert [x["name"] for x in r["files"]] == ["Leads 2026.xlsx"] and "/me/drive/root/search(q='leads')" in urllib.parse.unquote(M.calls[-1][1])
print("8 limits: hidden calendar, read only, a run-out secret and a withdrawn sign-in explained, no secrets shown, a personal account works")
print("ok")
