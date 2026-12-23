"""Business apps the owner connects once on the Connections page.

Each app is plain data: the fields the owner fills in, how a request is signed, one call
that proves the login works, and a short list of named actions agents can run. Actions
marked write change something in the app; the owner can limit an app to read-only.
Nothing here sends money, emails customers or publishes: writes are kept to things that
stay inside the business (a task, a note, a draft, an internal comment).

The same login is also saved in n8n (credential type and field names below) so workflows
can use it without the owner entering it twice.
"""
import base64
import hashlib
import json
import re
import ssl
import time
import urllib.parse

import httpx

TIMEOUT = 25.0
MAX_OUT = 30000


def _bearer(tok):
    return {"Authorization": "Bearer " + tok}


def _basic(user, pw):
    return {"Authorization": "Basic " + base64.b64encode(("%s:%s" % (user, pw)).encode()).decode()}


def _host(v, suffix=""):
    """A sub-domain the owner typed as 'acme', 'acme.zendesk.com' or 'https://acme.zendesk.com/'."""
    v = re.sub(r"^https?://", "", (v or "").strip()).split("/")[0]
    if suffix and v.endswith(suffix):
        v = v[: -len(suffix)]
    if not re.match(r"^[A-Za-z0-9][A-Za-z0-9-]{0,62}$", v):
        raise ValueError("That does not look like a %s name." % (suffix.strip(".") or "site"))
    return v


def _site(v):
    """A full https address of the owner's own website, e.g. https://shop.example.com"""
    v = (v or "").strip().rstrip("/")
    if not re.match(r"^https://[A-Za-z0-9.-]+(:\d+)?(/[A-Za-z0-9._~/-]*)?$", v):
        raise ValueError("Give the full site address starting with https://")
    return v


def _txt_adf(text):
    """Jira wants rich text as a document; turn plain text into one paragraph per line."""
    return {"type": "doc", "version": 1, "content": [
        {"type": "paragraph", "content": [{"type": "text", "text": line}]} if line else {"type": "paragraph"}
        for line in str(text or "").split("\n")]}


# action: (method, path, description, params, write)
#   params: {name: "description"} - names in {braces} in the path fill the path; for GET the
#   rest become the query; for other methods the rest become the JSON body. A name ending in
#   "?" is optional. "body" as a param name takes a whole JSON object as the body.
#   approval=True: the action can interrupt the business (a restart, a firmware update), so it
#   never runs on an agent's say-so. The agent proposes it, the owner approves the exact
#   action on a card, and only then does Agent OS run it and check the result.
def A(method, path, desc, params=None, write=False, wrap=None, fixed=None, approval=False):
    return {"method": method, "path": path, "desc": desc, "params": params or {}, "write": write or approval,
            "wrap": wrap, "fixed": fixed or {}, "approval": approval}


def _unifi_prepare(f):
    """Find where this controller serves its API and remember its certificate.

    A UniFi console serves the API under /proxy/network; the self-hosted Network Server
    serves it at the top. Most controllers use a self-signed certificate, so the one seen
    now is stored and is the only one accepted from then on."""
    site = _site(f["site"])
    host = re.sub(r"^https://", "", site).split("/")[0]
    name, _, port = host.partition(":")
    out = dict(f, site=site, cert="")
    try:
        with httpx.Client(timeout=10) as c:
            c.get(site)
    except httpx.ConnectError as e:
        if "CERTIFICATE_VERIFY_FAILED" not in str(e) and "certificate" not in str(e).lower():
            raise RuntimeError("Could not reach %s from the Agent OS box. Check the address and port, and that "
                               "this box can reach it on the network." % site)
        out["cert"] = ssl.get_server_certificate((name, int(port or 443)), timeout=10)
    except httpx.HTTPError:
        raise RuntimeError("Could not reach %s from the Agent OS box. Check the address and port, and that this "
                           "box can reach it on the network." % site)
    last = None
    for prefix in ("/proxy/network/integration", "/integration"):
        out["prefix"] = prefix
        try:
            j = _send("unifi", out, "GET", "/v1/info")
            if isinstance(j, dict) and j.get("applicationVersion"):
                return out
        except Exception as e:
            last = e
    raise RuntimeError("The controller did not accept the API key (%s). It needs UniFi Network 9 or newer, with a "
                       "key made under Settings > Control Plane > Integrations." % str(last)[:160])


def _unifi_verify(f):
    if not f.get("cert"):
        return True
    ctx = ssl.create_default_context(cadata=f["cert"])
    ctx.check_hostname = False          # the pinned certificate itself is what is trusted
    return ctx



# --- Google Workspace (Drive, Docs, Sheets) ------------------------------------------------
# The owner signs in with Google once, through an OAuth app in their own Google Cloud project.
# What is kept is the app's two keys and a refresh token; a short-lived access token is made
# from those when needed and never stored. Agents work as the owner, so they can create files
# in the owner's Drive (a service account cannot: it has no storage of its own).
GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN = "https://oauth2.googleapis.com/token"
G_SCOPE_MAIL = "https://mail.google.com/"
G_SCOPE_CAL = "https://www.googleapis.com/auth/calendar"
# Drive is what the connection is for and must be granted. Gmail and Calendar ride on the same
# sign-in when the owner leaves them ticked; without them those parts simply stay off.
GOOGLE_SCOPES = ["https://www.googleapis.com/auth/drive", "https://www.googleapis.com/auth/documents",
                 "https://www.googleapis.com/auth/spreadsheets", G_SCOPE_MAIL, G_SCOPE_CAL]
G_CAL = "https://www.googleapis.com/calendar/v3"
G_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files"
G_FILE_MAX = 25 * 1024 * 1024
G_IMAGE_MAX = 4 * 1024 * 1024
G_OFFICE = {"application/pdf": "pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx"}
G_IMAGES = ("image/png", "image/jpeg", "image/gif", "image/webp")
# Set by the server at start-up: how to pull text out of a PDF or Office file, and how to
# fetch a file kept in Agent OS (a project file or one an agent saved on a task).
EXTRACT = None
FILE_SOURCE = None
G_DRIVE = "https://www.googleapis.com/drive/v3"
G_DOCS = "https://docs.googleapis.com/v1"
G_SHEETS = "https://sheets.googleapis.com/v4"
G_TYPES = {"doc": "application/vnd.google-apps.document", "sheet": "application/vnd.google-apps.spreadsheet",
           "slides": "application/vnd.google-apps.presentation", "folder": "application/vnd.google-apps.folder",
           "pdf": "application/pdf"}
G_NAMES = {v: k for k, v in G_TYPES.items()}
G_KIND = {"doc": "Google Doc", "sheet": "Google Sheet", "slides": "Google Slides", "folder": "folder", "pdf": "PDF"}
G_ID = re.compile(r"^[A-Za-z0-9_-]{10,120}$")
G_SIGNED_OUT = ("The Google sign-in has expired or was withdrawn. The owner signs in again on the Connections page, "
                "on the Google Workspace card. (If it keeps expiring after a week, the Google Cloud app is still in "
                "Testing: publish it under Audience.)")
_G_TOKENS = {}


def google_auth_url(client_id, redirect, state):
    return GOOGLE_AUTH + "?" + urllib.parse.urlencode({
        "client_id": client_id, "redirect_uri": redirect, "response_type": "code", "scope": " ".join(GOOGLE_SCOPES),
        "access_type": "offline", "prompt": "consent", "state": state})


def _g_http(method, url, headers=None, params=None, json_body=None, data=None, content=None, raw=False):
    """The one place Google is called from (tests stand in for Google here). Returns (status, headers, text),
    or the body as bytes in place of text when raw=True. content sends a ready-made body (a file upload)."""
    with httpx.Client(timeout=120.0 if (raw or content is not None) else TIMEOUT, follow_redirects=True) as c:
        r = c.request(method, url, headers=dict(headers or {}, **{"User-Agent": "SuburbanCyber-AgentOS/1"}),
                      params=params or None, json=json_body, data=data, content=content)
    return r.status_code, dict(r.headers), (r.content if raw and r.status_code < 400 else r.text)


def google_exchange(client_id, client_secret, code, redirect):
    """Swap the one-time code from the sign-in for a lasting refresh token. Returns the token answer."""
    st, _h, text = _g_http("POST", GOOGLE_TOKEN, data={"client_id": client_id, "client_secret": client_secret, "code": code,
                                                        "redirect_uri": redirect, "grant_type": "authorization_code"})
    try:
        j = json.loads(text)
    except Exception:
        j = {}
    if st >= 400 or not isinstance(j, dict) or not j.get("access_token"):
        why = (j.get("error_description") or j.get("error") or "status %s" % st) if isinstance(j, dict) else "status %s" % st
        if "redirect_uri" in str(why):
            why = "the redirect address in the Google Cloud app does not match the one on this card"
        elif j.get("error") == "invalid_client":
            why = "the Client ID or Client secret is not right"
        raise RuntimeError("Google did not complete the sign-in: %s." % _scrub(why, [client_secret, code])[:200])
    return j


def _google_access(f):
    """A working access token for this login, made from the refresh token and kept in memory until it is nearly spent."""
    key = hashlib.sha256((f.get("client_id", "") + "|" + f.get("refresh_token", "")).encode()).hexdigest()
    tok = _G_TOKENS.get(key)
    if tok and tok[1] > time.time() + 60:
        return tok[0]
    if not f.get("refresh_token"):
        raise RuntimeError(G_SIGNED_OUT)
    st, _h, text = _g_http("POST", GOOGLE_TOKEN, data={"client_id": f["client_id"], "client_secret": f["client_secret"],
                                                        "refresh_token": f["refresh_token"], "grant_type": "refresh_token"})
    try:
        j = json.loads(text)
    except Exception:
        j = {}
    if st >= 400 or not j.get("access_token"):
        _G_TOKENS.pop(key, None)
        if j.get("error") in ("invalid_grant", "invalid_client", "unauthorized_client"):
            raise RuntimeError(G_SIGNED_OUT)
        raise RuntimeError("Google could not be reached to renew the sign-in (status %s). Try again shortly." % st)
    _G_TOKENS[key] = (j["access_token"], time.time() + int(j.get("expires_in") or 3000))
    return j["access_token"]


def _g(f, method, url, params=None, body=None, text=False, binary=False, content=None, ctype=None):
    """One signed call to a Google API. JSON back; the raw text when text=True; the bytes when binary=True."""
    def send():
        hd = dict(_bearer(_google_access(f)), Accept="application/json")
        if ctype:
            hd["Content-Type"] = ctype
        return _g_http(method, url, headers=hd, params=params, json_body=body, content=content, raw=binary)
    st, hd, raw = send()
    if st == 401:       # the token was withdrawn early: make a new one once
        _G_TOKENS.clear()
        st, hd, raw = send()
    if st >= 400:
        try:
            e = (json.loads(raw).get("error") or {})
            msg, status = (e.get("message"), e.get("status")) if isinstance(e, dict) else (str(e), "")
        except Exception:
            msg, status = raw[:200], ""
        if st == 404 and "/calendar/" not in url:
            raise ValueError("Google has no file with that id that this account can open. Use find_files to get the id.")
        if st == 403 and ("has not been used in project" in str(msg) or "is disabled" in str(msg)):
            raise RuntimeError("That Google API is not switched on in the owner's Google Cloud project. The owner enables "
                               "Google Drive API, Google Docs API and Google Sheets API under APIs & Services > Library.")
        if st == 403 and "calendar" in url and ("insufficient" in str(msg).lower() or status == "PERMISSION_DENIED"):
            raise PermissionError(G_NO_CAL)
        if st == 404 and "/calendar/" in url:
            raise ValueError("There is no calendar event with that id. Use list_events to get the id.")
        if st == 403 and ("insufficient" in str(msg).lower() or status == "PERMISSION_DENIED"):
            raise PermissionError("Google refused: this account may only view that file, or a permission was not ticked "
                                  "at sign-in (%s)." % str(msg)[:160])
        if st == 429 or status == "RESOURCE_EXHAUSTED":
            raise RuntimeError("Google is limiting requests right now. Wait a minute and try once more.")
        raise RuntimeError("Google answered %s: %s" % (st, str(msg)[:300]))
    if text or binary:
        return raw
    try:
        return json.loads(raw) if raw.strip() else {}
    except Exception:
        return {"text": raw[:4000]}


def _g_id(v, what="file_id"):
    v = str(v or "").strip()
    m = re.search(r"/(?:d|folders)/([A-Za-z0-9_-]{10,120})", v) or re.search(r"[?&]id=([A-Za-z0-9_-]{10,120})", v)
    if m:               # a pasted link works as well as the bare id
        v = m.group(1)
    if not G_ID.match(v):
        raise ValueError("%s must be a Google file id or link (find_files gives the id)." % what)
    return v


def _g_q(text):
    return str(text).replace("\\", "\\\\").replace("'", "\\'")


def _g_file(x):
    mt = x.get("mimeType") or ""
    out = {"id": x.get("id"), "name": x.get("name"), "type": G_NAMES.get(mt, mt), "modified": x.get("modifiedTime"),
           "link": x.get("webViewLink")}
    if x.get("owners"):
        out["owner"] = (x["owners"][0] or {}).get("displayName")
    if x.get("size"):
        out["bytes"] = int(x["size"])
    if x.get("parents"):
        out["folder_id"] = x["parents"][0]
    return out


G_FIELDS = "id,name,mimeType,modifiedTime,webViewLink,owners(displayName),size,parents,trashed,capabilities(canEdit)"


def _g_meta(f, fid):
    return _g(f, "GET", "%s/files/%s" % (G_DRIVE, fid), params={"fields": G_FIELDS, "supportsAllDrives": "true"})


def _g_rows(rows):
    if isinstance(rows, str):
        try:
            rows = json.loads(rows)
        except Exception:
            raise ValueError("rows must be a list of rows, each a list of cell values, e.g. [[\"Name\", \"Email\"], [\"Ana\", \"ana@example.com\"]].")
    if not isinstance(rows, list) or not rows or not all(isinstance(r, list) for r in rows):
        raise ValueError("rows must be a list of rows, each a list of cell values, e.g. [[\"Name\", \"Email\"], [\"Ana\", \"ana@example.com\"]].")
    if len(rows) > 2000 or any(len(r) > 200 for r in rows):
        raise ValueError("That is too much for one call: at most 2,000 rows of 200 cells. Send it in parts.")
    return [[("" if c is None else c) if isinstance(c, (str, int, float, bool)) or c is None else json.dumps(c) for c in r] for r in rows]


def _g_tab(f, fid, tab):
    """The tab to use: the one named, or the first one."""
    info = _g(f, "GET", "%s/spreadsheets/%s" % (G_SHEETS, fid), params={"fields": "sheets.properties(title)"})
    names = [(x.get("properties") or {}).get("title") for x in info.get("sheets") or []]
    if tab:
        if tab not in names:
            raise ValueError("That spreadsheet has no tab named %r. Its tabs: %s." % (tab, ", ".join(names)))
        return tab
    if not names:
        raise ValueError("That spreadsheet has no tabs.")
    return names[0]


def _g_range(tab, cells=""):
    return "'%s'%s" % (str(tab).replace("'", "''"), ("!" + cells) if cells else "")


def _g_place(f, fid, folder_id):
    """A new Doc or Sheet starts in the top of My Drive; move it to the folder asked for."""
    if folder_id:
        _g(f, "PATCH", "%s/files/%s" % (G_DRIVE, fid), params={"addParents": _g_id(folder_id, "folder_id"), "removeParents": "root",
                                                             "supportsAllDrives": "true", "fields": "id"})


def _google_run(f, action, p):
    if action == "find_files":
        q = ["trashed = false"]
        if p.get("query"):
            t = _g_q(str(p["query"])[:200])
            q.append("(name contains '%s' or fullText contains '%s')" % (t, t))
        if p.get("type"):
            if p["type"] not in G_TYPES:
                raise ValueError("type is one of: %s." % ", ".join(G_TYPES))
            q.append("mimeType = '%s'" % G_TYPES[p["type"]])
        if p.get("folder_id"):
            q.append("'%s' in parents" % _g_id(p["folder_id"], "folder_id"))
        n = max(1, min(int(p.get("limit") or 25), 100))
        params = {"q": " and ".join(q), "pageSize": n, "fields": "files(%s)" % G_FIELDS, "supportsAllDrives": "true",
                  "includeItemsFromAllDrives": "true"}
        if not p.get("query"):          # Google does not allow sorting a full-text search
            params["orderBy"] = "modifiedTime desc"
        got = [_g_file(x) for x in (_g(f, "GET", G_DRIVE + "/files", params=params).get("files") or [])]
        return {"files": got, "count": len(got), "note": "" if got else "Nothing matched. Try fewer or different words."}
    if action == "file_info":
        return _g_file(_g_meta(f, _g_id(p["file_id"])))
    if action == "read_file":
        fid = _g_id(p["file_id"]); m = _g_meta(f, fid); mt = m.get("mimeType") or ""
        if mt == G_TYPES["sheet"]:
            raise ValueError("%r is a spreadsheet: use sheet_info, then read_sheet." % m.get("name"))
        if mt == G_TYPES["folder"]:
            raise ValueError("%r is a folder: use find_files with folder_id to list it." % m.get("name"))
        if mt in (G_TYPES["doc"], G_TYPES["slides"]):
            body = _g(f, "GET", "%s/files/%s/export" % (G_DRIVE, fid), params={"mimeType": "text/plain"}, text=True)
        elif mt.startswith("text/") or mt in ("application/json", "application/xml", "application/x-yaml"):
            if int(m.get("size") or 0) > 2000000:
                raise ValueError("%r is too large to read here (%s bytes)." % (m.get("name"), m.get("size")))
            body = _g(f, "GET", "%s/files/%s" % (G_DRIVE, fid), params={"alt": "media", "supportsAllDrives": "true"}, text=True)
        elif mt in G_IMAGES:
            if int(m.get("size") or 0) > G_IMAGE_MAX:
                raise ValueError("%r is a picture too large to show here (%s MB; the most is %d MB)." % (
                    m.get("name"), round(int(m.get("size") or 0) / 1048576.0, 1), G_IMAGE_MAX // 1048576))
            pic = _g(f, "GET", "%s/files/%s" % (G_DRIVE, fid), params={"alt": "media", "supportsAllDrives": "true"}, binary=True)
            return {"name": m.get("name"), "link": m.get("webViewLink"), "_image": (mt, base64.b64encode(pic).decode()),
                    "note": "This is a picture: it is attached to this answer for you to look at. If you cannot see pictures, "
                            "say so plainly instead of guessing what it shows."}
        elif mt in G_OFFICE:
            if int(m.get("size") or 0) > G_FILE_MAX:
                raise ValueError("%r is too large to read here (%s MB; the most is %d MB)." % (
                    m.get("name"), round(int(m.get("size") or 0) / 1048576.0, 1), G_FILE_MAX // 1048576))
            blob = _g(f, "GET", "%s/files/%s" % (G_DRIVE, fid), params={"alt": "media", "supportsAllDrives": "true"}, binary=True)
            ext = G_OFFICE[mt]
            body = _xlsx_text(blob) if ext == "xlsx" else (EXTRACT("file." + ext, blob) if EXTRACT else None)
            if not body:
                raise ValueError("%r has no text that can be read%s." % (m.get("name"), (
                    ": it looks like a scan, which is pictures of pages" if ext == "pdf" else "")))
        else:
            raise ValueError("%r is a %s, which cannot be read here. Google Docs, Slides, PDFs, Word, Excel and PowerPoint "
                             "files, pictures and plain text files can." % (m.get("name"), G_NAMES.get(mt, mt or "file")))
        body = body.lstrip("\ufeff")
        cut = len(body) > 24000
        return {"name": m.get("name"), "link": m.get("webViewLink"), "text": body[:24000],
                "note": ("Cut at 24,000 of %s characters." % format(len(body), ",")) if cut else ""}
    if action == "sheet_info":
        fid = _g_id(p["file_id"])
        j = _g(f, "GET", "%s/spreadsheets/%s" % (G_SHEETS, fid),
               params={"fields": "properties.title,spreadsheetUrl,sheets.properties(title,gridProperties(rowCount,columnCount))"})
        return {"name": (j.get("properties") or {}).get("title"), "link": j.get("spreadsheetUrl"),
                "tabs": [{"tab": (x["properties"] or {}).get("title"), "rows": ((x["properties"] or {}).get("gridProperties") or {}).get("rowCount"),
                          "columns": ((x["properties"] or {}).get("gridProperties") or {}).get("columnCount")} for x in j.get("sheets") or []]}
    if action == "read_sheet":
        fid = _g_id(p["file_id"]); tab = _g_tab(f, fid, p.get("tab"))
        cells = str(p.get("cells") or "").strip()
        if cells and not re.match(r"^[A-Za-z]{1,3}\d{0,7}(:[A-Za-z]{1,3}\d{0,7})?$", cells):
            raise ValueError("cells looks like A1:F50 or A:C (no tab name: give that in tab).")
        j = _g(f, "GET", "%s/spreadsheets/%s/values/%s" % (G_SHEETS, fid, urllib.parse.quote(_g_range(tab, cells), safe="")))
        rows = j.get("values") or []
        cut = len(rows) > 500
        return {"tab": tab, "range": j.get("range"), "rows": rows[:500], "row_count": len(rows),
                "note": "Showing the first 500 rows. Ask for a cells range to see the rest." if cut else ""}
    # ---- changes ----
    if action == "create_folder":
        body = {"name": str(p["name"])[:200], "mimeType": G_TYPES["folder"]}
        if p.get("parent_id"):
            body["parents"] = [_g_id(p["parent_id"], "parent_id")]
        return _g_file(_g(f, "POST", G_DRIVE + "/files", params={"fields": G_FIELDS, "supportsAllDrives": "true"}, body=body))
    if action == "create_doc":
        d = _g(f, "POST", G_DOCS + "/documents", body={"title": str(p["title"])[:200]})
        fid = d.get("documentId")
        if p.get("text"):
            _g(f, "POST", "%s/documents/%s:batchUpdate" % (G_DOCS, fid),
               body={"requests": [{"insertText": {"location": {"index": 1}, "text": str(p["text"])[:400000]}}]})
        _g_place(f, fid, p.get("folder_id"))
        return _g_file(_g_meta(f, fid))
    if action == "append_text":
        fid = _g_id(p["file_id"])
        _g(f, "POST", "%s/documents/%s:batchUpdate" % (G_DOCS, fid),
           body={"requests": [{"insertText": {"endOfSegmentLocation": {}, "text": "\n" + str(p["text"])[:400000]}}]})
        return {"ok": True, "added_characters": len(str(p["text"])[:400000]), "file": _g_file(_g_meta(f, fid))}
    if action == "create_sheet":
        rows = _g_rows(p["rows"]) if p.get("rows") else None
        d = _g(f, "POST", G_SHEETS + "/spreadsheets", body={"properties": {"title": str(p["title"])[:200]}})
        fid = d.get("spreadsheetId")
        if rows:
            tab = ((d.get("sheets") or [{}])[0].get("properties") or {}).get("title") or "Sheet1"
            _g(f, "PUT", "%s/spreadsheets/%s/values/%s" % (G_SHEETS, fid, urllib.parse.quote(_g_range(tab, "A1"), safe="")),
               params={"valueInputOption": "USER_ENTERED"}, body={"values": rows})
        _g_place(f, fid, p.get("folder_id"))
        return _g_file(_g_meta(f, fid))
    if action == "append_rows":
        fid = _g_id(p["file_id"]); rows = _g_rows(p["rows"]); tab = _g_tab(f, fid, p.get("tab"))
        j = _g(f, "POST", "%s/spreadsheets/%s/values/%s:append" % (G_SHEETS, fid, urllib.parse.quote(_g_range(tab), safe="")),
               params={"valueInputOption": "USER_ENTERED", "insertDataOption": "INSERT_ROWS"}, body={"values": rows})
        return {"ok": True, "tab": tab, "added_rows": len(rows), "where": (j.get("updates") or {}).get("updatedRange")}
    if action == "upload_file":
        if not FILE_SOURCE:
            raise RuntimeError("Uploading is not available on this install.")
        name, mime, blob = FILE_SOURCE(p)
        if len(blob) > G_FILE_MAX:
            raise ValueError("%r is too large to upload from here (%s MB; the most is %d MB)." % (
                name, round(len(blob) / 1048576.0, 1), G_FILE_MAX // 1048576))
        meta = {"name": (str(p.get("name") or "").strip() or name)[:200]}
        if p.get("folder_id"):
            meta["parents"] = [_g_id(p["folder_id"], "folder_id")]
        mark = "agentos-" + hashlib.sha256(blob[:4096] + str(time.time()).encode()).hexdigest()[:24]
        body = (("--%s\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n%s\r\n--%s\r\nContent-Type: %s\r\n\r\n" % (
            mark, json.dumps(meta), mark, mime or "application/octet-stream")).encode() + blob + ("\r\n--%s--\r\n" % mark).encode())
        return _g_file(_g(f, "POST", G_UPLOAD, params={"uploadType": "multipart", "fields": G_FIELDS, "supportsAllDrives": "true"},
                          content=body, ctype="multipart/related; boundary=" + mark))
    if action == "list_events":
        _g_need(f, G_SCOPE_CAL)
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        params = {"singleEvents": "true", "orderBy": "startTime", "maxResults": max(1, min(int(p.get("limit") or 25), 100)),
                  "timeMin": _g_time(p.get("from"), "from") if p.get("from") else now}
        if p.get("to"):
            params["timeMax"] = _g_time(p["to"], "to")
        if p.get("query"):
            params["q"] = str(p["query"])[:200]
        j = _g(f, "GET", "%s/calendars/primary/events" % G_CAL, params=params)
        got = [_g_event(e) for e in j.get("items") or [] if e.get("status") != "cancelled"]
        return {"events": got, "count": len(got), "timezone": j.get("timeZone"), "note": "" if got else "Nothing on the calendar in that time."}
    if action in ("create_event", "create_event_with_guests"):
        _g_need(f, G_SCOPE_CAL)
        body = _g_event_body(p, new=True)
        params = {}
        if action == "create_event_with_guests":
            body["attendees"] = [{"email": x} for x in _g_guests(p.get("guests"))]
            params["sendUpdates"] = "all"
        return _g_event(_g(f, "POST", "%s/calendars/primary/events" % G_CAL, params=params, body=body))
    # ---- changes the owner approves first ----
    if action == "change_event":
        _g_need(f, G_SCOPE_CAL)
        eid = _g_eid(p["event_id"]); body = _g_event_body(p, new=False)
        if not body:
            raise ValueError("change_event needs at least one of title, start and end, description, location.")
        return _g_event(_g(f, "PATCH", "%s/calendars/primary/events/%s" % (G_CAL, eid), params={"sendUpdates": "all"}, body=body))
    if action == "delete_event":
        _g_need(f, G_SCOPE_CAL)
        _g(f, "DELETE", "%s/calendars/primary/events/%s" % (G_CAL, _g_eid(p["event_id"])), params={"sendUpdates": "all"})
        return {"ok": True, "deleted": p["event_id"]}
    if action == "update_cells":
        fid = _g_id(p["file_id"]); rows = _g_rows(p["rows"]); tab = _g_tab(f, fid, p.get("tab"))
        start = str(p["start_cell"]).strip()
        if not re.match(r"^[A-Za-z]{1,3}\d{1,7}$", start):
            raise ValueError("start_cell is one cell, like A2: the rows are written from there, over what is in those cells.")
        j = _g(f, "PUT", "%s/spreadsheets/%s/values/%s" % (G_SHEETS, fid, urllib.parse.quote(_g_range(tab, start), safe="")),
               params={"valueInputOption": "USER_ENTERED"}, body={"values": rows})
        return {"ok": True, "changed": j.get("updatedRange"), "cells": j.get("updatedCells")}
    if action == "replace_text":
        fid = _g_id(p["file_id"])
        j = _g(f, "POST", "%s/documents/%s:batchUpdate" % (G_DOCS, fid),
               body={"requests": [{"replaceAllText": {"containsText": {"text": str(p["find"]), "matchCase": True},
                                                      "replaceText": str(p["replace"])}}]})
        n = ((j.get("replies") or [{}])[0].get("replaceAllText") or {}).get("occurrencesChanged") or 0
        return {"ok": True, "replaced": n}
    if action == "rename_file":
        fid = _g_id(p["file_id"])
        return _g_file(_g(f, "PATCH", "%s/files/%s" % (G_DRIVE, fid), params={"fields": G_FIELDS, "supportsAllDrives": "true"},
                          body={"name": str(p["name"])[:200]}))
    if action == "move_file":
        fid = _g_id(p["file_id"]); m = _g_meta(f, fid)
        return _g_file(_g(f, "PATCH", "%s/files/%s" % (G_DRIVE, fid),
                          params={"addParents": _g_id(p["folder_id"], "folder_id"), "removeParents": ",".join(m.get("parents") or []),
                                  "fields": G_FIELDS, "supportsAllDrives": "true"}))
    if action == "trash_file":
        fid = _g_id(p["file_id"])
        _g(f, "PATCH", "%s/files/%s" % (G_DRIVE, fid), params={"fields": "id", "supportsAllDrives": "true"}, body={"trashed": True})
        return {"ok": True, "trashed": fid}
    if action == "share_file":
        fid = _g_id(p["file_id"]); role = _g_role(p.get("role"))
        _g(f, "POST", "%s/files/%s/permissions" % (G_DRIVE, fid), params={"sendNotificationEmail": "true", "supportsAllDrives": "true"},
           body={"type": "user", "role": role, "emailAddress": _g_email(p["email"])})
        return {"ok": True, "shared_with": p["email"], "as": role}
    raise ValueError("Google Workspace has no action %r." % action)


G_NO_CAL = ("Google Calendar was not ticked when the owner signed in, so agents cannot use it. The owner presses Sign in "
            "again on the Google Workspace card (Connections page) and leaves Calendar ticked.")


def _g_need(f, scope):
    if scope not in (f.get("scopes") or []):
        raise PermissionError(G_NO_CAL)


def _g_eid(v):
    v = str(v or "").strip()
    if not re.match(r"^[A-Za-z0-9_-]{5,200}$", v):
        raise ValueError("event_id must be an id from list_events.")
    return v


def _g_time(v, what):
    v = str(v or "").strip()
    if not re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$", v):
        raise ValueError("%s must be a full time with its offset, e.g. 2026-01-15T14:00:00-05:00." % what)
    return v


def _g_when(v, what):
    """A calendar start or end: a full time with offset, or a plain date for an all-day event."""
    v = str(v or "").strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", v):
        return {"date": v}
    return {"dateTime": _g_time(v, what)}


def _g_event_body(p, new):
    body = {}
    if new or p.get("title") is not None:
        t = str(p.get("title") or "").strip()
        if not t:
            raise ValueError("The event needs a title.")
        body["summary"] = t[:300]
    if new or p.get("start") or p.get("end"):
        if not (p.get("start") and p.get("end")):
            raise ValueError("Give both start and end (a full time with its offset, or a date for an all-day event).")
        body["start"], body["end"] = _g_when(p["start"], "start"), _g_when(p["end"], "end")
        if ("date" in body["start"]) != ("date" in body["end"]):
            raise ValueError("start and end must both be times or both be dates.")
        if (body["start"].get("dateTime") or body["start"].get("date")) > (body["end"].get("dateTime") or body["end"].get("date")) \
                and body["start"].get("dateTime", "Z")[-6:] == body["end"].get("dateTime", "Z")[-6:]:
            raise ValueError("The event ends before it starts.")
    for k, to in (("description", "description"), ("location", "location")):
        if p.get(k) is not None and (new and p.get(k) or not new):
            body[to] = str(p[k])[:8000]
    return body


def _g_guests(v):
    if isinstance(v, str):
        v = [x for x in re.split(r"[,;\s]+", v) if x]
    if not isinstance(v, list) or not v or len(v) > 50:
        raise ValueError("guests is a list of 1 to 50 email addresses.")
    return [_g_email(x) for x in v]


def _g_event(e):
    s, en = e.get("start") or {}, e.get("end") or {}
    out = {"id": e.get("id"), "title": e.get("summary") or "(no title)", "start": s.get("dateTime") or s.get("date"),
           "end": en.get("dateTime") or en.get("date"), "link": e.get("htmlLink")}
    if e.get("location"):
        out["location"] = e["location"]
    if e.get("description"):
        out["description"] = str(e["description"])[:1500]
    if e.get("attendees"):
        out["guests"] = [a.get("email") for a in e["attendees"] if a.get("email")][:50]
    return out


def _xlsx_text(data):
    """The cells of an Excel file as text: one block per tab, one line per row, tabs between cells."""
    import io
    import zipfile
    import html as _html
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        names = z.namelist()

        def read(n):
            if n not in names or z.getinfo(n).file_size > 60 * 1024 * 1024:
                return ""
            return z.read(n).decode("utf-8", "replace")
        shared = ["".join(_html.unescape(t) for t in re.findall(r"<t[^>]*>([^<]*)</t>", si))
                  for si in re.findall(r"<si>(.*?)</si>", read("xl/sharedStrings.xml"), re.S)]
        titles = [_html.unescape(t) for t in re.findall(r"<sheet\b[^>]*\bname=\"([^\"]*)\"", read("xl/workbook.xml"))]
        sheets = sorted((n for n in names if re.match(r"xl/worksheets/sheet\d+\.xml$", n)),
                        key=lambda n: int(re.search(r"(\d+)\.xml$", n).group(1)))
        out, total = [], 0
        for i, n in enumerate(sheets[:20]):
            lines = []
            for row in re.findall(r"<row\b[^>]*>(.*?)</row>", read(n), re.S)[:2000]:
                cells = {}
                for attrs, inner in re.findall(r"<c\b([^>]*?)(?:/>|>(.*?)</c>)", row, re.S):
                    ref = re.search(r"\br=\"([A-Z]+)\d+\"", attrs)
                    if not ref:
                        continue
                    col = 0
                    for ch in ref.group(1):
                        col = col * 26 + ord(ch) - 64
                    kind = (re.search(r"\bt=\"(\w+)\"", attrs) or [None, ""])[1]
                    v = re.search(r"<v>([^<]*)</v>", inner or "")
                    if kind == "s" and v:
                        val = shared[int(v.group(1))] if v.group(1).isdigit() and int(v.group(1)) < len(shared) else ""
                    elif kind == "inlineStr":
                        val = "".join(_html.unescape(t) for t in re.findall(r"<t[^>]*>([^<]*)</t>", inner or ""))
                    else:
                        val = _html.unescape(v.group(1)) if v else ""
                    if col <= 200:
                        cells[col] = val.replace("\t", " ").replace("\n", " ")
                if cells:
                    lines.append("\t".join(cells.get(c, "") for c in range(1, max(cells) + 1)).rstrip())
            if lines:
                block = "## %s\n%s" % (titles[i] if i < len(titles) else "Sheet %d" % (i + 1), "\n".join(lines))
                out.append(block); total += len(block)
            if total > 200000:
                break
        return "\n\n".join(out) or None
    except Exception:
        return None


def _g_role(v):
    role = {"view": "reader", "viewer": "reader", "reader": "reader", "comment": "commenter", "commenter": "commenter",
            "edit": "writer", "editor": "writer", "writer": "writer"}.get(str(v or "viewer").strip().lower())
    if not role:
        raise ValueError("role is viewer, commenter or editor.")
    return role


def _g_email(v):
    v = str(v or "").strip()
    if not re.match(r"^[^@\s,;<>]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$", v):
        raise ValueError("email must be one email address.")
    return v


def _google_describe(f, action, p):
    """For the owner's card: the real file's or event's name, and in plain words exactly what would change."""
    if action in ("create_event_with_guests", "change_event", "delete_event"):
        _g_need(f, G_SCOPE_CAL)
        if action == "create_event_with_guests":
            body = _g_event_body(p, new=True); guests = _g_guests(p.get("guests"))
            return {"target": "%s (new calendar event)" % body["summary"][:120],
                    "detail": "Put it on the calendar from %s to %s and invite %s. Google emails each of them an invitation." % (
                        body["start"].get("dateTime") or body["start"].get("date"), body["end"].get("dateTime") or body["end"].get("date"),
                        ", ".join(guests)[:200]), "state": {}}
        ev = _g_event(_g(f, "GET", "%s/calendars/primary/events/%s" % (G_CAL, _g_eid(p.get("event_id")))))
        target = "%s (calendar event, %s)" % (ev["title"][:120], ev.get("start") or "")
        told = (" Google tells the %d guest%s." % (len(ev["guests"]), "" if len(ev["guests"]) == 1 else "s")) if ev.get("guests") else ""
        if action == "delete_event":
            return {"target": target, "detail": "Remove it from the calendar." + told, "state": {}}
        body = _g_event_body(p, new=False)
        if not body:
            raise ValueError("change_event needs at least one of title, start and end, description, location.")
        bits = []
        if "summary" in body:
            bits.append("rename it to \"%s\"" % body["summary"][:100])
        if "start" in body:
            bits.append("move it to %s until %s" % (body["start"].get("dateTime") or body["start"].get("date"),
                                                     body["end"].get("dateTime") or body["end"].get("date")))
        if "location" in body:
            bits.append("set the place to \"%s\"" % body["location"][:100])
        if "description" in body:
            bits.append("replace its description")
        detail = "; ".join(bits)
        return {"target": target, "detail": detail[0].upper() + detail[1:] + "." + told, "state": {}}
    fid = _g_id(p.get("file_id"))
    m = _g_meta(f, fid)
    if m.get("trashed"):
        raise ValueError("%r is already in the trash." % m.get("name"))
    kind = G_KIND.get(G_NAMES.get(m.get("mimeType") or "", ""), "file")
    target = "%s (%s)" % (m.get("name") or "a file", kind)
    if action == "update_cells":
        rows = _g_rows(p.get("rows")); tab = _g_tab(f, fid, p.get("tab"))
        if not re.match(r"^[A-Za-z]{1,3}\d{1,7}$", str(p.get("start_cell") or "").strip()):
            raise ValueError("start_cell is one cell, like A2.")
        detail = "Write %d row%s over the cells starting at %s on the tab \"%s\". What is in those cells now is replaced. First row: %s" % (
            len(rows), "" if len(rows) == 1 else "s", str(p["start_cell"]).strip().upper(), tab,
            " | ".join(str(c) for c in rows[0])[:160])
    elif action == "replace_text":
        if kind != "Google Doc":
            raise ValueError("replace_text works on a Google Doc; %r is a %s." % (m.get("name"), kind))
        if not str(p.get("find") or ""):
            raise ValueError("replace_text needs find.")
        detail = "Replace every \"%s\" with \"%s\" in the document." % (str(p["find"])[:120], str(p.get("replace") or "")[:120])
    elif action == "rename_file":
        if not str(p.get("name") or "").strip():
            raise ValueError("rename_file needs name.")
        detail = "Rename it to \"%s\"." % str(p["name"])[:160]
    elif action == "move_file":
        dest = _g_meta(f, _g_id(p.get("folder_id"), "folder_id"))
        if dest.get("mimeType") != G_TYPES["folder"]:
            raise ValueError("%r is not a folder." % dest.get("name"))
        detail = "Move it into the folder \"%s\"." % (dest.get("name") or "")[:160]
    elif action == "trash_file":
        detail = "Move it to the Drive trash. Google keeps it there for 30 days, and it can be restored until then."
    elif action == "share_file":
        role = _g_role(p.get("role"))
        detail = "Share it with %s as %s. Google emails them a link." % (
            _g_email(p.get("email")), {"reader": "a viewer", "commenter": "a commenter", "writer": "an editor"}[role])
    else:
        detail = CATALOG["google"]["actions"][action]["desc"]
    if action != "share_file" and not (m.get("capabilities") or {}).get("canEdit", True):
        raise ValueError("This Google account can only view %r, so it cannot be changed." % m.get("name"))
    return {"target": target, "detail": detail, "state": {"modified": m.get("modifiedTime")}}


# --- Microsoft 365 (OneDrive, SharePoint files, Excel, Outlook calendar and mail) -----------
# The same shape as Google: the owner signs in once through an app they register in their own
# Microsoft Entra tenant. What is kept is the app's ids, its secret and a refresh token. Microsoft
# hands back a NEW refresh token each time one is used and lets the old one run out after about
# 90 days, so every renewal is saved (ON_REFRESH, set by the server) or the sign-in would die.
MS_LOGIN = "https://login.microsoftonline.com"
MS_GRAPH = "https://graph.microsoft.com/v1.0"
MS_SCOPE_FILES = "Files.ReadWrite.All"
MS_SCOPE_CAL = "Calendars.ReadWrite"
MS_SCOPE_SEND = "Mail.Send"
# Reading mail goes over IMAP. The permission is added to the app under Microsoft Graph and
# consented to by that name, but the token Outlook's mail servers accept must be asked for
# under their own address, in a request of its own (Microsoft refuses the two mixed).
MS_SCOPE_IMAP_CONSENT = "IMAP.AccessAsUser.All"
MS_SCOPE_IMAP = "https://outlook.office.com/IMAP.AccessAsUser.All"
MS_GRAPH_SCOPES = ["User.Read", MS_SCOPE_FILES, MS_SCOPE_CAL, MS_SCOPE_SEND]
MS_PERSONAL_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad"
MS_GUID = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
MS_REF = re.compile(r"^[A-Za-z0-9!_.%-]{3,200}:[A-Za-z0-9!_.%-]{3,200}$")
MS_SIGNED_OUT = ("The Microsoft sign-in has expired or was withdrawn. The owner signs in again on the Connections page, "
                 "on the Microsoft 365 card.")
MS_NO_CAL = ("The calendar permission was not granted when the owner signed in with Microsoft, so agents cannot use it. The "
             "owner presses Sign in again on the Microsoft 365 card (Connections page) and accepts every permission.")
MS_KINDS = {"docx": "word", "doc": "word", "xlsx": "excel", "xls": "excel", "xlsm": "excel", "pptx": "powerpoint", "ppt": "powerpoint",
            "pdf": "pdf", "png": "picture", "jpg": "picture", "jpeg": "picture", "gif": "picture", "webp": "picture",
            "txt": "text", "md": "text", "csv": "text", "json": "text", "xml": "text", "yaml": "text", "yml": "text", "log": "text"}
MS_KIND_WORDS = {"word": "Word document", "excel": "Excel workbook", "powerpoint": "PowerPoint deck", "pdf": "PDF", "folder": "folder",
                 "picture": "picture", "text": "text file"}
MS_PIC_MIME = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"}
MS_SELECT = "id,name,size,webUrl,lastModifiedDateTime,parentReference,file,folder,createdBy,deleted"
ON_REFRESH = None           # set by the server: save a renewed refresh token
_MS_TOKENS = {}


def ms_tenant(v):
    """The tenant part of Microsoft's sign-in address: a directory id, or 'common' when left blank."""
    v = str(v or "").strip().lower()
    if not v or v in ("common", "organizations", "consumers"):
        return v or "common"
    if not MS_GUID.match(v):
        raise ValueError("The Directory (tenant) ID is a value like 1b2c3d4e-0000-0000-0000-000000000000 from the app's "
                         "Overview page in Microsoft Entra. Leave it empty if the app allows accounts in any organization.")
    return v


def _ms_graph_scopes(mail):
    return [s for s in MS_GRAPH_SCOPES if mail or s != MS_SCOPE_SEND]


def ms_auth_url(client_id, tenant, redirect, state, mail=True):
    scopes = ["offline_access", "openid", "email"] + _ms_graph_scopes(mail) + ([MS_SCOPE_IMAP_CONSENT] if mail else [])
    return "%s/%s/oauth2/v2.0/authorize?%s" % (MS_LOGIN, ms_tenant(tenant), urllib.parse.urlencode({
        "client_id": client_id, "redirect_uri": redirect, "response_type": "code", "response_mode": "query",
        "scope": " ".join(scopes), "prompt": "select_account", "state": state}))


def _ms_why(j, st):
    """Microsoft's refusal in plain words."""
    desc = str((j or {}).get("error_description") or (j or {}).get("error") or "status %s" % st)
    code = (re.search(r"AADSTS\d+", desc) or [""])[0] if isinstance(desc, str) else ""
    if code in ("AADSTS7000215", "AADSTS7000222") or (j or {}).get("error") == "invalid_client":
        return ("the client secret is not right or has run out. Copy the secret's Value (not its Secret ID) from Certificates & "
                "secrets in Microsoft Entra, or make a new one")
    if code == "AADSTS50011" or "redirect" in desc.lower():
        return "the redirect address on the app in Microsoft Entra does not match the one on this card"
    if code in ("AADSTS700016", "AADSTS90002"):
        return "Microsoft does not know that Application (client) ID in that directory. Check both ids"
    if code == "AADSTS50194":
        return "this app only allows accounts from its own directory: fill in the Directory (tenant) ID on the card"
    if code in ("AADSTS65001", "AADSTS90094"):
        return "an administrator of the Microsoft 365 organization has to approve the app's permissions first"
    return desc.split("\r\n")[0][:240]


def _ms_token(f, data):
    st, _h, text = _g_http("POST", "%s/%s/oauth2/v2.0/token" % (MS_LOGIN, ms_tenant(f.get("tenant"))),
                           data=dict(data, client_id=f["client_id"], client_secret=f["client_secret"]))
    try:
        j = json.loads(text)
    except Exception:
        j = {}
    return st, (j if isinstance(j, dict) else {})


def ms_exchange(f, code, redirect, mail=True):
    """Swap the one-time code from the sign-in for a lasting refresh token. Returns the token answer."""
    st, j = _ms_token(f, {"code": code, "redirect_uri": redirect, "grant_type": "authorization_code",
                          "scope": " ".join(["offline_access", "openid", "email"] + _ms_graph_scopes(mail) + ([MS_SCOPE_IMAP_CONSENT] if mail else []))})
    if st >= 400 or not j.get("access_token"):
        raise RuntimeError("Microsoft did not complete the sign-in: %s." % _scrub(_ms_why(j, st), [f.get("client_secret"), code])[:300])
    return j


def _ms_access(f, what="graph"):
    """A working access token: for Microsoft Graph, or (what='mail') for Outlook's mail servers.
    Made from the refresh token and kept in memory until nearly spent. A renewed refresh token is saved."""
    key = hashlib.sha256((f.get("client_id", "") + "|" + what + "|" + str(f.get("email") or "")).encode()).hexdigest()
    tok = _MS_TOKENS.get(key)
    if tok and tok[1] > time.time() + 60 and tok[2] == f.get("client_secret"):
        return tok[0]
    if not f.get("refresh_token"):
        raise RuntimeError(MS_SIGNED_OUT)
    scope = MS_SCOPE_IMAP if what == "mail" else " ".join("https://graph.microsoft.com/" + s for s in (f.get("scopes") or MS_GRAPH_SCOPES))
    st, j = _ms_token(f, {"refresh_token": f["refresh_token"], "grant_type": "refresh_token", "scope": scope + " offline_access"})
    if st >= 400 or not j.get("access_token"):
        _MS_TOKENS.pop(key, None)
        if j.get("error") in ("invalid_grant", "interaction_required", "consent_required"):
            raise RuntimeError(MS_SIGNED_OUT if what != "mail" else
                               "Microsoft did not give access to this mailbox with the saved sign-in. The owner presses Sign in "
                               "again on the Microsoft 365 card and leaves Outlook mail ticked.")
        if j.get("error") in ("invalid_client", "unauthorized_client"):
            raise RuntimeError("Microsoft refused the app's client secret: it has probably run out. The owner makes a new secret "
                               "in Microsoft Entra and signs in again on the Microsoft 365 card.")
        raise RuntimeError("Microsoft could not be reached to renew the sign-in (status %s). Try again shortly." % st)
    new = j.get("refresh_token")
    if new and new != f.get("refresh_token"):
        f["refresh_token"] = new
        if ON_REFRESH:
            try:
                ON_REFRESH("microsoft", new)
            except Exception:
                pass
    _MS_TOKENS[key] = (j["access_token"], time.time() + int(j.get("expires_in") or 3000), f.get("client_secret"))
    return j["access_token"]


def _m(f, method, url, params=None, body=None, text=False, binary=False, content=None, ctype=None, headers=None):
    """One signed call to Microsoft Graph. JSON back; the raw text when text=True; the bytes when binary=True."""
    if not url.startswith("https://"):
        url = MS_GRAPH + url

    def send():
        hd = dict(_bearer(_ms_access(f)), Accept="application/json", **(headers or {}))
        if ctype:
            hd["Content-Type"] = ctype
        return _g_http(method, url, headers=hd, params=params, json_body=body, content=content, raw=binary)
    st, hd, raw = send()
    if st == 401:
        _MS_TOKENS.clear()
        st, hd, raw = send()
    if st >= 400:
        try:
            e = json.loads(raw).get("error") or {}
            code, msg = (str(e.get("code") or ""), str(e.get("message") or "")) if isinstance(e, dict) else ("", str(e))
        except Exception:
            code, msg = "", str(raw)[:200]
        cal = "/events" in url or "/calendar" in url
        if st == 404 or code in ("itemNotFound", "ErrorItemNotFound"):
            raise ValueError("There is no calendar event with that id. Use list_events to get the id." if cal else
                             "Microsoft has no file with that id that this account can open. Use find_files to get the id.")
        if st == 403 and cal:
            raise PermissionError(MS_NO_CAL)
        if st == 403 or code in ("accessDenied", "ErrorAccessDenied"):
            raise PermissionError("Microsoft refused: this account may only view that, or the organization does not allow it (%s)." % msg[:160])
        if st in (423, 409) and code in ("resourceLocked", "notAllowed", "nameAlreadyExists", "EditModeCannotAcquireLockTooManyRequests"):
            raise RuntimeError("Microsoft says that file is locked or the name is taken (%s). If someone has it open, try again "
                               "when they have closed it." % msg[:160])
        if st in (429, 503, 504):
            raise RuntimeError("Microsoft is limiting requests or busy right now. Wait a minute and try once more.")
        raise RuntimeError("Microsoft answered %s: %s" % (st, (code + " " + msg).strip()[:300]))
    if text or binary:
        return raw
    try:
        return json.loads(raw) if str(raw).strip() else {}
    except Exception:
        return {"text": str(raw)[:4000]}


def _m_ref(f, v, what="file_id"):
    """(drive id, item id) from an id given by find_files, or from a OneDrive or SharePoint link."""
    v = str(v or "").strip()
    if re.match(r"^https://[A-Za-z0-9.-]+\.(sharepoint\.com|live\.com|1drv\.ms|onedrive\.com)/", v, re.I) or v.lower().startswith("https://1drv.ms/"):
        enc = "u!" + base64.urlsafe_b64encode(v.encode()).decode().rstrip("=")
        x = _m(f, "GET", "/shares/%s/driveItem" % enc, params={"$select": MS_SELECT})
        return (x.get("parentReference") or {}).get("driveId"), x.get("id")
    if not MS_REF.match(v):
        raise ValueError("%s must be an id from find_files, or a OneDrive or SharePoint link to the file." % what)
    d, i = v.split(":", 1)
    return d, i


def _m_path(ref):
    return "/drives/%s/items/%s" % (urllib.parse.quote(ref[0], safe="!"), urllib.parse.quote(ref[1], safe="!"))


def _m_ext(name):
    return (str(name or "").rsplit(".", 1)[1].lower() if "." in str(name or "") else "")


def _m_kind(x):
    if x.get("folder") is not None:
        return "folder"
    ext = _m_ext(x.get("name"))
    return MS_KINDS.get(ext, ext or "file")


def _m_file(x):
    pr = x.get("parentReference") or {}
    out = {"id": "%s:%s" % (pr.get("driveId") or "", x.get("id") or ""), "name": x.get("name"), "type": _m_kind(x),
           "modified": x.get("lastModifiedDateTime"), "link": x.get("webUrl")}
    who = ((x.get("createdBy") or {}).get("user") or {}).get("displayName")
    if who:
        out["owner"] = who
    if x.get("size") is not None and x.get("folder") is None:
        out["bytes"] = int(x["size"])
    if pr.get("id") and pr.get("driveId"):
        out["folder_id"] = "%s:%s" % (pr["driveId"], pr["id"])
    if pr.get("siteId") or "sharepoint" in str(x.get("webUrl") or "") and "-my.sharepoint" not in str(x.get("webUrl") or ""):
        out["where"] = "SharePoint"
    return out


def _m_meta(f, ref):
    return _m(f, "GET", _m_path(ref), params={"$select": MS_SELECT})


def _m_name(v, what="name"):
    v = re.sub(r'[\\/:*?"<>|\x00-\x1f]', " ", str(v or "")).strip().strip(".")[:200]
    if not v:
        raise ValueError("%s is needed, and cannot be only symbols." % what)
    return v


def _m_col(n):
    s = ""
    while n > 0:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def _m_cell(v):
    m = re.match(r"^([A-Za-z]{1,3})(\d{1,7})$", str(v or "").strip())
    if not m:
        raise ValueError("start_cell is one cell, like A2: the rows are written from there, over what is in those cells.")
    col = 0
    for ch in m.group(1).upper():
        col = col * 26 + ord(ch) - 64
    return col, int(m.group(2))


def _m_square(rows):
    w = max(len(r) for r in rows)
    return [list(r) + [""] * (w - len(r)) for r in rows], w


def _m_sheet(f, ref, tab):
    """(tab name, url of that worksheet) for an Excel workbook: the tab named, or the first one."""
    j = _m(f, "GET", _m_path(ref) + "/workbook/worksheets", params={"$select": "name,position,visibility"})
    names = [x.get("name") for x in sorted(j.get("value") or [], key=lambda x: x.get("position") or 0)]
    if tab and tab not in names:
        raise ValueError("That workbook has no tab named %r. Its tabs: %s." % (tab, ", ".join(names)))
    if not names:
        raise ValueError("That workbook has no tabs.")
    name = tab or names[0]
    return name, "%s/workbook/worksheets('%s')" % (_m_path(ref), urllib.parse.quote(name.replace("'", "''"), safe=""))


def _m_excel(f, ref):
    m = _m_meta(f, ref)
    if _m_ext(m.get("name")) not in ("xlsx", "xlsm"):
        raise ValueError("%r is not an Excel workbook (.xlsx)." % m.get("name"))
    return m


def _xml(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def _clean_xml(s):
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(s))


def _zip(parts):
    import io
    import zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, text in parts:
            z.writestr(name, text)
    return buf.getvalue()


_OOXML_RELS = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
               '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="%s"/></Relationships>')


def _xlsx_make(rows):
    """A plain Excel workbook with one tab holding these rows."""
    out = []
    for r, row in enumerate(rows or [], 1):
        cells = []
        for c, v in enumerate(row, 1):
            ref = "%s%d" % (_m_col(c), r)
            if isinstance(v, bool):
                cells.append('<c r="%s" t="b"><v>%d</v></c>' % (ref, 1 if v else 0))
            elif isinstance(v, (int, float)):
                cells.append('<c r="%s"><v>%s</v></c>' % (ref, repr(v)))
            elif v not in (None, ""):
                cells.append('<c r="%s" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>' % (ref, _xml(_clean_xml(v))[:32000]))
        out.append('<row r="%d">%s</row>' % (r, "".join(cells)))
    head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    return _zip([
        ("[Content_Types].xml", head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
         '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
         '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
         '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
        ("_rels/.rels", _OOXML_RELS % "xl/workbook.xml"),
        ("xl/workbook.xml", head + '<workbook %s xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
         '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>' % ns),
        ("xl/_rels/workbook.xml.rels", head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
         '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
        ("xl/worksheets/sheet1.xml", head + '<worksheet %s><sheetData>%s</sheetData></worksheet>' % (ns, "".join(out)))])


def _docx_make(text):
    """A plain Word document: one paragraph per line of text."""
    paras = "".join('<w:p><w:r><w:t xml:space="preserve">%s</w:t></w:r></w:p>' % _xml(_clean_xml(line)) if line else "<w:p/>"
                    for line in str(text or "").replace("\r\n", "\n").split("\n"))
    head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    return _zip([
        ("[Content_Types].xml", head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
         '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
         '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
        ("_rels/.rels", _OOXML_RELS % "word/document.xml"),
        ("word/document.xml", head + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>%s'
         '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>' % paras)])


def _m_put(f, folder_id, name, blob, mime):
    """Save bytes as a new file. A name that is taken gets a number added; nothing is overwritten."""
    if folder_id:
        d = _m_ref(f, folder_id, "folder_id")
        base = "%s:/%s:/content" % (_m_path(d), urllib.parse.quote(name, safe=""))
    else:
        base = "/me/drive/root:/%s:/content" % urllib.parse.quote(name, safe="")
    return _m(f, "PUT", base, params={"@microsoft.graph.conflictBehavior": "rename"}, content=blob, ctype=mime or "application/octet-stream")


def _m_utc(v, what):
    """A full time with its offset, as Microsoft wants it: UTC, no offset."""
    import datetime as _dt
    v = _g_time(v, what)
    t = _dt.datetime.fromisoformat(v.replace("Z", "+00:00"))
    return t.astimezone(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


def _m_when(start, end):
    """(isAllDay, start, end) for an event from two times, or two dates for an all-day event."""
    import datetime as _dt
    s, e = str(start or "").strip(), str(end or "").strip()
    day = re.compile(r"^\d{4}-\d{2}-\d{2}$")
    if bool(day.match(s)) != bool(day.match(e)):
        raise ValueError("start and end must both be times or both be dates.")
    if day.match(s):
        d1, d2 = _dt.date.fromisoformat(s), _dt.date.fromisoformat(e)
        if d2 < d1:
            raise ValueError("The event ends before it starts.")
        d2 = d2 + _dt.timedelta(days=1)             # Microsoft's all-day events end at the next midnight
        return True, {"dateTime": d1.isoformat() + "T00:00:00", "timeZone": "UTC"}, {"dateTime": d2.isoformat() + "T00:00:00", "timeZone": "UTC"}
    a, b = _m_utc(s, "start"), _m_utc(e, "end")
    if b < a:
        raise ValueError("The event ends before it starts.")
    return False, {"dateTime": a, "timeZone": "UTC"}, {"dateTime": b, "timeZone": "UTC"}


def _m_event_body(p, new):
    body = {}
    if new or p.get("title") is not None:
        t = str(p.get("title") or "").strip()
        if not t:
            raise ValueError("The event needs a title.")
        body["subject"] = t[:300]
    if new or p.get("start") or p.get("end"):
        if not (p.get("start") and p.get("end")):
            raise ValueError("Give both start and end (a full time with its offset, or a date for an all-day event).")
        body["isAllDay"], body["start"], body["end"] = _m_when(p["start"], p["end"])
    if p.get("description") is not None and (p.get("description") or not new):
        body["body"] = {"contentType": "text", "content": str(p["description"])[:8000]}
    if p.get("location") is not None and (p.get("location") or not new):
        body["location"] = {"displayName": str(p["location"])[:300]}
    return body


def _m_event(e):
    import datetime as _dt

    def when(x, end=False):
        v = str((x or {}).get("dateTime") or "")[:19]
        if not v:
            return None
        if e.get("isAllDay"):
            d = _dt.date.fromisoformat(v[:10])
            return (d - _dt.timedelta(days=1) if end and str((e.get("start") or {}).get("dateTime") or "")[:10] != v[:10] else d).isoformat()
        return v + "Z"
    out = {"id": e.get("id"), "title": e.get("subject") or "(no title)", "start": when(e.get("start")), "end": when(e.get("end"), True),
           "link": e.get("webLink")}
    if (e.get("location") or {}).get("displayName"):
        out["location"] = e["location"]["displayName"]
    if e.get("bodyPreview"):
        out["description"] = str(e["bodyPreview"])[:1500]
    guests = [((a.get("emailAddress") or {}).get("address")) for a in e.get("attendees") or []]
    if [g for g in guests if g]:
        out["guests"] = [g for g in guests if g][:50]
    return out


MS_EVENT_SELECT = "id,subject,start,end,isAllDay,webLink,location,bodyPreview,attendees,isCancelled"
MS_UTC = {"Prefer": 'outlook.timezone="UTC"'}


def _m_eid(v):
    v = str(v or "").strip()
    if not re.match(r"^[A-Za-z0-9_=-]{10,600}$", v):
        raise ValueError("event_id must be an id from list_events.")
    return v


def _m_need(f, scope):
    if scope not in (f.get("scopes") or []):
        raise PermissionError(MS_NO_CAL)


def _m_events(f, start, end, limit):
    j = _m(f, "GET", "/me/calendarView", headers=MS_UTC, params={
        "startDateTime": start, "endDateTime": end, "$orderby": "start/dateTime", "$top": max(1, min(int(limit), 250)),
        "$select": MS_EVENT_SELECT})
    return [_m_event(e) for e in j.get("value") or [] if not e.get("isCancelled")]


def _microsoft_run(f, action, p):
    if action == "find_files":
        limit = max(1, min(int(p.get("limit") or 25), 100))
        q = str(p.get("query") or "").strip()[:200]
        note = ""
        if p.get("folder_id"):
            d = _m_ref(f, p["folder_id"], "folder_id")
            if q:
                j = _m(f, "GET", "%s/search(q='%s')" % (_m_path(d), urllib.parse.quote(q.replace("'", "''"), safe="")), params={"$top": 200, "$select": MS_SELECT})
            else:
                j = _m(f, "GET", _m_path(d) + "/children", params={"$top": 200, "$select": MS_SELECT})
            items = j.get("value") or []
        elif q and not f.get("personal"):
            # A work or school account: one search over OneDrive and every SharePoint library the owner can open.
            j = _m(f, "POST", "/search/query", body={"requests": [{"entityTypes": ["driveItem"], "query": {"queryString": q}, "from": 0, "size": 100}]})
            items = []
            for box in ((j.get("value") or [{}])[0].get("hitsContainers") or []):
                items += [h.get("resource") or {} for h in box.get("hits") or []]
        elif q:
            j = _m(f, "GET", "/me/drive/root/search(q='%s')" % urllib.parse.quote(q.replace("'", "''"), safe=""), params={"$top": 200, "$select": MS_SELECT})
            items = j.get("value") or []
        else:
            j = _m(f, "GET", "/me/drive/root/children", params={"$top": 200, "$select": MS_SELECT})
            items = j.get("value") or []
            note = "This is the top folder of OneDrive, newest first. Give query to search everything, or folder_id to look inside a folder."
        got = [_m_file(x) for x in items if x.get("id") and not x.get("deleted")]
        if p.get("type"):
            want = str(p["type"]).strip().lower()
            if want not in MS_KIND_WORDS:
                raise ValueError("type is one of: %s." % ", ".join(sorted(MS_KIND_WORDS)))
            got = [x for x in got if x["type"] == want]
        got.sort(key=lambda x: str(x.get("modified") or ""), reverse=True)
        got = got[:limit]
        return {"files": got, "count": len(got), "note": note if got else "Nothing matched. Try fewer or different words."}
    if action == "file_info":
        return _m_file(_m_meta(f, _m_ref(f, p["file_id"])))
    if action == "read_file":
        ref = _m_ref(f, p["file_id"]); m = _m_meta(f, ref); kind = _m_kind(m); ext = _m_ext(m.get("name")); size = int(m.get("size") or 0)
        if kind == "folder":
            raise ValueError("%r is a folder: use find_files with folder_id to list it." % m.get("name"))
        if kind == "picture":
            if size > G_IMAGE_MAX:
                raise ValueError("%r is a picture too large to show here (%s MB; the most is %d MB)." % (
                    m.get("name"), round(size / 1048576.0, 1), G_IMAGE_MAX // 1048576))
            pic = _m(f, "GET", _m_path(ref) + "/content", binary=True)
            return {"name": m.get("name"), "link": m.get("webUrl"), "_image": (MS_PIC_MIME[ext], base64.b64encode(pic).decode()),
                    "note": "This is a picture: it is attached to this answer for you to look at. If you cannot see pictures, "
                            "say so plainly instead of guessing what it shows."}
        if kind == "text":
            if size > 2000000:
                raise ValueError("%r is too large to read here (%s bytes)." % (m.get("name"), size))
            body = _m(f, "GET", _m_path(ref) + "/content", binary=True).decode("utf-8", "replace")
        elif ext in ("docx", "pptx", "pdf", "xlsx", "xlsm"):
            if size > G_FILE_MAX:
                raise ValueError("%r is too large to read here (%s MB; the most is %d MB)." % (
                    m.get("name"), round(size / 1048576.0, 1), G_FILE_MAX // 1048576))
            blob = _m(f, "GET", _m_path(ref) + "/content", binary=True)
            body = _xlsx_text(blob) if ext in ("xlsx", "xlsm") else (EXTRACT("file." + ext, blob) if EXTRACT else None)
            if not body:
                raise ValueError("%r has no text that can be read%s." % (m.get("name"), (
                    ": it looks like a scan, which is pictures of pages" if ext == "pdf" else "")))
        else:
            raise ValueError("%r is a %s file, which cannot be read here. Word (.docx), Excel (.xlsx), PowerPoint (.pptx) and PDF files, "
                             "pictures and plain text files can." % (m.get("name"), ext or "kind of"))
        body = body.lstrip("\ufeff")
        cut = len(body) > 24000
        return {"name": m.get("name"), "link": m.get("webUrl"), "text": body[:24000],
                "note": ("Cut at 24,000 of %s characters." % format(len(body), ",")) if cut else ""}
    if action == "sheet_info":
        ref = _m_ref(f, p["file_id"]); m = _m_excel(f, ref)
        j = _m(f, "GET", _m_path(ref) + "/workbook/worksheets", params={"$select": "name,position,visibility"})
        tabs = []
        for x in sorted(j.get("value") or [], key=lambda x: x.get("position") or 0)[:30]:
            url = "%s/workbook/worksheets('%s')" % (_m_path(ref), urllib.parse.quote(str(x.get("name")).replace("'", "''"), safe=""))
            u = _m(f, "GET", url + "/usedRange(valuesOnly=true)", params={"$select": "address,rowCount,columnCount"})
            tabs.append({"tab": x.get("name"), "rows": u.get("rowCount"), "columns": u.get("columnCount")})
        return {"name": m.get("name"), "link": m.get("webUrl"), "tabs": tabs}
    if action == "read_sheet":
        ref = _m_ref(f, p["file_id"]); _m_excel(f, ref); tab, url = _m_sheet(f, ref, p.get("tab"))
        cells = str(p.get("cells") or "").strip()
        if cells and not re.match(r"^[A-Za-z]{1,3}\d{0,7}(:[A-Za-z]{1,3}\d{0,7})?$", cells):
            raise ValueError("cells looks like A1:F50 or A:C (no tab name: give that in tab).")
        j = _m(f, "GET", url + ("/range(address='%s')" % cells if cells else "/usedRange(valuesOnly=true)"), params={"$select": "address,values"})
        rows = j.get("values") or []
        while rows and all(c in ("", None) for c in rows[-1]):
            rows.pop()
        cut = len(rows) > 500
        return {"tab": tab, "range": j.get("address"), "rows": rows[:500], "row_count": len(rows),
                "note": "Showing the first 500 rows. Ask for a cells range to see the rest." if cut else ""}
    if action == "list_events":
        _m_need(f, MS_SCOPE_CAL)
        start = _m_utc(p["from"], "from") if p.get("from") else time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())
        end = _m_utc(p["to"], "to") if p.get("to") else time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() + 60 * 86400))
        got = _m_events(f, start, end, 250)
        if p.get("query"):
            w = str(p["query"]).lower()
            got = [e for e in got if w in (e["title"] + " " + e.get("description", "") + " " + e.get("location", "")).lower()]
        got = got[:max(1, min(int(p.get("limit") or 25), 100))]
        return {"events": got, "count": len(got), "timezone": "UTC",
                "note": "" if got else "Nothing on the calendar in that time (the next 60 days if no end was given)."}
    # ---- additions: nothing that exists is changed ----
    if action == "create_folder":
        body = {"name": _m_name(p["name"]), "folder": {}, "@microsoft.graph.conflictBehavior": "rename"}
        where = (_m_path(_m_ref(f, p["parent_id"], "parent_id")) + "/children") if p.get("parent_id") else "/me/drive/root/children"
        return _m_file(_m(f, "POST", where, body=body))
    if action == "create_doc":
        name = _m_name(p["title"], "title")
        return _m_file(_m_put(f, p.get("folder_id"), name if name.lower().endswith(".docx") else name + ".docx", _docx_make(str(p.get("text") or "")[:400000]),
                              "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
    if action == "create_sheet":
        name = _m_name(p["title"], "title")
        rows = _g_rows(p["rows"]) if p.get("rows") else []
        return _m_file(_m_put(f, p.get("folder_id"), name if name.lower().endswith(".xlsx") else name + ".xlsx", _xlsx_make(rows),
                              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
    if action == "upload_file":
        if not FILE_SOURCE:
            raise RuntimeError("Uploading is not available on this install.")
        name, mime, blob = FILE_SOURCE(p)
        if len(blob) > G_FILE_MAX:
            raise ValueError("%r is too large to upload from here (%s MB; the most is %d MB)." % (
                name, round(len(blob) / 1048576.0, 1), G_FILE_MAX // 1048576))
        return _m_file(_m_put(f, p.get("folder_id"), _m_name(p.get("name") or name), blob, mime))
    if action == "append_rows":
        ref = _m_ref(f, p["file_id"]); _m_excel(f, ref); rows, width = _m_square(_g_rows(p["rows"])); tab, url = _m_sheet(f, ref, p.get("tab"))
        u = _m(f, "GET", url + "/usedRange(valuesOnly=true)", params={"$select": "address,rowIndex,rowCount,values"})
        vals = u.get("values") or []
        empty = not vals or all(c in ("", None) for r in vals for c in r)
        first = 1 if empty else int(u.get("rowIndex") or 0) + int(u.get("rowCount") or 0) + 1
        addr = "A%d:%s%d" % (first, _m_col(width), first + len(rows) - 1)
        _m(f, "PATCH", url + "/range(address='%s')" % addr, body={"values": rows})
        return {"ok": True, "tab": tab, "added_rows": len(rows), "where": "%s!%s" % (tab, addr)}
    if action in ("create_event", "create_event_with_guests"):
        _m_need(f, MS_SCOPE_CAL)
        body = _m_event_body(p, new=True)
        if action == "create_event_with_guests":
            body["attendees"] = [{"emailAddress": {"address": x}, "type": "required"} for x in _g_guests(p.get("guests"))]
        return _m_event(_m(f, "POST", "/me/events", body=body, headers=MS_UTC))
    # ---- changes the owner approves first ----
    if action == "change_event":
        _m_need(f, MS_SCOPE_CAL)
        body = _m_event_body(p, new=False)
        if not body:
            raise ValueError("change_event needs at least one of title, start and end, description, location.")
        return _m_event(_m(f, "PATCH", "/me/events/" + _m_eid(p["event_id"]), body=body, headers=MS_UTC))
    if action == "delete_event":
        _m_need(f, MS_SCOPE_CAL)
        _m(f, "DELETE", "/me/events/" + _m_eid(p["event_id"]))
        return {"ok": True, "deleted": p["event_id"]}
    if action == "update_cells":
        ref = _m_ref(f, p["file_id"]); _m_excel(f, ref); rows, width = _m_square(_g_rows(p["rows"])); tab, url = _m_sheet(f, ref, p.get("tab"))
        col, row = _m_cell(p["start_cell"])
        addr = "%s%d:%s%d" % (_m_col(col), row, _m_col(col + width - 1), row + len(rows) - 1)
        _m(f, "PATCH", url + "/range(address='%s')" % addr, body={"values": rows})
        return {"ok": True, "changed": "%s!%s" % (tab, addr), "cells": width * len(rows)}
    if action == "rename_file":
        return _m_file(_m(f, "PATCH", _m_path(_m_ref(f, p["file_id"])), body={"name": _m_name(p["name"])}))
    if action == "move_file":
        ref = _m_ref(f, p["file_id"]); dest = _m_ref(f, p["folder_id"], "folder_id")
        if dest[0] != ref[0]:
            raise ValueError("That folder is in a different library from the file. A file can only be moved within its own OneDrive or SharePoint library.")
        return _m_file(_m(f, "PATCH", _m_path(ref), body={"parentReference": {"id": dest[1]}}))
    if action == "trash_file":
        ref = _m_ref(f, p["file_id"])
        _m(f, "DELETE", _m_path(ref))
        return {"ok": True, "trashed": "%s:%s" % ref}
    if action == "share_file":
        ref = _m_ref(f, p["file_id"]); role = _m_role(p.get("role"))
        _m(f, "POST", _m_path(ref) + "/invite", body={"recipients": [{"email": _g_email(p["email"])}], "roles": [role],
                                                       "requireSignIn": True, "sendInvitation": True})
        return {"ok": True, "shared_with": p["email"], "as": "viewer" if role == "read" else "editor"}
    raise ValueError("Microsoft 365 has no action %r." % action)


def _m_role(v):
    role = {"view": "read", "viewer": "read", "reader": "read", "read": "read", "edit": "write", "editor": "write", "writer": "write",
            "write": "write"}.get(str(v or "viewer").strip().lower())
    if not role:
        raise ValueError("role is viewer or editor.")
    return role


def _microsoft_describe(f, action, p):
    """For the owner's card: the real file's or event's name, and in plain words exactly what would change."""
    if action in ("create_event_with_guests", "change_event", "delete_event"):
        _m_need(f, MS_SCOPE_CAL)
        if action == "create_event_with_guests":
            body = _m_event_body(p, new=True); guests = _g_guests(p.get("guests"))
            return {"target": "%s (new calendar event)" % body["subject"][:120],
                    "detail": "Put it on the calendar from %s to %s and invite %s. Microsoft emails each of them an invitation." % (
                        p.get("start"), p.get("end"), ", ".join(guests)[:200]), "state": {}}
        ev = _m_event(_m(f, "GET", "/me/events/" + _m_eid(p.get("event_id")), params={"$select": MS_EVENT_SELECT}, headers=MS_UTC))
        target = "%s (calendar event, %s)" % (ev["title"][:120], ev.get("start") or "")
        n = len(ev.get("guests") or [])
        told = (" Microsoft tells the %d guest%s." % (n, "" if n == 1 else "s")) if n else ""
        if action == "delete_event":
            return {"target": target, "detail": "Remove it from the calendar." + told, "state": {}}
        body = _m_event_body(p, new=False)
        if not body:
            raise ValueError("change_event needs at least one of title, start and end, description, location.")
        bits = []
        if "subject" in body:
            bits.append("rename it to \"%s\"" % body["subject"][:100])
        if "start" in body:
            bits.append("move it to %s until %s" % (p.get("start"), p.get("end")))
        if "location" in body:
            bits.append("set the place to \"%s\"" % body["location"]["displayName"][:100])
        if "body" in body:
            bits.append("replace its description")
        detail = "; ".join(bits)
        return {"target": target, "detail": detail[0].upper() + detail[1:] + "." + told, "state": {}}
    ref = _m_ref(f, p.get("file_id"))
    m = _m_meta(f, ref)
    kind = MS_KIND_WORDS.get(_m_kind(m), "file")
    target = "%s (%s%s)" % (m.get("name") or "a file", kind, ", SharePoint" if _m_file(m).get("where") else "")
    if action == "update_cells":
        _m_excel(f, ref)
        rows, width = _m_square(_g_rows(p.get("rows"))); tab, _u = _m_sheet(f, ref, p.get("tab")); col, row = _m_cell(p.get("start_cell"))
        detail = "Write %d row%s over the cells starting at %s%d on the tab \"%s\". What is in those cells now is replaced. First row: %s" % (
            len(rows), "" if len(rows) == 1 else "s", _m_col(col), row, tab, " | ".join(str(c) for c in rows[0])[:160])
    elif action == "rename_file":
        detail = "Rename it to \"%s\"." % _m_name(p.get("name"))[:160]
    elif action == "move_file":
        dref = _m_ref(f, p.get("folder_id"), "folder_id")
        dest = _m_meta(f, dref)
        if dest.get("folder") is None:
            raise ValueError("%r is not a folder." % dest.get("name"))
        if dref[0] != ref[0]:
            raise ValueError("That folder is in a different library from the file. A file can only be moved within its own OneDrive or SharePoint library.")
        detail = "Move it into the folder \"%s\"." % (dest.get("name") or "")[:160]
    elif action == "trash_file":
        detail = ("Move it to the recycle bin. Microsoft keeps it there for a limited time (about 30 days on a personal OneDrive, "
                  "93 days at work), and it can be restored until then.%s" % (" Everything inside the folder goes with it." if kind == "folder" else ""))
    elif action == "share_file":
        detail = "Share it with %s as %s. Microsoft emails them a link, and they must sign in to open it." % (
            _g_email(p.get("email")), "a viewer" if _m_role(p.get("role")) == "read" else "an editor")
    else:
        detail = CATALOG["microsoft"]["actions"][action]["desc"]
    return {"target": target, "detail": detail, "state": {"modified": m.get("lastModifiedDateTime")}}


def microsoft_events(fields, limit=200, days=45):
    """Upcoming events for the Bookings page, as {title, start, who}."""
    _m_need(fields, MS_SCOPE_CAL)
    got = _m_events(fields, time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()),
                    time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() + days * 86400)), limit)
    return [{"title": e["title"], "start": e["start"], "who": ", ".join(e.get("guests") or [])[:120]} for e in got]


def microsoft_send_mime(fields, mime_bytes):
    """Send one finished email (already approved by the owner) as the signed-in account. It lands in Sent Items."""
    _m(fields, "POST", "/me/sendMail", content=base64.b64encode(mime_bytes), ctype="text/plain", text=True)



CATALOG = {
    "google": {
        "label": "Google Workspace", "category": "Docs & knowledge",
        "about": "Google Drive, Docs, Sheets and Calendar: find and read files, create documents and spreadsheets, add rows, see and add events. The same sign-in can power a Gmail mailbox.",
        "oauth": "google", "extra_secrets": ["refresh_token"], "n8n": None,
        "fields": [{"key": "client_id", "label": "Client ID", "placeholder": "...apps.googleusercontent.com"},
                   {"key": "client_secret", "label": "Client secret", "secret": True, "placeholder": "GOCSPX-..."}],
        "steps": ["In Google Cloud Console (console.cloud.google.com) pick or create a project. Under APIs & Services > Library switch on Google Drive API, Google Docs API, Google Sheets API and Google Calendar API.",
                  "Under Google Auth Platform (OAuth consent screen), set the app up as External, add the Google account whose Drive this is under Audience > Test users, then press Publish app so the sign-in does not lapse after a week.",
                  "Under Clients (Credentials), create an OAuth client ID of type Web application. Add the redirect address shown below under Authorized redirect URIs. Copy its Client ID and Client secret here.",
                  "Press Sign in with Google and choose the account whose Drive the agents should use. Google warns that the app is unverified because it is your own: choose Advanced, then continue. Leave Drive, Docs and Sheets ticked. Gmail and Calendar are optional: untick them to keep agents out of those."],
        "base": lambda f: "https://www.googleapis.com",
        "headers": lambda f: _bearer(_google_access(f)),
        "test": ("GET", "/drive/v3/about?fields=user(emailAddress)", lambda j: (j.get("user") or {}).get("emailAddress")),
        "actions": {
            "find_files": A("GET", "", "Find files in Drive by words in the name or the text, newest first. With nothing given, the most recently changed files.",
                            {"query?": "Words to look for", "type?": "doc, sheet, slides, folder or pdf", "folder_id?": "Only inside this folder",
                             "limit?": "How many, up to 100 (25 if left out)"}),
            "file_info": A("GET", "", "A file's name, type, link, owner and when it last changed.", {"file_id": "File id or link"}),
            "read_file": A("GET", "", "The contents of a file: the text of a Google Doc, Slides deck, PDF, Word, Excel, PowerPoint or plain text file, or the picture itself for an image.", {"file_id": "File id or link"}),
            "list_events": A("GET", "", "What is on the owner's Google Calendar, soonest first. From now on if no time is given.",
                             {"from?": "Start, a full time with its offset like 2026-01-15T00:00:00-05:00", "to?": "End, in the same form",
                              "query?": "Words to look for", "limit?": "How many, up to 100 (25 if left out)"}),
            "sheet_info": A("GET", "", "A spreadsheet's tabs and how big each is. Call before read_sheet.", {"file_id": "Spreadsheet id or link"}),
            "read_sheet": A("GET", "", "The cell values of one tab of a spreadsheet.",
                            {"file_id": "Spreadsheet id or link", "tab?": "Tab name (the first tab if left out)", "cells?": "A range like A1:F50"}),
            "create_doc": A("POST", "", "Create a new Google Doc, optionally with text and in a folder. Returns its link.",
                            {"title": "Document title", "text?": "Plain text to put in it", "folder_id?": "Folder to create it in"}, write=True),
            "create_sheet": A("POST", "", "Create a new Google Sheet, optionally with rows and in a folder. Returns its link.",
                              {"title": "Spreadsheet title", "rows?": "List of rows, each a list of cell values; the first is usually the headings",
                               "folder_id?": "Folder to create it in"}, write=True),
            "create_folder": A("POST", "", "Create a new folder in Drive.", {"name": "Folder name", "parent_id?": "Folder to create it in"}, write=True),
            "append_rows": A("POST", "", "Add rows after the last row of a spreadsheet tab. Nothing existing is changed.",
                             {"file_id": "Spreadsheet id or link", "rows": "List of rows, each a list of cell values", "tab?": "Tab name (the first tab if left out)"}, write=True),
            "append_text": A("POST", "", "Add text to the end of a Google Doc. Nothing existing is changed.",
                             {"file_id": "Document id or link", "text": "Plain text to add"}, write=True),
            "upload_file": A("POST", "", "Copy a file kept in Agent OS (a project file, or one an agent saved on a task) into Drive. Returns its link.",
                             {"file": "The file's name", "project?": "The project it is in (name or number)", "task?": "Or the task it was saved on, like ABC-12",
                              "name?": "Name to give it in Drive", "folder_id?": "Folder to put it in"}, write=True),
            "create_event": A("POST", "", "Add an event to the owner's Google Calendar with no guests. Nobody is emailed.",
                              {"title": "Event title", "start": "A full time with its offset like 2026-01-15T14:00:00-05:00, or a date for all day",
                               "end": "In the same form as start", "description?": "Notes", "location?": "Place or call link"}, write=True),
            "create_event_with_guests": A("POST", "", "Add an event and invite people. Google emails each guest an invitation.",
                                          {"title": "Event title", "start": "A full time with its offset, or a date for all day", "end": "In the same form as start",
                                           "guests": "List of email addresses", "description?": "Notes", "location?": "Place or call link"}, approval=True),
            "change_event": A("PATCH", "", "Change an existing calendar event's title, time, place or notes. Guests are told.",
                              {"event_id": "Event id from list_events", "title?": "New title", "start?": "New start (give end too)", "end?": "New end",
                               "description?": "New notes", "location?": "New place"}, approval=True),
            "delete_event": A("DELETE", "", "Remove an event from the calendar. Guests are told.", {"event_id": "Event id from list_events"}, approval=True),
            "update_cells": A("PUT", "", "Write rows over existing cells of a spreadsheet, starting at one cell.",
                              {"file_id": "Spreadsheet id or link", "start_cell": "Top-left cell, like A2", "rows": "List of rows, each a list of cell values",
                               "tab?": "Tab name (the first tab if left out)"}, approval=True),
            "replace_text": A("POST", "", "Replace every occurrence of some text in a Google Doc.",
                              {"file_id": "Document id or link", "find": "Exact text to find (case matters)", "replace": "Text to put in its place"}, approval=True),
            "rename_file": A("PATCH", "", "Rename a file or folder.", {"file_id": "File id or link", "name": "New name"}, approval=True),
            "move_file": A("PATCH", "", "Move a file into another folder.", {"file_id": "File id or link", "folder_id": "Destination folder id or link"}, approval=True),
            "trash_file": A("PATCH", "", "Move a file to the Drive trash (restorable for 30 days).", {"file_id": "File id or link"}, approval=True),
            "share_file": A("POST", "", "Share a file with one person by email. Google emails them a link.",
                            {"file_id": "File id or link", "email": "Their email address", "role?": "viewer (default), commenter or editor"}, approval=True),
        },
    },
    "microsoft": {
        "label": "Microsoft 365", "category": "Docs & knowledge",
        "about": "OneDrive and SharePoint files, Excel workbooks and the Outlook calendar: find and read files, create Word documents and workbooks, add rows, see and add events. The same sign-in can power an Outlook mailbox.",
        "oauth": "microsoft", "extra_secrets": ["refresh_token"], "n8n": None,
        "fields": [{"key": "client_id", "label": "Application (client) ID", "placeholder": "00000000-0000-0000-0000-000000000000"},
                   {"key": "tenant", "label": "Directory (tenant) ID", "optional": True, "placeholder": "Leave empty if the app allows any organization"},
                   {"key": "client_secret", "label": "Client secret (the Value)", "secret": True, "placeholder": "The secret's Value, not its Secret ID"}],
        "steps": ["In the Microsoft Entra admin center (entra.microsoft.com) open App registrations and press New registration. Name it (for example Agent OS). Under Supported account types choose the accounts that should be able to sign in: this organization only, or any organization and personal Microsoft accounts.",
                  "Under Redirect URI choose Web and paste the redirect address shown below. Press Register. Copy the Application (client) ID here, and the Directory (tenant) ID too if you chose this organization only.",
                  "Open Certificates & secrets, press New client secret, and copy its Value here straight away (Microsoft shows it once). Note when it expires: the sign-in stops then until you make a new one.",
                  "Open API permissions, press Add a permission, Microsoft Graph, Delegated permissions, and add: offline_access, User.Read, Files.ReadWrite.All, Calendars.ReadWrite, and for Outlook mail also Mail.Send and IMAP.AccessAsUser.All. If your organization requires it, press Grant admin consent.",
                  "Press Sign in with Microsoft and choose the account whose files the agents should use. Accept the permissions Microsoft lists."],
        "base": lambda f: "https://graph.microsoft.com",
        "headers": lambda f: _bearer(_ms_access(f)),
        "test": ("GET", "/v1.0/me?$select=userPrincipalName,mail", lambda j: j.get("mail") or j.get("userPrincipalName")),
        "actions": {
            "find_files": A("GET", "", "Find files in OneDrive, and in SharePoint for a work account, by words in the name or the text, newest first. With nothing given, the top folder of OneDrive.",
                            {"query?": "Words to look for", "type?": "word, excel, powerpoint, pdf, picture, text or folder", "folder_id?": "Only inside this folder",
                             "limit?": "How many, up to 100 (25 if left out)"}),
            "file_info": A("GET", "", "A file's name, type, link and when it last changed.", {"file_id": "File id from find_files, or a OneDrive or SharePoint link"}),
            "read_file": A("GET", "", "The contents of a file: the text of a Word, Excel, PowerPoint, PDF or plain text file, or the picture itself for an image.", {"file_id": "File id or link"}),
            "list_events": A("GET", "", "What is on the owner's Outlook calendar, soonest first. From now for 60 days if no time is given. Times are in UTC.",
                             {"from?": "Start, a full time with its offset like 2026-01-15T00:00:00-05:00", "to?": "End, in the same form",
                              "query?": "Words to look for", "limit?": "How many, up to 100 (25 if left out)"}),
            "sheet_info": A("GET", "", "An Excel workbook's tabs and how big each is. Call before read_sheet.", {"file_id": "Workbook id or link"}),
            "read_sheet": A("GET", "", "The cell values of one tab of an Excel workbook.",
                            {"file_id": "Workbook id or link", "tab?": "Tab name (the first tab if left out)", "cells?": "A range like A1:F50"}),
            "create_doc": A("POST", "", "Create a new Word document in OneDrive, optionally with text and in a folder. Returns its link.",
                            {"title": "Document name", "text?": "Plain text to put in it, one paragraph per line", "folder_id?": "Folder to create it in"}, write=True),
            "create_sheet": A("POST", "", "Create a new Excel workbook in OneDrive, optionally with rows and in a folder. Returns its link.",
                              {"title": "Workbook name", "rows?": "List of rows, each a list of cell values; the first is usually the headings",
                               "folder_id?": "Folder to create it in"}, write=True),
            "create_folder": A("POST", "", "Create a new folder in OneDrive.", {"name": "Folder name", "parent_id?": "Folder to create it in"}, write=True),
            "append_rows": A("POST", "", "Add rows after the last used row of an Excel tab. Nothing existing is changed.",
                             {"file_id": "Workbook id or link", "rows": "List of rows, each a list of cell values", "tab?": "Tab name (the first tab if left out)"}, write=True),
            "upload_file": A("POST", "", "Copy a file kept in Agent OS (a project file, or one an agent saved on a task) into OneDrive. A name that is taken gets a number added. Returns its link.",
                             {"file": "The file's name", "project?": "The project it is in (name or number)", "task?": "Or the task it was saved on, like ABC-12",
                              "name?": "Name to give it in OneDrive", "folder_id?": "Folder to put it in"}, write=True),
            "create_event": A("POST", "", "Add an event to the owner's Outlook calendar with no guests. Nobody is emailed.",
                              {"title": "Event title", "start": "A full time with its offset like 2026-01-15T14:00:00-05:00, or a date for all day",
                               "end": "In the same form as start", "description?": "Notes", "location?": "Place or call link"}, write=True),
            "create_event_with_guests": A("POST", "", "Add an event and invite people. Microsoft emails each guest an invitation.",
                                          {"title": "Event title", "start": "A full time with its offset, or a date for all day", "end": "In the same form as start",
                                           "guests": "List of email addresses", "description?": "Notes", "location?": "Place or call link"}, approval=True),
            "change_event": A("PATCH", "", "Change an existing calendar event's title, time, place or notes. Guests are told.",
                              {"event_id": "Event id from list_events", "title?": "New title", "start?": "New start (give end too)", "end?": "New end",
                               "description?": "New notes", "location?": "New place"}, approval=True),
            "delete_event": A("DELETE", "", "Remove an event from the calendar. Guests are told.", {"event_id": "Event id from list_events"}, approval=True),
            "update_cells": A("PATCH", "", "Write rows over existing cells of an Excel workbook, starting at one cell.",
                              {"file_id": "Workbook id or link", "start_cell": "Top-left cell, like A2", "rows": "List of rows, each a list of cell values",
                               "tab?": "Tab name (the first tab if left out)"}, approval=True),
            "rename_file": A("PATCH", "", "Rename a file or folder.", {"file_id": "File id or link", "name": "New name"}, approval=True),
            "move_file": A("PATCH", "", "Move a file into another folder of the same OneDrive or SharePoint library.", {"file_id": "File id or link", "folder_id": "Destination folder id or link"}, approval=True),
            "trash_file": A("DELETE", "", "Move a file to the recycle bin (restorable for a limited time).", {"file_id": "File id or link"}, approval=True),
            "share_file": A("POST", "", "Share a file with one person by email. Microsoft emails them a link.",
                            {"file_id": "File id or link", "email": "Their email address", "role?": "viewer (default) or editor"}, approval=True),
        },
    },
    "notion": {
        "label": "Notion", "category": "Docs & knowledge",
        "about": "Pages, wikis and databases.",
        "fields": [{"key": "token", "label": "Integration secret", "secret": True, "placeholder": "ntn_..."}],
        "steps": ["In Notion open Settings > Connections > Develop or manage integrations (notion.so/profile/integrations).",
                  "Create a new Internal integration named Agent OS in your workspace and copy its secret.",
                  "On each page or database the agents may use, choose ... > Connections > Agent OS. Child pages are included."],
        "base": lambda f: "https://api.notion.com/v1",
        "headers": lambda f: dict(_bearer(f["token"]), **{"Notion-Version": "2022-06-28"}),
        "test": ("GET", "/users/me", lambda j: (j.get("bot") or {}).get("workspace_name") or j.get("name")),
        "n8n": ("notionApi", lambda f: {"apiKey": f["token"]}),
        "actions": {
            "search": A("POST", "/search", "Find pages and databases shared with Agent OS by title.",
                        {"query": "Words to look for", "page_size?": "Up to 100"}),
            "get_page": A("GET", "/pages/{page_id}", "A page's properties.", {"page_id": "Page id"}),
            "get_content": A("GET", "/blocks/{block_id}/children", "The text blocks inside a page (pass the page id).",
                             {"block_id": "Page or block id", "page_size?": "Up to 100", "start_cursor?": "For the next page"}),
            "query_database": A("POST", "/databases/{database_id}/query", "Rows of a database, optionally filtered.",
                                {"database_id": "Database id", "filter?": "Notion filter object", "sorts?": "Notion sorts list",
                                 "page_size?": "Up to 100"}),
            "create_page": A("POST", "/pages", "Create a page under a page or a row in a database.",
                             {"parent": "{\"page_id\": ...} or {\"database_id\": ...}", "properties": "Notion properties (title etc.)",
                              "children?": "Notion blocks for the body"}, write=True),
            "append_content": A("PATCH", "/blocks/{block_id}/children", "Add blocks to the end of a page.",
                                {"block_id": "Page id", "children": "Notion blocks"}, write=True),
            "update_page": A("PATCH", "/pages/{page_id}", "Change a page's or row's properties.",
                             {"page_id": "Page id", "properties": "Notion properties to set"}, write=True),
        },
    },
    "slack": {
        "label": "Slack", "category": "Team chat",
        "about": "Read channels and post messages to your own workspace.",
        "fields": [{"key": "token", "label": "Bot token", "secret": True, "placeholder": "xoxb-..."}],
        "steps": ["Go to api.slack.com/apps, Create New App > From scratch, pick your workspace.",
                  "Under OAuth & Permissions add bot scopes: channels:read, channels:history, chat:write (and groups:read, groups:history for private channels).",
                  "Install to Workspace and copy the Bot User OAuth Token (xoxb-...). Invite the bot to each channel it should use (/invite @AppName)."],
        "base": lambda f: "https://slack.com/api",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/auth.test", lambda j: "%s (%s)" % (j.get("team"), j.get("user")) if j.get("ok") else None),
        "ok_field": "ok",
        "n8n": ("slackApi", lambda f: {"accessToken": f["token"]}),
        "actions": {
            "list_channels": A("GET", "/conversations.list", "Channels the bot can see.",
                               {"types?": "public_channel,private_channel", "limit?": "Up to 200", "cursor?": "Next page"}),
            "read_channel": A("GET", "/conversations.history", "Recent messages in a channel.",
                              {"channel": "Channel id", "limit?": "Up to 200", "oldest?": "Unix time"}),
            "post_message": A("POST", "/chat.postMessage", "Post a message in a channel of your own workspace.",
                              {"channel": "Channel id or #name", "text": "The message", "thread_ts?": "Reply in this thread"}, write=True),
        },
    },
    "github": {
        "label": "GitHub", "category": "Developer",
        "about": "Repositories, issues and files.",
        "fields": [{"key": "token", "label": "Personal access token", "secret": True, "placeholder": "github_pat_..."}],
        "steps": ["GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.",
                  "Pick the repositories, and give Contents: Read, Issues: Read and write, Metadata: Read.",
                  "Copy the token."],
        "base": lambda f: "https://api.github.com",
        "headers": lambda f: dict(_bearer(f["token"]), **{"Accept": "application/vnd.github+json",
                                                          "X-GitHub-Api-Version": "2022-11-28"}),
        "test": ("GET", "/user", lambda j: j.get("login")),
        "n8n": ("githubApi", lambda f: {"accessToken": f["token"], "server": "https://api.github.com"}),
        "actions": {
            "list_repos": A("GET", "/user/repos", "Repositories the token can see.", {"per_page?": "Up to 100", "page?": "Page"}),
            "list_issues": A("GET", "/repos/{owner}/{repo}/issues", "Open issues in a repository.",
                             {"owner": "Owner", "repo": "Repository", "state?": "open, closed or all", "per_page?": "Up to 100"}),
            "get_file": A("GET", "/repos/{owner}/{repo}/contents/{path}", "A file or folder in a repository.",
                          {"owner": "Owner", "repo": "Repository", "path": "File path", "ref?": "Branch"}),
            "create_issue": A("POST", "/repos/{owner}/{repo}/issues", "Open an issue.",
                              {"owner": "Owner", "repo": "Repository", "title": "Title", "body?": "Text"}, write=True),
            "comment_issue": A("POST", "/repos/{owner}/{repo}/issues/{number}/comments", "Comment on an issue or pull request.",
                               {"owner": "Owner", "repo": "Repository", "number": "Issue number", "body": "Text"}, write=True),
        },
    },
    "airtable": {
        "label": "Airtable", "category": "Databases & sheets",
        "about": "Bases, tables and records.",
        "fields": [{"key": "token", "label": "Personal access token", "secret": True, "placeholder": "pat..."}],
        "steps": ["airtable.com/create/tokens > Create token.",
                  "Scopes: data.records:read, data.records:write, schema.bases:read. Add the bases it may use.",
                  "Copy the token."],
        "base": lambda f: "https://api.airtable.com/v0",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/meta/whoami", lambda j: j.get("email") or j.get("id")),
        "n8n": ("airtableTokenApi", lambda f: {"accessToken": f["token"]}),
        "actions": {
            "list_bases": A("GET", "/meta/bases", "Bases the token can use."),
            "list_tables": A("GET", "/meta/bases/{base_id}/tables", "Tables and fields in a base.", {"base_id": "Base id (app...)"}),
            "list_records": A("GET", "/{base_id}/{table}", "Records in a table.",
                              {"base_id": "Base id", "table": "Table name or id", "maxRecords?": "Limit",
                               "filterByFormula?": "Airtable formula", "view?": "View name"}),
            "create_records": A("POST", "/{base_id}/{table}", "Add up to 10 records.",
                                {"base_id": "Base id", "table": "Table", "records": "[{\"fields\": {...}}]"}, write=True),
            "update_records": A("PATCH", "/{base_id}/{table}", "Change up to 10 records.",
                                {"base_id": "Base id", "table": "Table", "records": "[{\"id\": ..., \"fields\": {...}}]"}, write=True),
        },
    },
    "hubspot": {
        "label": "HubSpot", "category": "CRM & sales",
        "about": "Contacts, companies, deals and notes.",
        "fields": [{"key": "token", "label": "Private app access token", "secret": True, "placeholder": "pat-na1-..."}],
        "steps": ["HubSpot > Settings > Integrations > Private Apps > Create a private app.",
                  "Scopes: crm.objects.contacts read and write, crm.objects.companies read, crm.objects.deals read.",
                  "Create the app and copy its access token."],
        "base": lambda f: "https://api.hubapi.com",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/crm/v3/objects/contacts?limit=1", lambda j: "HubSpot account" if "results" in j else None),
        "n8n": ("hubspotAppToken", lambda f: {"appToken": f["token"]}),
        "actions": {
            "search_contacts": A("POST", "/crm/v3/objects/contacts/search", "Find contacts by name, email or company.",
                                 {"query": "Words to look for", "limit?": "Up to 100"}),
            "search_companies": A("POST", "/crm/v3/objects/companies/search", "Find companies.",
                                  {"query": "Words to look for", "limit?": "Up to 100"}),
            "list_deals": A("GET", "/crm/v3/objects/deals", "Deals with stage and amount.",
                            {"limit?": "Up to 100", "properties?": "dealname,amount,dealstage,closedate"}),
            "create_contact": A("POST", "/crm/v3/objects/contacts", "Add a contact.",
                                {"properties": "{\"email\": ..., \"firstname\": ..., \"lastname\": ...}"}, write=True),
            "add_note": A("POST", "/crm/v3/objects/notes", "Add a note (optionally attached to a record).",
                          {"properties": "{\"hs_note_body\": ..., \"hs_timestamp\": ISO time}", "associations?": "HubSpot associations"},
                          write=True),
        },
    },
    "stripe": {
        "label": "Stripe", "category": "Payments & finance",
        "about": "Balance, payments, invoices and customers. Read only.",
        "fields": [{"key": "token", "label": "Restricted key (read only)", "secret": True, "placeholder": "rk_live_..."}],
        "steps": ["Stripe Dashboard > Developers > API keys > Create restricted key.",
                  "Set Read for Balance, Charges, Customers, Invoices and Payouts; leave everything else None.",
                  "Copy the key (rk_live_...). Do not use the secret key (sk_...)."],
        "base": lambda f: "https://api.stripe.com/v1",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/balance", lambda j: "Stripe (%s)" % ("live" if j.get("livemode") else "test") if "available" in j else None),
        "n8n": ("stripeApi", lambda f: {"secretKey": f["token"]}),
        "read_only": True,
        "actions": {
            "balance": A("GET", "/balance", "Available and pending balance."),
            "list_charges": A("GET", "/charges", "Recent payments.", {"limit?": "Up to 100", "customer?": "Customer id"}),
            "list_invoices": A("GET", "/invoices", "Invoices.", {"limit?": "Up to 100", "status?": "draft, open, paid...",
                                                             "customer?": "Customer id"}),
            "list_customers": A("GET", "/customers", "Customers.", {"limit?": "Up to 100", "email?": "Exact email"}),
            "list_payouts": A("GET", "/payouts", "Payouts to the bank.", {"limit?": "Up to 100"}),
        },
    },
    "trello": {
        "label": "Trello", "category": "Projects & tasks",
        "about": "Boards, lists and cards.",
        "fields": [{"key": "key", "label": "API key", "secret": False, "placeholder": "32 characters"},
                   {"key": "token", "label": "Token", "secret": True, "placeholder": "ATTA..."}],
        "steps": ["Go to trello.com/power-ups/admin, create a Power-Up for your workspace and open its API key page.",
                  "Copy the API key, then follow the Token link beside it, allow access and copy the token."],
        "base": lambda f: "https://api.trello.com/1",
        "headers": lambda f: {"Authorization": 'OAuth oauth_consumer_key="%s", oauth_token="%s"' % (f["key"], f["token"])},
        "test": ("GET", "/members/me", lambda j: j.get("username")),
        "n8n": ("trelloApi", lambda f: {"apiKey": f["key"], "apiToken": f["token"]}),
        "actions": {
            "list_boards": A("GET", "/members/me/boards", "Your boards.", {"fields?": "name,url"}),
            "list_lists": A("GET", "/boards/{board_id}/lists", "Lists on a board.", {"board_id": "Board id"}),
            "list_cards": A("GET", "/boards/{board_id}/cards", "Cards on a board.", {"board_id": "Board id"}),
            "create_card": A("POST", "/cards", "Add a card to a list.",
                             {"idList": "List id", "name": "Card title", "desc?": "Description", "due?": "ISO date"}, write=True),
            "comment_card": A("POST", "/cards/{card_id}/actions/comments", "Comment on a card.",
                              {"card_id": "Card id", "text": "Comment"}, write=True),
        },
    },
    "asana": {
        "label": "Asana", "category": "Projects & tasks",
        "about": "Workspaces, projects and tasks.",
        "fields": [{"key": "token", "label": "Personal access token", "secret": True, "placeholder": "2/12345/..."}],
        "steps": ["Asana > profile picture > Settings > Apps > Developer apps (app.asana.com/0/my-apps).",
                  "Create new token, name it Agent OS, and copy it."],
        "base": lambda f: "https://app.asana.com/api/1.0",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/users/me", lambda j: (j.get("data") or {}).get("email")),
        "n8n": ("asanaApi", lambda f: {"accessToken": f["token"]}),
        "actions": {
            "list_workspaces": A("GET", "/workspaces", "Workspaces."),
            "list_projects": A("GET", "/projects", "Projects in a workspace.", {"workspace": "Workspace id"}),
            "list_tasks": A("GET", "/tasks", "Tasks in a project.",
                            {"project": "Project id", "opt_fields?": "name,completed,due_on,assignee.name"}),
            "create_task": A("POST", "/tasks", "Add a task.", {"name": "Title", "notes?": "Details", "projects?": "[project id]",
                                                             "workspace?": "Workspace id", "due_on?": "YYYY-MM-DD"},
                             write=True, wrap="data"),
            "comment_task": A("POST", "/tasks/{task_id}/stories", "Comment on a task.", {"task_id": "Task id", "text": "Comment"},
                              write=True, wrap="data"),
        },
    },
    "clickup": {
        "label": "ClickUp", "category": "Projects & tasks",
        "about": "Spaces, lists and tasks.",
        "fields": [{"key": "token", "label": "Personal API token", "secret": True, "placeholder": "pk_..."}],
        "steps": ["ClickUp > avatar > Settings > Apps.", "Generate the API token and copy it (pk_...)."],
        "base": lambda f: "https://api.clickup.com/api/v2",
        "headers": lambda f: {"Authorization": f["token"]},
        "test": ("GET", "/user", lambda j: (j.get("user") or {}).get("email")),
        "n8n": ("clickUpApi", lambda f: {"accessToken": f["token"]}),
        "actions": {
            "list_workspaces": A("GET", "/team", "Workspaces (ClickUp calls them teams)."),
            "list_spaces": A("GET", "/team/{team_id}/space", "Spaces in a workspace.", {"team_id": "Workspace id"}),
            "list_folderless_lists": A("GET", "/space/{space_id}/list", "Lists in a space.", {"space_id": "Space id"}),
            "list_tasks": A("GET", "/list/{list_id}/task", "Tasks in a list.", {"list_id": "List id", "page?": "Page"}),
            "create_task": A("POST", "/list/{list_id}/task", "Add a task to a list.",
                             {"list_id": "List id", "name": "Title", "description?": "Details", "due_date?": "Unix ms"}, write=True),
        },
    },
    "linear": {
        "label": "Linear", "category": "Projects & tasks",
        "about": "Teams, issues and projects.",
        "fields": [{"key": "token", "label": "Personal API key", "secret": True, "placeholder": "lin_api_..."}],
        "steps": ["Linear > Settings > Account > Security & access > Personal API keys > New key.", "Copy the key."],
        "base": lambda f: "https://api.linear.app",
        "headers": lambda f: {"Authorization": f["token"]},
        "test": ("POST", "/graphql", lambda j: ((j.get("data") or {}).get("viewer") or {}).get("email"),
                 {"query": "{ viewer { email } }"}),
        "n8n": ("linearApi", lambda f: {"apiKey": f["token"]}),
        "graphql": True,
        "actions": {
            "query": A("POST", "/graphql", "Read with a GraphQL query (no mutations), e.g. "
                       "{ issues(first: 20) { nodes { identifier title state { name } } } }",
                       {"query": "GraphQL query", "variables?": "Variables object"}),
            "create_issue": A("POST", "/graphql", "Create an issue in a team.",
                              {"teamId": "Team id", "title": "Title", "description?": "Markdown"}, write=True),
        },
    },
    "jira": {
        "label": "Jira", "category": "Projects & tasks",
        "about": "Projects and issues on Jira Cloud.",
        "fields": [{"key": "site", "label": "Site address", "secret": False, "placeholder": "https://yourcompany.atlassian.net"},
                   {"key": "email", "label": "Your Atlassian email", "secret": False, "placeholder": "you@company.com"},
                   {"key": "token", "label": "API token", "secret": True, "placeholder": "ATATT..."}],
        "steps": ["id.atlassian.com/manage-profile/security/api-tokens > Create API token.",
                  "Copy it, and enter your Jira site address and the email you sign in with."],
        "base": lambda f: _site(f["site"]) + "/rest/api/3",
        "headers": lambda f: _basic(f["email"], f["token"]),
        "test": ("GET", "/myself", lambda j: j.get("emailAddress") or j.get("displayName")),
        "n8n": ("jiraSoftwareCloudApi", lambda f: {"email": f["email"], "apiToken": f["token"], "domain": _site(f["site"])}),
        "actions": {
            "search": A("POST", "/search/jql", "Find issues with JQL, e.g. project = OPS AND status != Done.",
                        {"jql": "JQL", "maxResults?": "Up to 100", "fields?": "[\"summary\",\"status\",\"assignee\"]"}),
            "get_issue": A("GET", "/issue/{key}", "One issue.", {"key": "Issue key, e.g. OPS-12"}),
            "create_issue": A("POST", "/issue", "Create an issue.",
                              {"project": "Project key", "summary": "Title", "description?": "Text",
                               "issuetype?": "Task, Bug or Story (default Task)"}, write=True),
            "comment_issue": A("POST", "/issue/{key}/comment", "Comment on an issue.", {"key": "Issue key", "body": "Text"},
                               write=True),
        },
    },
    "todoist": {
        "label": "Todoist", "category": "Projects & tasks",
        "about": "Projects and to-dos.",
        "fields": [{"key": "token", "label": "API token", "secret": True, "placeholder": "40 characters"}],
        "steps": ["Todoist > Settings > Integrations > Developer.", "Copy the API token."],
        "base": lambda f: "https://api.todoist.com/rest/v2",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/projects", lambda j: "Todoist (%d projects)" % len(j) if isinstance(j, list) else None),
        "n8n": ("todoistApi", lambda f: {"apiKey": f["token"]}),
        "actions": {
            "list_projects": A("GET", "/projects", "Projects."),
            "list_tasks": A("GET", "/tasks", "Open tasks.", {"project_id?": "Project id", "filter?": "Todoist filter, e.g. today"}),
            "create_task": A("POST", "/tasks", "Add a task.", {"content": "Task", "description?": "Details",
                                                             "project_id?": "Project id", "due_string?": "e.g. tomorrow 9am"},
                             write=True),
            "close_task": A("POST", "/tasks/{task_id}/close", "Mark a task done.", {"task_id": "Task id"}, write=True),
        },
    },
    "monday": {
        "label": "monday.com", "category": "Projects & tasks",
        "about": "Boards and items.",
        "fields": [{"key": "token", "label": "API token", "secret": True, "placeholder": "eyJ..."}],
        "steps": ["monday.com > avatar > Developers > My access tokens.", "Copy the token."],
        "base": lambda f: "https://api.monday.com",
        "headers": lambda f: {"Authorization": f["token"], "API-Version": "2024-10"},
        "test": ("POST", "/v2", lambda j: ((j.get("data") or {}).get("me") or {}).get("email"), {"query": "{ me { email } }"}),
        "n8n": ("mondayComApi", lambda f: {"apiToken": f["token"]}),
        "graphql": True,
        "actions": {
            "query": A("POST", "/v2", "Read with a GraphQL query (no mutations), e.g. "
                       "{ boards(limit: 10) { id name items_page(limit: 20) { items { id name } } } }",
                       {"query": "GraphQL query", "variables?": "Variables object"}),
            "create_item": A("POST", "/v2", "Add an item to a board.",
                             {"board_id": "Board id", "item_name": "Name", "group_id?": "Group id"}, write=True),
        },
    },
    "shopify": {
        "label": "Shopify", "category": "E-commerce",
        "about": "Orders, products and customers. Read only.",
        "fields": [{"key": "shop", "label": "Store name", "secret": False, "placeholder": "yourstore (from yourstore.myshopify.com)"},
                   {"key": "token", "label": "Admin API access token", "secret": True, "placeholder": "shpat_..."},
                   {"key": "app_secret", "label": "API secret key (for n8n)", "secret": True, "optional": True,
                    "placeholder": "Optional"}],
        "steps": ["Shopify admin > Settings > Apps and sales channels > Develop apps > Create an app.",
                  "Configure Admin API scopes: read_orders, read_products, read_customers. Install the app.",
                  "Reveal and copy the Admin API access token (shpat_...). The API secret key is only needed for n8n."],
        "base": lambda f: "https://%s.myshopify.com/admin/api/2025-01" % _host(f["shop"], ".myshopify.com"),
        "headers": lambda f: {"X-Shopify-Access-Token": f["token"]},
        "test": ("GET", "/shop.json", lambda j: (j.get("shop") or {}).get("name")),
        "n8n": ("shopifyAccessTokenApi", lambda f: {"shopSubdomain": _host(f["shop"], ".myshopify.com"),
                                                    "accessToken": f["token"], "appSecretKey": f.get("app_secret") or ""}),
        "read_only": True,
        "actions": {
            "list_orders": A("GET", "/orders.json", "Recent orders (pass status any to include closed ones).", {"status?": "any, open or closed", "limit?": "Up to 250",
                                                                      "created_at_min?": "ISO date"}),
            "get_order": A("GET", "/orders/{order_id}.json", "One order.", {"order_id": "Order id"}),
            "list_products": A("GET", "/products.json", "Products.", {"limit?": "Up to 250"}),
            "list_customers": A("GET", "/customers.json", "Customers.", {"limit?": "Up to 250"}),
        },
    },
    "woocommerce": {
        "label": "WooCommerce", "category": "E-commerce",
        "about": "Orders, products and customers. Read only.",
        "fields": [{"key": "site", "label": "Store address", "secret": False, "placeholder": "https://shop.example.com"},
                   {"key": "key", "label": "Consumer key", "secret": False, "placeholder": "ck_..."},
                   {"key": "secret", "label": "Consumer secret", "secret": True, "placeholder": "cs_..."}],
        "steps": ["WordPress admin > WooCommerce > Settings > Advanced > REST API > Add key.",
                  "Description Agent OS, Permissions Read, Generate API key.",
                  "Copy the consumer key and consumer secret."],
        "base": lambda f: _site(f["site"]) + "/wp-json/wc/v3",
        "headers": lambda f: _basic(f["key"], f["secret"]),
        "test": ("GET", "/products?per_page=1", lambda j: "WooCommerce store" if isinstance(j, list) else None),
        "n8n": ("wooCommerceApi", lambda f: {"consumerKey": f["key"], "consumerSecret": f["secret"], "url": _site(f["site"])}),
        "read_only": True,
        "actions": {
            "list_orders": A("GET", "/orders", "Recent orders.", {"status?": "processing, completed...", "per_page?": "Up to 100",
                                                                 "after?": "ISO date"}),
            "get_order": A("GET", "/orders/{order_id}", "One order.", {"order_id": "Order id"}),
            "list_products": A("GET", "/products", "Products.", {"per_page?": "Up to 100", "search?": "Words"}),
            "list_customers": A("GET", "/customers", "Customers.", {"per_page?": "Up to 100", "search?": "Name or email"}),
        },
    },
    "wordpress": {
        "label": "WordPress", "category": "Website",
        "about": "Posts and pages; agents can save drafts, never publish.",
        "fields": [{"key": "site", "label": "Site address", "secret": False, "placeholder": "https://example.com"},
                   {"key": "user", "label": "Username", "secret": False, "placeholder": "admin user name"},
                   {"key": "password", "label": "Application password", "secret": True, "placeholder": "xxxx xxxx xxxx xxxx"}],
        "steps": ["WordPress admin > Users > Profile > Application Passwords.",
                  "Name it Agent OS, Add New Application Password, and copy it (not your normal password)."],
        "base": lambda f: _site(f["site"]) + "/wp-json/wp/v2",
        "headers": lambda f: _basic(f["user"], f["password"].replace(" ", "")),
        "test": ("GET", "/users/me", lambda j: j.get("name")),
        "n8n": ("wordpressApi", lambda f: {"username": f["user"], "password": f["password"], "url": _site(f["site"])}),
        "actions": {
            "list_posts": A("GET", "/posts", "Posts.", {"status?": "publish or draft", "per_page?": "Up to 100", "search?": "Words"}),
            "list_pages": A("GET", "/pages", "Pages.", {"per_page?": "Up to 100", "search?": "Words"}),
            "create_draft": A("POST", "/posts", "Save a new post as a draft for the owner to publish.",
                              {"title": "Title", "content": "HTML body", "excerpt?": "Summary"}, write=True,
                              fixed={"status": "draft"}),
        },
    },
    "mailchimp": {
        "label": "Mailchimp", "category": "Marketing",
        "about": "Audiences and campaign results. Read only.",
        "fields": [{"key": "token", "label": "API key", "secret": True, "placeholder": "...-us21"}],
        "steps": ["Mailchimp > profile > Extras > API keys > Create A Key.", "Copy the key (it ends in -us and a number)."],
        "base": lambda f: "https://%s.api.mailchimp.com/3.0" % _mc_dc(f["token"]),
        "headers": lambda f: _basic("agentos", f["token"]),
        "test": ("GET", "/", lambda j: j.get("account_name")),
        "n8n": ("mailchimpApi", lambda f: {"apiKey": f["token"]}),
        "read_only": True,
        "actions": {
            "list_audiences": A("GET", "/lists", "Audiences with member counts.", {"count?": "Up to 100"}),
            "list_members": A("GET", "/lists/{list_id}/members", "Members of an audience.",
                              {"list_id": "Audience id", "count?": "Up to 1000", "status?": "subscribed..."}),
            "list_campaigns": A("GET", "/campaigns", "Campaigns.", {"count?": "Up to 100", "status?": "sent, save..."}),
            "campaign_report": A("GET", "/reports/{campaign_id}", "Opens and clicks for a sent campaign.",
                                 {"campaign_id": "Campaign id"}),
        },
    },
    "calendly": {
        "label": "Calendly", "category": "Scheduling",
        "about": "Your booked meetings. Read only.",
        "fields": [{"key": "token", "label": "Personal access token", "secret": True, "placeholder": "eyJ..."}],
        "steps": ["Calendly > Integrations & apps > API and webhooks > Personal access tokens > Generate new token.",
                  "Copy the token."],
        "base": lambda f: "https://api.calendly.com",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/users/me", lambda j: (j.get("resource") or {}).get("email")),
        "n8n": ("calendlyApi", lambda f: {"apiKey": f["token"]}),
        "read_only": True,
        "actions": {
            "me": A("GET", "/users/me", "Your Calendly user (its uri is needed for list_meetings)."),
            "list_meetings": A("GET", "/scheduled_events", "Booked meetings.",
                               {"user": "Your user uri from me", "min_start_time?": "ISO time", "status?": "active",
                                "count?": "Up to 100"}),
        },
    },
    "zendesk": {
        "label": "Zendesk", "category": "Support",
        "about": "Tickets; agents add internal notes only.",
        "fields": [{"key": "sub", "label": "Zendesk sub-domain", "secret": False, "placeholder": "yourcompany"},
                   {"key": "email", "label": "Agent email", "secret": False, "placeholder": "you@company.com"},
                   {"key": "token", "label": "API token", "secret": True, "placeholder": "40 characters"}],
        "steps": ["Zendesk Admin Center > Apps and integrations > APIs > Zendesk API > Settings: turn on Token access.",
                  "Add API token, copy it, and enter your sub-domain and the agent email it belongs to."],
        "base": lambda f: "https://%s.zendesk.com/api/v2" % _host(f["sub"], ".zendesk.com"),
        "headers": lambda f: _basic(f["email"] + "/token", f["token"]),
        "test": ("GET", "/users/me.json", lambda j: (j.get("user") or {}).get("email")),
        "n8n": ("zendeskApi", lambda f: {"subdomain": _host(f["sub"], ".zendesk.com"), "email": f["email"],
                                         "apiToken": f["token"]}),
        "actions": {
            "list_tickets": A("GET", "/tickets.json", "Recent tickets.", {"per_page?": "Up to 100", "sort_order?": "desc"}),
            "search": A("GET", "/search.json", "Search, e.g. type:ticket status:open.", {"query": "Zendesk search"}),
            "get_ticket": A("GET", "/tickets/{ticket_id}/comments.json", "A ticket's conversation.", {"ticket_id": "Ticket id"}),
            "add_internal_note": A("PUT", "/tickets/{ticket_id}.json", "Add a private note (customers do not see it).",
                                   {"ticket_id": "Ticket id", "note": "Text"}, write=True),
        },
    },
    "freshdesk": {
        "label": "Freshdesk", "category": "Support",
        "about": "Tickets; agents add private notes only.",
        "fields": [{"key": "sub", "label": "Freshdesk sub-domain", "secret": False, "placeholder": "yourcompany"},
                   {"key": "token", "label": "API key", "secret": True, "placeholder": "20 characters"}],
        "steps": ["Freshdesk > profile picture > Profile settings.", "Copy Your API Key, and enter your sub-domain."],
        "base": lambda f: "https://%s.freshdesk.com/api/v2" % _host(f["sub"], ".freshdesk.com"),
        "headers": lambda f: _basic(f["token"], "X"),
        "test": ("GET", "/agents/me", lambda j: (j.get("contact") or {}).get("email")),
        "n8n": ("freshdeskApi", lambda f: {"apiKey": f["token"], "domain": _host(f["sub"], ".freshdesk.com")}),
        "actions": {
            "list_tickets": A("GET", "/tickets", "Recent tickets.", {"per_page?": "Up to 100", "filter?": "new_and_my_open..."}),
            "get_ticket": A("GET", "/tickets/{ticket_id}", "One ticket with its conversation.",
                            {"ticket_id": "Ticket id"}, fixed={"include": "conversations"}),
            "add_private_note": A("POST", "/tickets/{ticket_id}/notes", "Add a private note.",
                                  {"ticket_id": "Ticket id", "body": "Text"}, write=True, fixed={"private": True}),
        },
    },
    "pipedrive": {
        "label": "Pipedrive", "category": "CRM & sales",
        "about": "Deals, people and notes.",
        "fields": [{"key": "token", "label": "API token", "secret": True, "placeholder": "40 characters"}],
        "steps": ["Pipedrive > avatar > Personal preferences > API.", "Copy your personal API token."],
        "base": lambda f: "https://api.pipedrive.com/v1",
        "headers": lambda f: {"x-api-token": f["token"]},
        "test": ("GET", "/users/me", lambda j: (j.get("data") or {}).get("email")),
        "n8n": ("pipedriveApi", lambda f: {"apiToken": f["token"]}),
        "actions": {
            "list_deals": A("GET", "/deals", "Deals.", {"status?": "open, won, lost", "limit?": "Up to 500"}),
            "search": A("GET", "/itemSearch", "Search deals, people and organizations.", {"term": "Words"}),
            "list_persons": A("GET", "/persons", "People.", {"limit?": "Up to 500"}),
            "add_note": A("POST", "/notes", "Add a note to a deal or person.",
                          {"content": "Text", "deal_id?": "Deal id", "person_id?": "Person id"}, write=True),
        },
    },
    "unifi": {
        "label": "UniFi Network", "category": "IT & security",
        "home": "devices",      # set up on the My devices page, not on Connections
        "about": "Your UniFi gateway, switches and access points: see devices, clients and firewall rules; "
                 "restart a device or update its firmware with your approval.",
        "fields": [{"key": "site", "label": "Controller address", "secret": False,
                    "placeholder": "https://unifi.example.com or https://your-gateway-address"},
                   {"key": "token", "label": "API key", "secret": True, "placeholder": "From Integrations"}],
        "steps": ["Open your UniFi Network application (version 9 or newer) as an admin.",
                  "Go to Settings > Control Plane > Integrations, create an API key named Agent OS and copy it.",
                  "Enter the address you use to open the controller. The Agent OS box must be able to reach it "
                  "(same network, VPN or Tailscale). Its certificate is remembered on first connect."],
        "base": lambda f: _site(f["site"]) + (f.get("prefix") or "/proxy/network/integration"),
        "headers": lambda f: {"X-API-KEY": f["token"]},
        "prepare": _unifi_prepare, "verify": _unifi_verify,
        "test": ("GET", "/v1/info", lambda j: "UniFi Network " + str(j.get("applicationVersion")) if j.get("applicationVersion") else None),
        "n8n": ("httpHeaderAuth", lambda f: {"name": "X-API-KEY", "value": f["token"]}),
        "actions": {
            "list_sites": A("GET", "/v1/sites", "Sites on this controller (their id is needed by the other actions)."),
            "list_devices": A("GET", "/v1/sites/{site_id}/devices", "Gateways, switches and access points with state, "
                              "firmware version and whether an update is available (firmwareUpdatable).",
                              {"site_id": "Site id", "limit?": "Up to 200", "filter?": "e.g. firmwareUpdatable.eq(true)"}),
            "get_device": A("GET", "/v1/sites/{site_id}/devices/{device_id}", "One device in detail, with ports and radios.",
                            {"site_id": "Site id", "device_id": "Device id"}),
            "device_stats": A("GET", "/v1/sites/{site_id}/devices/{device_id}/statistics/latest", "Uptime, CPU, memory and load.",
                              {"site_id": "Site id", "device_id": "Device id"}),
            "list_clients": A("GET", "/v1/sites/{site_id}/clients", "Connected clients.",
                              {"site_id": "Site id", "limit?": "Up to 200", "filter?": "e.g. type.eq('WIRELESS')"}),
            "list_networks": A("GET", "/v1/sites/{site_id}/networks", "Networks and VLANs.", {"site_id": "Site id"}),
            "list_wifi": A("GET", "/v1/sites/{site_id}/wifi/broadcasts", "Wi-Fi networks.", {"site_id": "Site id"}),
            "list_wans": A("GET", "/v1/sites/{site_id}/wans", "Internet (WAN) connections.", {"site_id": "Site id"}),
            "list_firewall_policies": A("GET", "/v1/sites/{site_id}/firewall/policies", "Firewall rules.",
                                        {"site_id": "Site id", "limit?": "Up to 200"}),
            "list_firewall_zones": A("GET", "/v1/sites/{site_id}/firewall/zones", "Firewall zones.", {"site_id": "Site id"}),
            "list_pending_devices": A("GET", "/v1/pending-devices", "Devices waiting to be adopted."),
            "restart_device": A("POST", "/v1/sites/{site_id}/devices/{device_id}/actions",
                                "Restart a device. Everything behind it drops for a few minutes.",
                                {"site_id": "Site id", "device_id": "Device id"}, fixed={"action": "RESTART"}, approval=True),
            "power_cycle_port": A("POST", "/v1/sites/{site_id}/devices/{device_id}/interfaces/ports/{port_idx}/actions",
                                  "Turn PoE off and on for one switch port, restarting what it powers (a camera, an access point).",
                                  {"site_id": "Site id", "device_id": "Switch id", "port_idx": "Port number"},
                                  fixed={"action": "POWER_CYCLE"}, approval=True),
            "update_firmware": A("POST", "/v1/sites/{site_id}/devices/{device_id}/actions",
                                 "Install the firmware update UniFi offers for a device. It restarts; everything behind "
                                 "it drops for several minutes.",
                                 {"site_id": "Site id", "device_id": "Device id"}, approval=True),
        },
    },
    "cloudflare": {
        "label": "Cloudflare", "category": "IT & security",
        "about": "Domains and DNS records. Read only.",
        "fields": [{"key": "token", "label": "API token", "secret": True, "placeholder": "40 characters"}],
        "steps": ["Cloudflare dashboard > My Profile > API Tokens > Create Token.",
                  "Use Create Custom Token with Zone: Read and DNS: Read for the zones agents may see.",
                  "Copy the token."],
        "base": lambda f: "https://api.cloudflare.com/client/v4",
        "headers": lambda f: _bearer(f["token"]),
        "test": ("GET", "/user/tokens/verify", lambda j: "token %s" % (j.get("result") or {}).get("status")
                 if j.get("success") else None),
        "ok_field": "success",
        "n8n": ("cloudflareApi", lambda f: {"apiToken": f["token"]}),
        "read_only": True,
        "actions": {
            "list_zones": A("GET", "/zones", "Domains on the account.", {"per_page?": "Up to 50"}),
            "list_dns": A("GET", "/zones/{zone_id}/dns_records", "DNS records of a domain.",
                          {"zone_id": "Zone id", "type?": "A, CNAME, MX...", "per_page?": "Up to 100"}),
        },
    },
}

# One-click sign-in apps: they need an app registered with each provider and a sign-in
# page that returns to this box. Shown on the page so owners know what is coming and
# what they can use today instead.
for _n in ("list_events", "create_event", "create_event_with_guests", "change_event", "delete_event"):
    CATALOG["google"]["actions"][_n]["scope"] = G_SCOPE_CAL
    CATALOG["microsoft"]["actions"][_n]["scope"] = MS_SCOPE_CAL


def google_events(fields, limit=200, days=45):
    """Upcoming events for the Bookings page, as {title, start, who}."""
    _g_need(fields, G_SCOPE_CAL)
    j = _g(fields, "GET", "%s/calendars/primary/events" % G_CAL, params={
        "singleEvents": "true", "orderBy": "startTime", "maxResults": max(1, min(int(limit), 250)),
        "timeMin": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "timeMax": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + days * 86400))})
    out = []
    for e in j.get("items") or []:
        if e.get("status") == "cancelled":
            continue
        ev = _g_event(e)
        out.append({"title": ev["title"], "start": ev["start"], "who": ", ".join(ev.get("guests") or [])[:120]})
    return out


COMING = [
    {"id": "teams", "label": "Microsoft Teams", "category": "Team chat",
     "about": "Channels and messages.", "today": "Not yet available. OneDrive, SharePoint files, Excel, Outlook mail and calendar work today on the Microsoft 365 card."},
    {"id": "quickbooks", "label": "QuickBooks Online", "category": "Payments & finance",
     "about": "Invoices, bills and reports.", "today": "Not yet available."},
    {"id": "xero", "label": "Xero", "category": "Payments & finance",
     "about": "Invoices, bills and bank feeds.", "today": "Not yet available."},
    {"id": "salesforce", "label": "Salesforce", "category": "CRM & sales",
     "about": "Accounts, contacts and opportunities.", "today": "Not yet available."},
    {"id": "dropbox", "label": "Dropbox", "category": "Docs & knowledge",
     "about": "Files and folders.", "today": "Not yet available."},
    {"id": "zoom", "label": "Zoom", "category": "Scheduling",
     "about": "Meetings and recordings.", "today": "Not yet available."},
]


def _mc_dc(key):
    m = re.search(r"-([a-z]{2}\d{1,3})$", (key or "").strip())
    if not m:
        raise ValueError("A Mailchimp API key ends with -us and a number, e.g. ...-us21.")
    return m.group(1)


def public_catalog():
    """What the Connections page shows: no functions, no secrets."""
    out = []
    for aid, a in CATALOG.items():
        out.append({"id": aid, "label": a["label"], "category": a["category"], "about": a["about"],
                    "home": a.get("home") or "", "oauth": a.get("oauth") or "", "in_n8n_possible": bool(a.get("n8n")),
                    "fields": a["fields"], "steps": a["steps"], "read_only": bool(a.get("read_only")),
                    "has_writes": any(x["write"] for x in a["actions"].values()),
                    "actions": [{"name": n, "desc": x["desc"], "write": x["write"], "approval": bool(x.get("approval"))}
                                for n, x in a["actions"].items()]})
    return out


def clean_fields(app_id, raw):
    """The owner's input, trimmed and checked. Raises ValueError with a plain message."""
    a = CATALOG[app_id]
    out = {}
    for f in a["fields"]:
        v = str((raw or {}).get(f["key"]) or "").strip()
        if not v and not f.get("optional"):
            raise ValueError("Fill in %s." % f["label"])
        if len(v) > 600:
            raise ValueError("%s is too long." % f["label"])
        out[f["key"]] = v
    a["base"](out)          # checks addresses and sub-domains
    return out


def secrets_of(app_id, fields):
    a = CATALOG[app_id]
    return ([fields[f["key"]] for f in a["fields"] if f.get("secret") and fields.get(f["key"])] +
            [fields[k] for k in a.get("extra_secrets") or [] if fields.get(k)])


def _scrub(text, secrets):
    text = str(text or "")
    for s in secrets:
        if s and len(s) >= 6:
            text = text.replace(s, "[redacted]")
    return text


def prepare(app_id, fields):
    """App-specific setup at connect time (find the API, remember a certificate)."""
    fn = CATALOG[app_id].get("prepare")
    return fn(fields) if fn else fields


def _send(app_id, fields, method, path, query=None, body=None, url=None):
    a = CATALOG[app_id]
    url = url or (a["base"](fields) + path)
    if a.get("oauth") == "google":      # one road to Google: it renews the sign-in and explains Google's refusals
        return _g(fields, method, url, params=query, body=body if method != "GET" else None)
    if a.get("oauth") == "microsoft":
        return _m(fields, method, url, params=query, body=body if method != "GET" else None)
    verify = a["verify"](fields) if a.get("verify") else True
    with httpx.Client(timeout=TIMEOUT, follow_redirects=False, verify=verify) as c:
        r = c.request(method, url, headers=dict(a["headers"](fields), **{"Accept": "application/json",
                                                                       "User-Agent": "SuburbanCyber-AgentOS/1"}),
                      params=query or None, json=body if method != "GET" else None)
    try:
        data = r.json()
    except Exception:
        data = {"text": r.text[:4000]}
    if r.status_code >= 400:
        msg = data.get("message") or data.get("error") or data.get("errors") if isinstance(data, dict) else None
        raise RuntimeError("%s answered %s: %s" % (a["label"], r.status_code,
                                                    _scrub(json.dumps(msg) if msg else r.text, secrets_of(app_id, fields))[:400]))
    okf = a.get("ok_field")
    if okf and isinstance(data, dict) and data.get(okf) is False:
        raise RuntimeError("%s refused: %s" % (a["label"], _scrub(json.dumps(data.get("error") or data.get("errors")),
                                                                  secrets_of(app_id, fields))[:400]))
    if a.get("graphql") and isinstance(data, dict) and data.get("errors"):
        raise RuntimeError("%s refused the query: %s" % (a["label"], json.dumps(data["errors"])[:400]))
    return data


def test(app_id, fields):
    """Make the app's 'who am I' call. Returns a short description of the account."""
    t = CATALOG[app_id]["test"]
    method, path, who = t[0], t[1], t[2]
    q = None
    if "?" in path:
        path, qs = path.split("?", 1)
        q = dict(p.split("=", 1) for p in qs.split("&"))
    data = _send(app_id, fields, method, path, query=q, body=t[3] if len(t) > 3 else None)
    name = who(data) if isinstance(data, (dict, list)) else None
    if not name:
        raise RuntimeError("%s did not confirm the login." % CATALOG[app_id]["label"])
    return str(name)[:120]


_MUTATION = re.compile(r"^\s*mutation\b|\bmutation\s*[({]", re.I)


def _unifi_dev(fields, p):
    return _send("unifi", fields, "GET", "/v1/sites/%s/devices/%s" % (p["site_id"], p["device_id"]))


def describe(app_id, fields, action, params):
    """Before the owner is asked: check the target is real and say exactly what would happen.
    Returns {"target", "detail", "state"}; raises ValueError when the action makes no sense now."""
    spec = CATALOG[app_id]["actions"][action]
    if app_id == "google":
        return _google_describe(fields, action, params or {})
    if app_id == "microsoft":
        return _microsoft_describe(fields, action, params or {})
    if app_id != "unifi":
        return {"target": CATALOG[app_id]["label"], "detail": spec["desc"], "state": {}}
    for k in ("site_id", "device_id"):
        if not re.match(r"^[A-Za-z0-9-]{1,64}$", str((params or {}).get(k) or "")):
            raise ValueError("%s needs %s (from list_sites and list_devices)." % (action, k))
    d = _unifi_dev(fields, params)
    name = "%s (%s, %s)" % (d.get("name") or "device", d.get("model") or "UniFi", d.get("ipAddress") or d.get("macAddress") or "")
    st = {"state": d.get("state"), "firmware": d.get("firmwareVersion"), "updatable": bool(d.get("firmwareUpdatable")),
          "mac": d.get("macAddress")}
    if str(d.get("state")).upper() != "ONLINE":
        raise ValueError("%s is %s, not online, so this cannot run now." % (name, str(d.get("state")).lower()))
    if action == "update_firmware":
        if not d.get("firmwareUpdatable"):
            raise ValueError("%s has no firmware update waiting (it is on %s)." % (name, d.get("firmwareVersion")))
        detail = "Installs the firmware update UniFi offers (now on %s). The device restarts; expect several minutes offline." % d.get("firmwareVersion")
    elif action == "power_cycle_port":
        detail = "Turns PoE off and on for port %s, restarting what that port powers." % params.get("port_idx")
    else:
        detail = "Restarts the device. Everything connected through it drops for a few minutes."
    return {"target": name, "detail": detail, "state": st}


def _mins(sec):
    m = max(1, round(sec / 60))
    return "%d minute%s" % (m, "" if m == 1 else "s")


def confirm(app_id, fields, action, params, before, started):
    """After an approved action: (finished, worked, plain result). Called repeatedly until finished."""
    if app_id != "unifi" or action == "power_cycle_port":
        return True, True, "Done."
    waited = time.time() - started
    try:
        d = _unifi_dev(fields, params)
    except Exception as e:
        if waited > 900:
            return True, False, "The controller stopped answering and had not come back after 15 minutes (%s)." % str(e)[:120]
        return False, False, ""
    online = str(d.get("state")).upper() == "ONLINE"
    if action == "restart_device":
        if online and waited > 90:
            return True, True, "It is back online after about %s." % _mins(waited)
    else:
        if online and d.get("firmwareVersion") != before.get("firmware"):
            return True, True, "Firmware went from %s to %s and the device is back online after about %s." % (
                before.get("firmware"), d.get("firmwareVersion"), _mins(waited))
        if online and waited > 1200:
            return True, False, "The device is online but still on firmware %s after 20 minutes: the update did not install." % d.get("firmwareVersion")
    if waited > 1500:
        return True, False, "The device had not come back online after 25 minutes (last state: %s). Check it on site." % str(d.get("state")).lower()
    return False, False, ""


def run(app_id, fields, action, params, allow_write, approved=False):
    """Run one named action. Returns the app's answer (JSON-able)."""
    a = CATALOG[app_id]
    if action not in a["actions"]:
        raise ValueError("%s has no action %r. Actions: %s." % (a["label"], action, ", ".join(a["actions"])))
    spec = a["actions"][action]
    if spec["write"] and not allow_write:
        raise PermissionError("The owner set %s to read only, so %s is not allowed." % (a["label"], action))
    if spec.get("approval") and not approved:
        raise PermissionError("%s can interrupt the business, so it needs the owner's approval. Call propose_action "
                              "with the same app, action and params; the owner gets a card, and Agent OS runs it "
                              "and checks the result when they approve." % action)
    p = dict(params or {})
    names = {k.rstrip("?"): k.endswith("?") for k in spec["params"]}
    for k, opt in names.items():
        if not opt and (k not in p or p[k] in (None, "")):
            raise ValueError("%s needs %s." % (action, k))
    unknown = [k for k in p if k not in names]
    if unknown:
        raise ValueError("%s does not take %s. It takes: %s." % (action, ", ".join(unknown), ", ".join(names) or "nothing"))
    path = spec["path"]
    for k in re.findall(r"{(\w+)}", path):
        v = str(p.pop(k))
        if not re.match(r"^[A-Za-z0-9._~@:%+=,-][A-Za-z0-9._~@:%+=,/ -]*$", v) or ".." in v:
            raise ValueError("%s is not a valid value." % k)
        path = path.replace("{%s}" % k, httpx.URL("http://x/" + v).raw_path.decode()[1:] if k == "path" else
                            v.replace("/", "%2F").replace(" ", "%20"))
    p.update(spec["fixed"])
    # App-specific shapes
    if app_id == "google":
        return _google_run(fields, action, p)
    if app_id == "microsoft":
        return _microsoft_run(fields, action, p)
    if app_id == "unifi" and action == "update_firmware":
        # The official API has no firmware action yet; the controller's own command does it.
        dev = _unifi_dev(fields, params)
        sites = _send("unifi", fields, "GET", "/v1/sites", query={"limit": 200})
        ref = next((x.get("internalReference") for x in (sites.get("data") or []) if str(x.get("id")) == str(params["site_id"])), None)
        if not ref or not dev.get("macAddress"):
            raise RuntimeError("Could not look up the device or its site on the controller.")
        root = _site(fields["site"]) + ("/proxy/network" if str(fields.get("prefix") or "").startswith("/proxy") else "")
        return _send("unifi", fields, "POST", "", url="%s/api/s/%s/cmd/devmgr" % (root, ref),
                     body={"cmd": "upgrade", "mac": str(dev["macAddress"]).lower()})
    if app_id in ("linear", "monday"):
        if action == "query":
            if _MUTATION.search(str(p.get("query") or "")):
                raise PermissionError("query is read only; use the named write actions to change things.")
            body = {"query": p["query"], "variables": p.get("variables") or {}}
        elif app_id == "linear":
            body = {"query": "mutation($i: IssueCreateInput!) { issueCreate(input: $i) { success issue { identifier url } } }",
                    "variables": {"i": {k: v for k, v in p.items()}}}
        else:
            body = {"query": "mutation($b: ID!, $n: String!, $g: String) { create_item(board_id: $b, item_name: $n, "
                             "group_id: $g) { id } }",
                    "variables": {"b": str(p["board_id"]), "n": p["item_name"], "g": p.get("group_id")}}
        return _send(app_id, fields, "POST", path, body=body)
    if app_id == "jira" and action == "create_issue":
        body = {"fields": {"project": {"key": p["project"]}, "summary": p["summary"],
                           "issuetype": {"name": p.get("issuetype") or "Task"}}}
        if p.get("description"):
            body["fields"]["description"] = _txt_adf(p["description"])
        return _send(app_id, fields, "POST", path, body=body)
    if app_id == "jira" and action == "comment_issue":
        return _send(app_id, fields, "POST", path, body={"body": _txt_adf(p["body"])})
    if app_id == "zendesk" and action == "add_internal_note":
        return _send(app_id, fields, "PUT", path, body={"ticket": {"comment": {"body": p["note"], "public": False}}})
    if app_id == "hubspot" and action.startswith("search_"):
        return _send(app_id, fields, "POST", path, body={"query": p["query"], "limit": int(p.get("limit") or 20)})
    if spec["method"] == "GET":
        return _send(app_id, fields, "GET", path, query={k: (json.dumps(v) if isinstance(v, (dict, list)) else v)
                                                          for k, v in p.items()})
    body = p
    if spec["wrap"]:
        body = {spec["wrap"]: p}
    return _send(app_id, fields, spec["method"], path, body=body)


def n8n_credential(app_id, fields):
    """(n8n credential type, data) for the same login; (None, None) for an app n8n signs in to by itself."""
    if not CATALOG[app_id].get("n8n"):
        return None, None
    t, fn = CATALOG[app_id]["n8n"]
    return t, {k: v for k, v in fn(fields).items() if v not in (None, "")}


def trim(data):
    s = json.dumps(data, default=str)
    if len(s) <= MAX_OUT:
        return s
    return s[:MAX_OUT] + ' ... [cut: the answer was %d characters; ask for fewer items or a smaller page]' % len(s)
