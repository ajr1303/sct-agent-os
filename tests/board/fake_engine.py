"""A stand-in for the engine, for the board drill.

It speaks the small part of the engine's API the team board uses to run an agent
(POST /v1/runs, GET /v1/runs/<id>, GET /v1/runs/<id>/events) and behaves like a well-behaved
agent working one part of a split job: on every run of a task other than the one it is told
to wait for, it calls the real wait_for_tasks tool on the real connectors service, then ends
the run. It counts how many times each task was started; the drill reads that count.

No model, no network beyond the compose network, nothing stored."""
import json, os, re, threading, time, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = os.environ.get("CHAT_TOOLS_TOKEN", "")
BLOCKER_FILE = "/tmp/drill-blocker"            # the drill writes the task to wait for here
RUNS, STARTS, CALLS, LOCK = {}, {}, [], threading.Lock()


def tool(name, args):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}}).encode()
    req = urllib.request.Request("http://connectors:8000/mcp", data=body, method="POST",
                                 headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            out = json.loads(r.read() or b"{}")
        res = out.get("result") or {}
        return ("ERROR: " if res.get("isError") else "") + str(((res.get("content") or [{}])[0]).get("text") or out)[:300]
    except Exception as e:
        return "CALL FAILED: %s" % e


def work(run_id, agent, issue):
    time.sleep(1.5)
    said = "No task in this run."
    try:
        blocker = open(BLOCKER_FILE).read().strip()
    except Exception:
        blocker = ""
    if issue and blocker and issue != blocker:
        said = tool("wait_for_tasks", {"task": issue, "agent_id": agent, "tasks": [blocker]})
        with LOCK:
            CALLS.append({"issue": issue, "at": time.time(), "said": said})
    elif issue == blocker:
        said = "Working on the first part."
    with LOCK:
        RUNS[run_id].update(status="completed", output=said)


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _json(self, code, obj):
        raw = json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        self.rfile.read(n) if n else b""
        path = self.path.split("?")[0].rstrip("/")
        if path == "/v1/runs":
            skey = self.headers.get("X-Hermes-Session-Key") or ""
            agent = (re.search(r"agent:([0-9a-fA-F-]{8,})", skey) or [None, ""])[1]
            issue = (re.search(r"issue:([0-9a-fA-F-]{8,})", skey) or [None, ""])[1]
            run_id = "run_" + uuid.uuid4().hex
            with LOCK:
                RUNS[run_id] = {"run_id": run_id, "status": "running", "output": ""}
                STARTS.setdefault(issue or "(none)", []).append(time.time())
            threading.Thread(target=work, args=(run_id, agent, issue), daemon=True).start()
            return self._json(202, {"run_id": run_id, "status": "running"})
        m = re.match(r"^/v1/runs/([^/]+)/stop$", path)
        if m and m.group(1) in RUNS:
            RUNS[m.group(1)]["status"] = "cancelled"
            return self._json(200, RUNS[m.group(1)])
        self._json(404, {"error": "not found"})

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        if path in ("/health", "/v1/health"):
            return self._json(200, {"status": "ok"})
        if path == "/v1/models":
            return self._json(200, {"object": "list", "data": [{"id": "drill", "object": "model"}]})
        if path == "/_drill":
            with LOCK:
                return self._json(200, {"starts": {k: len(v) for k, v in STARTS.items()},
                                        "times": {k: [round(t - min(v), 1) for t in v] for k, v in STARTS.items()},
                                        "calls": CALLS[-40:]})
        m = re.match(r"^/v1/runs/([^/]+)(/events)?$", path)
        if m and m.group(1) in RUNS:
            run = RUNS[m.group(1)]
            if not m.group(2):
                return self._json(200, run)
            self.send_response(200); self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache"); self.send_header("Connection", "close"); self.end_headers()
            for _ in range(120):
                if run["status"] != "running":
                    break
                time.sleep(0.5)
            evt = "run.completed" if run["status"] == "completed" else "run." + run["status"]
            self.wfile.write(("event: %s\ndata: %s\n\n" % (evt, json.dumps(run))).encode()); self.wfile.flush()
            self.close_connection = True
            return
        self._json(404, {"error": "not found"})


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8642), H).serve_forever()
