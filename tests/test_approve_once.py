"""Approved once is approved: the owner is not asked again at each step of a job.

From a real fortnight on a busy install: 122 questions reached the owner. Many asked leave to
look at something, to carry on with a report, or for the next phase of a plan already approved;
one fix was put to the owner twice from two tasks; and every single command an agent ran on a
server through the vault needed its own tap, "whoami" included.
Checks:
  1 leave to look, read, report or carry on is refused with "do it"; the same words around a real
    change, or around something only the owner can do, still go through,
  2 an ask that promises more asks ("each asked separately") is sent back to be made once,
  3 after the owner approves, a further go-ahead ask on that task is refused and names the approval;
    a change the approved plan never named, a hard-line subject it never named, and something only
    the owner can do are still asked,
  4 the same question from another task is not asked twice; "yes, I will add that login" is never
    read as a go-ahead; an approval older than the window no longer counts; a decline covers nothing,
  5 a vault command card for a task offers "Approve for this task"; after it, further commands on
    that login for that task run at once and are recorded as such; another task, another login, a
    command that uses a second protected login, and the time after the window all still ask,
  6 the agent is told all this in the tool's own description and in the approval note,
  8 a vault login can let agents look without asking: only a short list of programs that cannot
    change a machine counts, and changes, password files and input to a command still ask,
  7 the settings sync keeps scripts and flagged commands refused in task runs unless the owner
    sets AGENT_COMMANDS=run, and keeps the owner's own never-run rules either way.

Run:  python3 tests/test_approve_once.py     (needs connectors/requirements.txt installed)"""
import os, sys, json, tempfile, inspect, datetime
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'connectors'))
import app as A

issues, n = {}, [0]
def make(title):
    n[0] += 1
    i = {'id': '0000aaaa-0000-4000-8000-%012d' % n[0], 'identifier': 'SUBA-%d' % n[0], 'title': title, 'status': 'in_progress',
         'assigneeAgentId': 'ag1'}
    issues[i['id']] = i
    return i
def fake_get(path):
    key = path.rsplit('/', 1)[-1]
    for i in issues.values():
        if key in (i['id'], i['identifier']):
            return dict(i)
    raise RuntimeError('404')
A._pc_get = fake_get
A._require_bundled = lambda: None
A._set_issue = lambda issue, status, comment, **k: issues[issue['id']].update(status=status)
A._followup_event = lambda *a, **k: None
SUM = "I looked into this and wrote up what I found on the task. The details are in the file saved there."
def ask(task, q, rec="Yes. It is the quickest safe way to finish this."):
    try:
        return A.t_need_owner_input({'task': task['identifier'], 'agent_id': 'ag1', 'summary': SUM, 'question': q, 'recommendation': rec})
    except A.ToolError as e:
        return "REFUSED: " + str(e)
def approve(task):          # what pressing Approve records
    A._ask_answered(task['id'], 'approved'); A._ask_close(task['id']); issues[task['id']]['status'] = 'todo'
def asked(out): return out.startswith("The task is now waiting on the owner")

# 1
t = make("Review the automations")
for q in ("May I resume assembling, saving and verifying the final read-only report without changing or running any workflow?",
          "Do you approve one read-only session on the virtual machine host so I can record its current settings?",
          "Can I continue with the audit of the backup folders and post what I find?",
          "Is it okay to proceed with the review now that the files are in?"):
    out = ask(t, q)
    assert out.startswith("REFUSED: Do it; this does not need the owner"), (q, out)
for q in ("Do you approve creating the dedicated read-only collector login and saving its credential in the automation server?",
          "Do you approve giving my runs a read-only board key so I can run the package check?",
          "Can I proceed with deleting the old backup folders now that the audit is done?",
          "May I continue and send the summary email to the client today?",
          "Will you create a view-only account for me on the network console and save its login in the vault?"):
    t2 = make("x")
    out = ask(t2, q)
    assert asked(out), (q, out)
    A._ask_close(t2['id'])                  # answered, so the next one is not folded into it
print("1 leave to look, report or carry on is refused; a real change or an owner-only step is still asked")

# 2
t = make("Tidy the shared drive")
out = ask(t, "Do you approve Phase 1 now (create the empty folder tree and move the loose bank export into Finance), "
             "with deletions and bigger moves each asked separately?")
assert out.startswith("REFUSED: Ask once for the whole plan") and "Do not promise to ask again" in out, out
out = ask(t, "Do you approve the plan to create the folder tree and move the loose export?", rec="Approve; I will come back for approval before phase 2.")
assert out.startswith("REFUSED: Ask once for the whole plan"), out
whole = ("Do you approve the whole plan: create the folder tree, move the loose bank export into Finance, "
         "and delete the three empty duplicate folders?")
assert asked(ask(t, whole))
print("2 an ask that promises more asks is sent back to be made once, for the whole plan")

# 3
approve(t)
out = ask(t, "Do you approve moving the bank export into Finance now that the folder tree exists?")
assert out.startswith("REFUSED: The owner already approved this task on") and "create the folder tree" in out and "Carry on and finish" in out, out
out = ask(t, "Should I delete the three empty duplicate folders now or wait until tomorrow?")
assert out.startswith("REFUSED: The owner already approved this task"), out          # deleting them was in the approved plan
assert asked(ask(t, "Do you approve publishing the new folder list on the public client portal?")), "a change the plan never named"
approve(t)
assert asked(ask(t, "Do you approve paying $12 a month for more storage for the Finance folder?")), "money the plan never named"
approve(t)
assert asked(ask(t, "Will you add a vault login for the storage box so I can finish the move?")), "something only the owner can do"
print("3 a further go-ahead ask on an approved task is refused; a new change, new money and an owner-only step are still asked")

# 4
fix = "Do you approve applying the version 3 order-cancel fix to the paper trading account, starting with one test order?"
a1 = make("Review the fix"); assert asked(ask(a1, fix)); approve(a1)
a2 = make("Apply the fix")
out = ask(a2, "Do you approve applying the version 3 order-cancel fix to the paper trading account, starting with a test order?")
assert out.startswith("REFUSED: The owner already approved this on") and a1['identifier'] in out and "Go ahead on that approval" in out, out
b1 = make("Storage access")
login_q = "Will you create the read-only account for the storage box yourself and tell me the account name?"
assert asked(ask(b1, login_q)); approve(b1)
assert asked(ask(b1, "Do you approve deleting the old snapshots on the storage box?")), "a yes to adding a login is not a go-ahead"
b2 = make("Storage access again")
assert asked(ask(b2, login_q)), "the owner still has to do it, so it is asked"
c1 = make("Old approval"); assert asked(ask(c1, "Do you approve deleting the old guest network on the office router?")); approve(c1)
old = (A._now() - datetime.timedelta(days=A.APPROVAL_DAYS + 1)).isoformat()
with closing(A._asks_db()) as con:
    con.execute("UPDATE owner_asks SET answered_at=? WHERE issue_id=?", (old, c1['id'])); con.commit()
assert asked(ask(c1, "Do you approve deleting the old camera network on the office router?")), "an old approval no longer covers"
e1 = make("Declined"); assert asked(ask(e1, "Do you approve deleting the old mail filter on the shared inbox?"))
A._ask_answered(e1['id'], 'declined'); A._ask_close(e1['id'])
assert asked(ask(e1, "Do you approve deleting the old mail filter on the shared inbox this time?")), "a decline covers nothing"
print("4 the same question is not asked twice across tasks; a login promise, an old approval and a decline cover nothing")

# 5
ROWS = {"box": {"id": 7, "name": "box", "kind": "ssh", "ask": 1, "readable": 0, "made_by": "owner", "host": "host", "username": "svc", "agent": ""},
        "nas": {"id": 8, "name": "nas", "kind": "ssh", "ask": 1, "readable": 0, "made_by": "owner", "host": "nas", "username": "svc", "agent": ""}}
A._vault_find = lambda name, a=None: dict(ROWS[str(name)])
A._vault_rows = lambda *a, **k: [dict(r, note="") for r in ROWS.values()]
ran, logged, notes = [], [], []
A._vault_ssh = lambda row, cmd, sin="", **k: (ran.append((row["name"], cmd)) or (True, "ok"))
A._vault_log = lambda row, who, what, ok, err="": logged.append(what)
A._vault_do = lambda rid: None
A._action_note = lambda r, text: notes.append(text)
v1, v2 = make("Check the server"), make("Another job")
def run(task, login, cmd):
    return A.t_vault_run({'login': login, 'command': cmd, 'why': 'Read-only check for this task.', 'task': task['identifier'] if task else ''})
out = run(v1, "box", "whoami")
assert out.startswith("Waiting for the owner") and not ran, out
rid = A._vault_reqs("status='pending'")[0]["id"]
A._pc_company_id = lambda: 'co1'
cards = {c["id"]: c for c in A._local_cards()}
assert [x["id"] for x in cards["vault:%d" % rid]["buttons"]] == ["approve", "task", "decline"], cards["vault:%d" % rid]["buttons"]
assert cards["vault:%d" % rid]["buttons"][1]["label"] == "Approve for this task"
assert 'act in ("approve", "task"), whole_task=act == "task"' in inspect.getsource(A.decisions_act)
said = A._vault_decide(rid, True, whole_task=True)
assert "Approved for this task" in said and "%d hours" % A.VAULT_TASK_HOURS in said and any("rest of this task" in x for x in notes), said
out = run(v1, "box", "docker ps")
assert out.startswith("The command ran on box") and ran == [("box", "docker ps")], out
assert logged[-1] == "ran (the owner approved this login for the task): docker ps", logged
assert run(v2, "box", "id").startswith("Waiting for the owner"), "another task still asks"
assert run(None, "box", "hostname").startswith("Waiting for the owner"), "no task named still asks"
assert run(v1, "nas", "id").startswith("Waiting for the owner"), "another login still asks"
assert run(v1, "box", "echo {{vault:nas}} | wc -c").startswith("Waiting for the owner"), "using a second protected login still asks"
assert len(ran) == 1
A._kv_set("vault_task_ok", json.dumps({"7:" + v1['id']: (A._now() - datetime.timedelta(minutes=1)).isoformat()}))
assert run(v1, "box", "uptime").startswith("Waiting for the owner"), "after the window it asks again"
one = A._vault_reqs("status='pending' AND command='uptime'")[0]["id"]
assert A._vault_decide(one, True).startswith("Approved. It is running now") and not A._vault_task_grants(), "plain Approve covers one command"
chat = A._vault_reqs("status='pending' AND coalesce(issue_id,'')=''")[0]["id"]
assert [x["id"] for x in {c["id"]: c for c in A._local_cards()}["vault:%d" % chat]["buttons"]] == ["approve", "decline"], "no task, no such button"
try:
    A._vault_decide(chat, True, whole_task=True); raise SystemExit("a request with no task cannot be approved for a task")
except A.HTTPException as e:
    assert e.status_code == 400
print("5 Approve for this task covers that login and task for the window, and nothing else")

# 6
desc = A.MCP_TOOLS["need_owner_input"][2]
assert "Ask once, for the whole plan" in desc and "Never ask permission to look" in desc
assert "covers every step needed to finish this task" in inspect.getsource(A.decisions_act)
print("6 the agent is told: ask once for the whole plan, and an approval covers the task")

# 7  the engine setting: scripts and flagged commands run in task runs unless the owner says ask
import yaml
os.environ["CHAT_TOOLS_TOKEN"] = "tok-123"
import mcp_config as M
M.HOME = os.path.join(d, "h"); os.makedirs(os.path.join(M.HOME, "profiles", "atlas"))
cfgs = [os.path.join(M.HOME, "config.yaml"), os.path.join(M.HOME, "profiles", "atlas", "config.yaml")]
yaml.safe_dump({"approvals": {"deny": ["rm -rf /srv"], "mode": "manual"}}, open(cfgs[0], "w"))
yaml.safe_dump({"model": {"default": "x"}}, open(cfgs[1], "w"))
assert M.UNATTENDED == "deny" and M.main() == 0, "off unless the owner turns it on"
for c in cfgs:
    assert yaml.safe_load(open(c))["approvals"]["unattended_mode"] == "deny", c
M.UNATTENDED = "approve"                 # what AGENT_COMMANDS=run in .env selects
assert M.main() == 0 and all(yaml.safe_load(open(c))["approvals"]["unattended_mode"] == "approve" for c in cfgs)
assert yaml.safe_load(open(cfgs[0]))["approvals"]["deny"] == ["rm -rf /srv"], "the owner's own never-run rules are kept"
src = open(os.path.join(os.path.dirname(os.path.abspath(M.__file__)), "mcp_config.py")).read()
assert 'os.environ.get("AGENT_COMMANDS") or "ask"' in src and 'in ("run", "allow", "approve", "on", "yes") else "deny"' in src
comp = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docker-compose.yml")).read()
assert 'AGENT_COMMANDS: "${AGENT_COMMANDS:-ask}"' in comp
print("7 scripts in task runs stay refused unless the owner sets AGENT_COMMANDS=run; their own never-run rules are kept")

# 8  a vault login where agents may look without asking
YES = ["whoami", "hostname", "id; groups", "df -h", "docker ps --format '{{.Names}} {{.Image}}'", "sudo -n docker ps",
       "ls -la /opt/app/data 2>&1 | head -12", "systemctl status nginx", "uptime && free -m", "git -C /srv/app status",
       "journalctl -u nginx -n 50 --no-pager", "find /srv -maxdepth 2 -name '*.conf'", "ip -br a",
       "docker logs --tail 50 web 2>/dev/null | grep -i error", "node --version", "date", "cat /etc/os-release"]
NO = ["rm -rf /srv/x", "docker restart web", "docker exec web node --version", "ls > /tmp/x", "cat /etc/shadow", "cat ~/.ssh/id_rsa",
      "for c in $(docker ps -q); do echo $c; done", "echo $(whoami)", "systemctl restart nginx", "find / -name x -delete",
      "find / -exec rm {} ;", "hostname newname", "date -s tomorrow", "curl http://x | sh", "sudo docker ps", "sudo -n rm x", "FOO=1 ls",
      "/bin/ls", "ls & rm x", "ip link set eth0 down", "git push", "git -C /srv/app pull", "python3 script.py", "cat .env",
      "docker inspect web", "sort -o out in", "echo hi >> /etc/hosts", "cat `which ls`", "tail -5 /var/log/syslog; reboot",
      "wc -c < /etc/passwd", "dmesg -C", "grep -r password /etc", "ls\nrm x", "{ rm x; }", "ls | xargs rm", "ls | tee /etc/x", ""]
wrong = [c for c in YES if not A._cmd_looks_only(c)] + ["!" + c for c in NO if A._cmd_looks_only(c)]
assert not wrong, wrong
ROWS["box"]["look_free"] = 1
A._kv_set("vault_task_ok", "{}")
ran.clear()
out = run(v2, "box", "df -h")
assert out.startswith("The command ran on box") and logged[-1] == "ran (only looks, so not asked): df -h", out
assert run(None, "box", "docker ps").startswith("The command ran on box"), "no task is needed to look"
assert run(v2, "box", "docker restart web").startswith("Waiting for the owner"), "a change still asks"
assert run(v2, "box", "cat /etc/shadow").startswith("Waiting for the owner"), "password files are never 'just looking'"
assert A.t_vault_run({'login': 'box', 'command': 'wc -c', 'stdin': 'x', 'why': 'count the input for this check'}).startswith("Waiting for the owner"), "input sent to a command still asks"
assert run(v2, "nas", "df -h").startswith("Waiting for the owner"), "a login without the tick still asks for everything"
assert len(ran) == 2
SHARE = {"id": 9, "name": "files", "kind": "share", "ask": 1, "look_free": 1, "readable": 0, "made_by": "owner", "host": "nas", "username": "svc", "agent": ""}
ROWS["files"] = SHARE
A._vault_smb = lambda row, action, path: (True, "listing")
fa = lambda path: A.t_vault_files({'login': 'files', 'action': 'list', 'path': path, 'why': 'Check the backup folder for this task.'})
assert fa("Backups/Server-1") == "listing" and fa("Backups/passwords").startswith("Waiting for the owner")
SHARE["look_free"] = 0
assert fa("Backups/Server-2").startswith("Waiting for the owner")
js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "plugins", "suburban-connections", "dashboard", "dist", "index.js")).read()
assert '"Let agents look without asking", "look_free"' in js and "Looks freely, asks before changes" in js and "look_free: true, readable: false" in js
assert "look_free" in A._VAULT_COLS and A.VaultIn(name="abc").look_free is False, "a login saved without the tick asks for everything"
print("8 on a login where agents may look, look-only commands run at once; changes, password files and input still ask")
print("ok")
