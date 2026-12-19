"""No agent tool can put the same note on a task twice.

The team board wakes a task's agent whenever a note lands on it, and a note written by Agent OS
looks to the board like the owner speaking. So any tool that repeats its note when called twice
becomes a loop: note, woken, same call, same note, woken. Fixing tools one at a time leaves the
next one open, so the rule is enforced in one place: the function every write to the board
goes through.

Checks:
  - during a tool call, a note repeated on the same task is not sent again; the rest of that
    write (a status change, for instance) still is,
  - a different note, the same note on another task, and the same note after the hold time all go,
  - a note that failed to send is not counted as sent,
  - the owner's own actions are never held, however often they repeat,
  - through the real tool entry point, calling a note-writing tool twice sends one note,
  - nothing in the service writes a note to the board except through that one function.

Run:  python3 tests/test_no_repeat_notes.py     (needs connectors/requirements.txt installed)"""
import os, re, sys, tempfile
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'connectors'))
import app as A
from fastapi import HTTPException

SENT, FAIL = [], {"on": False}


def send_now(key, method, path, body, what):
    if FAIL["on"]:
        raise HTTPException(status_code=502, detail="Could not reach Paperclip")
    SENT.append((method, path, dict(body or {})))
    return {"ok": True}


A._pc_send_now = send_now
A._pc_key = lambda: "board-key"


def in_tool(fn):
    mark = A._TOOL_CALL.set("some_tool")
    try:
        return fn()
    finally:
        A._TOOL_CALL.reset(mark)


def notes():
    return [b.get("comment") or b.get("body") for _m, p, b in SENT if (b.get("comment") or (p.endswith("/comments") and b.get("body")))]


NOTE = "Waiting on SCT-1. This task continues by itself when they are finished."

# 1. The same note on the same task, during tool calls: sent once. The status change still goes.
for _ in range(4):
    in_tool(lambda: A._pc_send("PATCH", "/api/issues/i2", {"status": "blocked", "comment": NOTE}))
assert notes() == [NOTE], SENT
assert len(SENT) == 4 and all(b.get("status") == "blocked" for _m, _p, b in SENT), SENT
for _ in range(3):
    out = in_tool(lambda: A._pc_send("POST", "/api/issues/i2/comments", {"body": "Still working on it."}))
assert notes() == [NOTE, "Still working on it."] and "skipped" in out, (SENT, out)
in_tool(lambda: A._pc_send("PATCH", "/api/issues/i2", {"comment": "  Waiting on SCT-1.   This task continues by itself\nwhen they are finished. "}))
assert len(notes()) == 2, "the same words with different spacing were sent again"
print("1 a repeated note is sent once; the rest of the change still goes through")

# 2. What must still be sent.
in_tool(lambda: A._pc_send("PATCH", "/api/issues/i2", {"comment": "Waiting on SCT-1 and SCT-3."}))      # different words
in_tool(lambda: A._pc_send("PATCH", "/api/issues/i7", {"comment": NOTE}))                                # another task
assert len(notes()) == 4, SENT
for k in list(A._NOTES_SENT):
    A._NOTES_SENT[k] -= (A.NOTE_REPEAT_MINUTES + 1) * 60                                                 # the hold time passes
in_tool(lambda: A._pc_send("PATCH", "/api/issues/i2", {"comment": NOTE}))
assert len(notes()) == 5, SENT
print("2 a different note, another task, and the same note after the hold time are all sent")

# 3. A note that could not be sent is not counted as sent.
FAIL["on"] = True
try:
    in_tool(lambda: A._pc_send("POST", "/api/issues/i9/comments", {"body": "Result attached."}))
    raise AssertionError("expected the send to fail")
except HTTPException:
    pass
FAIL["on"] = False
in_tool(lambda: A._pc_send("POST", "/api/issues/i9/comments", {"body": "Result attached."}))
assert notes()[-1] == "Result attached." and len(notes()) == 6, SENT
print("3 a failed send is not remembered as sent")

# 4. The owner's own actions are never held.
n = len(notes())
for _ in range(3):
    A._pc_send("POST", "/api/issues/i2/comments", {"body": "Try again."})
    A._pc_send("PATCH", "/api/issues/i2", {"status": "todo", "comment": "Approved by the owner."})
assert len(notes()) == n + 6, SENT
print("4 the owner's repeated replies all go through")

# 5. Through the real tool entry point: a tool that writes a note, called three times.
def t_demo(a):
    A._pc_send("POST", "/api/issues/%s/comments" % a["task"], {"body": "Checked the invoice. Nothing to change."})
    return "noted"


A.MCP_TOOLS["demo_note"] = (t_demo, "all", "test only", {"type": "object", "properties": {}})
n = len(notes())
for _ in range(3):
    r = A._mcp_rpc({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "demo_note", "arguments": {"task": "i5"}}}, "chat")
    assert r["result"]["content"][0]["text"] == "noted", r
assert len(notes()) == n + 1, SENT
assert A._TOOL_CALL.get() == "", "the tool-call mark leaked past the call"
del A.MCP_TOOLS["demo_note"]
print("5 a note-writing tool called three times sends one note")

# 6. Every note goes through the one gate: no other code path talks to the board about a task's notes.
src = open(os.path.join(HERE, '..', 'connectors', 'app.py'), encoding='utf-8').read()
direct = [m.start() for m in re.finditer(r"\.(?:post|patch|put|request)\(\s*(?:\"[A-Z]+\",\s*)?PAPERCLIP_URL", src)]
gate = src.index("def _pc_send_now(")
gate_end = src.index("\ndef ", gate + 10)
bad = []
for pos in direct:
    if gate <= pos < gate_end:
        continue
    chunk = src[pos:pos + 400]
    if "/comments" in chunk or re.search(r"[\"']comment[\"']\s*:", chunk) or re.search(r"/issues/\"\s*\+", chunk):
        bad.append(src.count("\n", 0, pos) + 1)
assert not bad, "a write to a task's notes bypasses _pc_send at line(s) %s" % bad
assert src.count("def _pc_send(") == 1 and "_note_is_repeat(" in src[src.index("def _pc_send("):gate]
print("6 no code path writes a task note except through the gate (%d direct board calls checked)" % len(direct))
print("ALL OK")
