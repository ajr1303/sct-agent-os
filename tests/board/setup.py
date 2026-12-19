"""Runs INSIDE the connectors container (piped in by drill.sh). Uses the service's own code to
set up the drill on the real team board: a company, one agent, and tasks."""
import json, sys
import app

step = sys.argv[1]
cid = app._pc_company_id()
if step == "team":
    if not cid:
        made = app._pc_send("POST", "/api/companies", {"name": "Drill Co"}, what="create the test company")
        cid = made.get("id") or app._pc_company_id()
    text = ("You are the drill agent for a test company. You report to the owner. You own the tasks you are given. "
            "You hand nothing off. Done means the task is closed with a short result. ") * 2
    r = app.create_agent(app.AgentCreate(name="Drill Agent", instructions=text, role="engineer"), _auth=True)
    print(json.dumps({"company": cid, "agent": (r.get("agent") or {}).get("id")}))
elif step == "task":
    _c, agents = app._tool_agents()
    agent = next(a for a in agents if a.get("name") == "Drill Agent")
    rec = app._create_issue_rec(cid, agent, sys.argv[2], sys.argv[3], "medium", part=True)
    print(json.dumps({"id": rec.get("id"), "key": rec.get("identifier") or rec.get("humanKey")}))
elif step == "look":
    out = {}
    for iid in sys.argv[2:]:
        try:
            i = app._pc_get("/api/issues/" + iid)
            out[iid] = {"key": i.get("identifier"), "status": i.get("status"),
                        "waits_on": [b.get("identifier") for b in (i.get("blockedBy") or [])]}
        except Exception as e:
            out[iid] = {"error": str(e)[:120]}
    from contextlib import closing
    with closing(app.get_db()) as con:
        out["try_counter"] = [list(r) for r in con.execute("SELECT issue_key, attempts, blocked FROM run_budget").fetchall()]
    try:
        out["comments"] = {iid: len(app._pc_get("/api/issues/" + iid + "/comments") or []) for iid in sys.argv[2:]}
    except Exception as e:
        out["comments"] = str(e)[:120]
    print(json.dumps(out))
