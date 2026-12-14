#!/usr/bin/env python3
"""Every call a dashboard page makes must be able to arrive.

Three things have each shipped broken once, all silently:
  1. a page called a route the proxy answers 404 for (the Tasks "automatically stopped" banner),
  2. a page sent a file to a route held to the proxy's 1 MB default (Brain import, voice),
  3. a page called a route that did not exist, or with the wrong method.

This reads the pages (plugins/*/dashboard/dist/index.js and brand/), the routes in
connectors/app.py and the dashboard server block of templates/nginx.conf, picks the proxy
location for each call the way nginx does, and fails on any of the three.

It reads code as text, so it sees calls written as api("/path" + x, {...}) or with the literal
"/api/connectors/..." prefix. A call built some other way is not seen; keep to those two forms.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREFIX = "/api/connectors"
# A request body that is a file or a recording, by the names the pages use for one. A page that
# uploads under another name should use one of these, so this check can see it.
UPLOAD = re.compile(r"body:\s*(?:[\w.]*\.)?(?:blob|file|fd|f|form|formData)\b(?![.(])")


# ---- the proxy: locations of the dashboard server block, chosen as nginx chooses ----------
def proxy_locations():
    conf = open(os.path.join(ROOT, "templates", "nginx.conf")).read()
    first = conf.split("\nserver {")[1]          # the dashboard server (listen 9119) comes first
    locs = []
    for m in re.finditer(r"\n    location\s+(?:(=|\^~|~\*?)\s+)?(\S+)\s*\{", first):
        depth, i = 1, m.end()
        while depth and i < len(first):
            depth += {"{": 1, "}": -1}.get(first[i], 0)
            i += 1
        body = first[m.end():i]
        size = re.search(r"client_max_body_size\s+(\d+)([kmg]?)", body, re.I)
        mb = None
        if size:
            mb = int(size.group(1)) * {"": 1 / 1048576, "k": 1 / 1024, "m": 1, "g": 1024}[size.group(2).lower()]
        locs.append({"mod": m.group(1) or "", "path": m.group(2), "closed": bool(re.search(r"return\s+404", body)), "max_mb": mb})
    return locs


def pick(locs, uri):
    for l in locs:
        if l["mod"] == "=" and l["path"] == uri:
            return l
    best = None
    for l in locs:
        if l["mod"] in ("", "^~") and not l["path"].startswith("@") and uri.startswith(l["path"]):
            if best is None or len(l["path"]) > len(best["path"]):
                best = l
    if best and best["mod"] == "^~":
        return best
    for l in locs:
        if l["mod"].startswith("~") and re.search(l["path"], uri, re.I if l["mod"] == "~*" else 0):
            return l
    return best


# ---- the server: its routes ------------------------------------------------------------------
def routes():
    src = open(os.path.join(ROOT, "connectors", "app.py")).read()
    out = []
    for m in re.finditer(r'@app\.(get|post|put|delete|patch)\(\s*"([^"]+)"', src):
        out.append((m.group(1).upper(), m.group(2)))
    for m in re.finditer(r'@app\.api_route\(\s*"([^"]+)"', src):
        out.append(("*", m.group(1)))
    return out


def route_match(call, route):
    a, b = call.strip("/").split("/"), route.strip("/").split("/")
    if b and b[-1].startswith("{") and ":path" in b[-1]:
        return len(a) >= len(b) and all(x == y or x == "{}" or y.startswith("{") for x, y in zip(a, b[:-1]))
    return len(a) == len(b) and all(x == y or x == "{}" or y.startswith("{") for x, y in zip(a, b))


# ---- the pages: every call they make -----------------------------------------------------------
def call_args(text, i):
    depth, quote, start, out, j = 0, None, i + 1, [], i
    while j < len(text):
        c = text[j]
        if quote:
            if c == "\\":
                j += 2
                continue
            if c == quote:
                quote = None
        elif c in "\"'`":
            quote = c
        elif c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
            if depth == 0:
                out.append(text[start:j])
                return out
        elif c == "," and depth == 1:
            out.append(text[start:j])
            start = j + 1
        j += 1
    return out


def to_path(expr):
    """'"/a/" + id + "/b"' -> '/a/{}/b'. Query strings are dropped."""
    pieces, cur, depth, quote = [], "", 0, None
    for c in expr.strip():
        if quote:
            cur += c
            if c == quote:
                quote = None
            continue
        if c in "\"'":
            quote = c
        elif c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
        elif c == "+" and depth == 0:
            pieces.append(cur.strip())
            cur = ""
            continue
        cur += c
    pieces.append(cur.strip())
    path = ""
    for p in pieces:
        m = re.match(r"^[\"'](.*)[\"']$", p, re.S)
        if m:
            path += m.group(1)
        elif "?" in path:
            break
        elif re.search(r"[\"']/[\w-]+[\"']", p):
            path += "/{}"            # (on ? "/deactivate" : "/activate"): one more segment
        elif not re.search(r"[\"'][?&]", p):
            path += "{}"
    path = path.split("?")[0]
    return re.sub(r"(\{\})+", "{}", path)


def page_calls():
    files = sorted(glob.glob(os.path.join(ROOT, "plugins", "*", "dashboard", "dist", "index.js")))
    files += sorted(glob.glob(os.path.join(ROOT, "brand", "*.js")) + glob.glob(os.path.join(ROOT, "brand", "*.html")))
    calls = []
    for f in files:
        text = open(f, errors="ignore").read()
        name = os.path.relpath(f, ROOT)
        for m in re.finditer(r"(?<![\w.])api\(", text):
            args = call_args(text, m.end() - 1)
            if not args or not re.match(r"\s*[\"']/", args[0]):
                continue
            rest = ",".join(args[1:])
            meth = re.search(r"method:\s*[\"'](\w+)[\"']", rest)
            calls.append({"file": name, "line": text.count("\n", 0, m.start()) + 1, "path": to_path(args[0]),
                          "method": meth.group(1).upper() if meth else ("?" if "method:" in rest else "GET"),
                          "upload": bool(UPLOAD.search(rest))})
        for m in re.finditer(r"[\"']" + re.escape(PREFIX) + r"(/[^\"']*)[\"']", text):
            tail = text[m.end():m.end() + 400]
            more = re.match(r"\s*\+\s*([^,;]+?)(?=,\s*\{|\)|;|,\s*$)", tail)
            path = to_path('"%s"%s' % (m.group(1), (" + " + more.group(1)) if more else ""))
            meth = re.search(r"method:\s*[\"'](\w+)[\"']", tail[:260])
            calls.append({"file": name, "line": text.count("\n", 0, m.start()) + 1, "path": path,
                          "method": meth.group(1).upper() if meth else "?",
                          "upload": bool(UPLOAD.search(tail[:260]))})
    return [c for c in calls if c["path"] not in ("", "/")]


def main():
    locs, rts, calls = proxy_locations(), routes(), page_calls()
    if len(calls) < 100 or len(rts) < 100 or len(locs) < 8:
        print("check-reach: found %d calls, %d routes, %d proxy locations: the reader is broken, not the code." % (len(calls), len(rts), len(locs)))
        return 1
    bad, seen = [], set()
    for c in calls:
        key = (c["file"], c["method"], c["path"], c["upload"])
        if key in seen:
            continue
        seen.add(key)
        where = "%s:%d  %s %s" % (c["file"], c["line"], c["method"], c["path"])
        loc = pick(locs, PREFIX + c["path"].replace("{}", "1"))
        if loc is None or loc["closed"]:
            bad.append(where + "\n    the proxy answers 404 for this path (templates/nginx.conf, location %s)" % (loc["path"] if loc else "?"))
            continue
        hits = [r for r in rts if route_match(c["path"], r[1])]
        if not hits:
            bad.append(where + "\n    no such route in connectors/app.py")
        elif c["method"] != "?" and not any(r[0] in (c["method"], "*") for r in hits):
            bad.append(where + "\n    the route exists, but not for %s (it takes %s)" % (c["method"], ", ".join(sorted({r[0] for r in hits}))))
        elif c["upload"] and not loc["max_mb"]:
            bad.append(where + "\n    sends a file, but its proxy location has no client_max_body_size, so anything over 1 MB is refused. "
                               "Add the path to the upload location in templates/nginx.conf.")
    if bad:
        print("Calls a dashboard page makes that cannot arrive:\n")
        print("\n".join("  " + b for b in bad))
        return 1
    print("reach ok: %d distinct page calls, each open at the proxy and matched to a route" % len(seen))
    return 0


if __name__ == "__main__":
    sys.exit(main())
