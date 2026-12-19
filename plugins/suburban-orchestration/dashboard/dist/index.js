(function () {
  "use strict";
  var TAG = "[suburban-orchestration]";

  function whenReady(cb, tries) {
    tries = tries || 0;
    var P = window.__HERMES_PLUGINS__, S = window.__HERMES_PLUGIN_SDK__;
    if (P && S && S.React) { cb(P, S); return; }
    if (tries > 200) { try { console.warn(TAG, "SDK not ready"); } catch (e) {} return; }
    setTimeout(function () { whenReady(cb, tries + 1); }, 50);
  }

  whenReady(function (PLUGINS, SDK) {
    var h = SDK.React.createElement;

    // A load that failed keeps its reason: "could not load" is a different answer from "nothing here".
    function failed(e) { return { failed: String((e && e.message) || e || "no answer") }; }
    function couldNot(what, why, again) {
      return h("div", { style: { padding: "14px 16px", fontSize: 13, color: "#f2c66d" } }, "Could not load " + what + ": " + why + " ",
        again ? h("button", { onClick: again, style: { background: "none", border: "1px solid currentColor", color: "inherit", borderRadius: 6,
          padding: "2px 9px", marginLeft: 8, cursor: "pointer", font: "inherit" } }, "Try again") : null);
    }
    var hooks = SDK.hooks || {};
    var useState = hooks.useState, useEffect = hooks.useEffect;
    var hapi = SDK.api || {};

    function api(path, opts) {
      opts = opts || {};
      opts.credentials = "same-origin";
      opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
      return fetch("/api/connectors" + path, opts).then(function (r) {
        return r.text().then(function (txt) {
          var j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch (e) {}
          if (!r.ok) throw new Error((j && (j.error || j.detail)) || ("HTTP " + r.status));
          return j;
        });
      });
    }

    // "Waiting on you" is the same count every page shows: decisions the owner can answer.
    // (It used to be the team board's raw attention total, which also counts alerts and work
    // the lead agent is already sorting out.)
    function waitingCount(ov) {
      var o = ov && ov.owner;
      if (!o || o.decisions == null) return null;
      return String(o.decisions) + (o.checked === false ? "+" : "");
    }

    function pcUrl() { var L = window.__SCT_LINKS__; if (L && L.paperclip) return L.paperclip; return location.protocol + "//" + location.hostname + ":3100/"; }
    function openPc() { try { window.open(pcUrl(), "_blank", "noopener"); } catch (e) {} }

    function Orchestration() {
      var s;
      s = useState(null); var status = s[0], setStatus = s[1];
      s = useState(null); var ov = s[0], setOv = s[1];
      s = useState(null); var loadErr = s[0], setLoadErr = s[1];      // the status read failed: not the same as "not set up"
      s = useState(null); var ovErr = s[0], setOvErr = s[1];
      s = useState("");   var apiKey = s[0], setApiKey = s[1];
      s = useState(false); var busy = s[0], setBusy = s[1];
      s = useState(null); var err = s[0], setErr = s[1];
      s = useState(false); var showCreate = s[0], setShowCreate = s[1];
      s = useState("");   var cName = s[0], setCName = s[1];
      s = useState("");   var cInstr = s[0], setCInstr = s[1];
      s = useState("general"); var cRole = s[0], setCRole = s[1];
      s = useState("");   var cModel = s[0], setCModel = s[1];
      s = useState([]);   var modelOpts = s[0], setModelOpts = s[1];
      s = useState(false); var cBusy = s[0], setCBusy = s[1];
      s = useState(null); var cErr = s[0], setCErr = s[1];
      s = useState(null); var delId = s[0], setDelId = s[1];
      s = useState(null); var editId = s[0], setEditId = s[1];
      s = useState("general"); var eRole = s[0], setERole = s[1];
      s = useState("");   var eInstr = s[0], setEInstr = s[1];
      s = useState(null); var eBase = s[0], setEBase = s[1];      // what the edit form loaded; null until it has
      s = useState(false); var eBusy = s[0], setEBusy = s[1];
      s = useState(false); var eLoad = s[0], setELoad = s[1];
      s = useState(null); var eErr = s[0], setEErr = s[1];
      s = useState("create"); var cTab = s[0], setCTab = s[1];   // create | invite
      s = useState("");   var iMsg = s[0], setIMsg = s[1];
      s = useState(null); var iRes = s[0], setIRes = s[1];
      s = useState(false); var iBusy = s[0], setIBusy = s[1];
      s = useState(null); var iErr = s[0], setIErr = s[1];
      s = useState(false); var iCopied = s[0], setICopied = s[1];
      s = useState([]);   var tpls = s[0], setTpls = s[1];
      s = useState("");   var bName = s[0], setBName = s[1];
      s = useState("");   var bAbout = s[0], setBAbout = s[1];
      s = useState(false); var bOpen = s[0], setBOpen = s[1];
      s = useState(false); var bBusy = s[0], setBBusy = s[1];
      s = useState(null); var bMsg = s[0], setBMsg = s[1];
      s = useState(false); var bSet = s[0], setBSet = s[1];
      function saveBusiness(e) {
        if (e) e.preventDefault();
        setBBusy(true); setBMsg(null);
        api("/orchestration/business", { method: "PUT", body: JSON.stringify({ name: bName, about: bAbout }) })
          .then(function () { setBBusy(false); setBSet(!!(bName || bAbout)); setBMsg("Saved. Agents will use this from their next task."); })
          .catch(function (e2) { setBBusy(false); setBMsg("Could not save: " + String(e2.message || e2)); });
      }
      s = useState("");   var tplId = s[0], setTplId = s[1];
      s = useState(null); var runBusy = s[0], setRunBusy = s[1];  // agent id mid pause/resume
      s = useState(null); var runErr = s[0], setRunErr = s[1];
      s = useState(null); var runNote = s[0], setRunNote = s[1];   // a resume the board has not let through yet
      s = useState(null); var company = s[0], setCompany = s[1];
      s = useState(false); var coBusy = s[0], setCoBusy = s[1];
      s = useState(null); var link = s[0], setLink = s[1];        // {state: "waiting"|"failed", message}
      s = useState("");   var linkEmail = s[0], setLinkEmail = s[1];
      s = useState(false); var showKey = s[0], setShowKey = s[1];

      function resumeCompany() {
        setRunErr(null); setCoBusy(true);
        api("/orchestration/company/resume", { method: "POST" })
          .then(function () { setCoBusy(false); load(); })
          .catch(function (e2) { setCoBusy(false); setRunErr("Couldn't resume the company: " + String(e2.message || e2)); });
      }
      function capOffAndResume() {
        setRunErr(null); setCoBusy(true);
        api("/orchestration/budget", { method: "POST", body: JSON.stringify({ budget_cents: 0 }) })
          .then(function () { return api("/orchestration/company/resume", { method: "POST" }); })
          .then(function () { setCoBusy(false); load(); })
          .catch(function (e2) { setCoBusy(false); setRunErr("Couldn't turn off the cap / resume: " + String(e2.message || e2)); });
      }
      function pauseWhy(r) {
        r = String(r || "").toLowerCase();
        if (r === "budget") return "its dollar budget hard-stop tripped. With Hermes agents this usually happens at $0 spent: their runs report tokens but no dollar cost, so Paperclip can't price them and fails closed. Agent OS protects spend with the run fast-stop and your LLM provider's spend limit instead, so turning this cap off is the recommended fix.";
        if (r === "company_archived") return "the company was archived.";
        return "it was paused by hand.";
      }

      function isPaused(a) { return String(a.status || "").toLowerCase() === "paused"; }
      function toggleRun(a) {
        setRunErr(null); setRunBusy(a.id);
        var act = isPaused(a) ? "resume" : "pause";
        setRunNote(null);
        api("/orchestration/agents/" + encodeURIComponent(a.id) + "/" + act, { method: "POST" })
          .then(function (r) {
            setRunBusy(null); load();
            if (act === "resume" && r && r.resumed === false) {
              // The board said OK but the agent is still paused. Say why, and keep the page
              // fresh while Agent OS keeps trying, so the change shows without a reload.
              setRunNote({ id: a.id, text: a.name + " is not resumed yet: " + (r.why || "the board still holds it.") +
                (r.retrying ? " Agent OS keeps trying and switches it on as soon as the board allows. Nothing more to press." : "") });
              if (r.retrying) {
                var left = 40;
                (function again() {
                  if (--left < 0) return;
                  setTimeout(function () { load(); again(); }, 8000);
                })();
              }
            }
          })
          .catch(function (e2) { setRunBusy(null); setRunErr((act === "resume" ? "Couldn't resume " : "Couldn't pause ") + a.name + ": " + String(e2.message || e2)); });
      }
      function genInvite(e) {
        if (e) e.preventDefault();
        setIErr(null); setIRes(null); setICopied(false); setIBusy(true);
        api("/orchestration/invite-prompt", { method: "POST", body: JSON.stringify({ message: iMsg }) })
          .then(function (r) { setIBusy(false); setIRes(r); })
          .catch(function (e2) { setIBusy(false); setIErr(String(e2.message || e2)); });
      }
      function copyInvite() {
        var t = (iRes && iRes.inviteMessage) || "";
        try {
          navigator.clipboard.writeText(t).then(function () { setICopied(true); setTimeout(function () { setICopied(false); }, 2500); });
        } catch (e) {}
      }

      function load() {
        api("/orchestration/status").then(function (st) {
          setStatus(st); setLoadErr(null);
          if (st.connected) {
            api("/orchestration/overview").then(function (o) { setOv(o); setOvErr(null); }).catch(function (e) { setOvErr(String(e.message || e)); });
            api("/orchestration/company").then(setCompany).catch(function () {});
          }
        }).catch(function (e) { setLoadErr(String(e.message || e)); });   // keep what was shown: a failed check is not "team not linked"
      }
      useEffect(function () {
        load();
        api("/orchestration/business").then(function (d) {
          if (!d) return; setBName(d.name || ""); setBAbout(d.about || ""); setBSet(!!(d.name || d.about)); setBOpen(!(d.name || d.about));
        }).catch(function () {});
        api("/orchestration/agent-templates").then(function (d) { setTpls((d && d.templates) || []); }).catch(function () {});
        try {
          Promise.resolve(hapi.getModelOptions && hapi.getModelOptions()).then(function (m) {
            if (!m || !m.providers) return;
            var opts = [];
            m.providers.forEach(function (p) {
              if (!p.authenticated) return;
              (p.models || []).forEach(function (md) {
                var id = (md && (md.id || md.slug || md.name)) || md;
                if (typeof id !== "string") return;
                opts.push({ v: p.slug + "|" + id, label: p.name + " · " + id });
              });
            });
            setModelOpts(opts);
            if (opts.length) setCModel(opts[0].v);
          }).catch(function () {});
        } catch (e) {}
        var t = setInterval(load, 30000);
        return function () { clearInterval(t); };
      }, []);

      // "Link my team": the server picks the request up within a minute. Poll until it
      // reports back, then reload.
      function linkTeam() {
        setErr(null); setLink({ state: "waiting" });
        api("/orchestration/link", { method: "POST", body: JSON.stringify({ email: linkEmail.trim() }) })
          .then(function () {
            var tries = 0;
            (function poll() {
              tries += 1;
              api("/orchestration/link").then(function (r) {
                if (r.connected) { setLink(null); load(); return; }
                if (r.result && r.result.ok === false) { setLink({ state: "failed", message: r.result.message }); return; }
                if (tries > 40) { setLink({ state: "failed", message: "This is taking longer than expected. Ask whoever installed this system to check it, or try again." }); return; }
                setTimeout(poll, 4000);
              }).catch(function () { setTimeout(poll, 4000); });
            })();
          })
          .catch(function (e2) { setLink({ state: "failed", message: String(e2.message || e2) }); });
      }
      function connect(e) {
        if (e) e.preventDefault();
        setErr(null);
        if (!apiKey.trim()) { setErr("Paste the Paperclip board API key."); return; }
        setBusy(true);
        api("/orchestration/connect", { method: "POST", body: JSON.stringify({ api_key: apiKey }) })
          .then(function () { setBusy(false); setApiKey(""); load(); })
          .catch(function (e2) { setBusy(false); setErr(String(e2.message || e2)); });
      }
      function disconnect() {
        api("/orchestration/connection", { method: "DELETE" }).then(function () { setOv(null); load(); }).catch(function () {});
      }
      function createAgent(e) {
        if (e) e.preventDefault();
        setCErr(null);
        var nm = cName.trim();
        if (!nm) { setCErr("Enter an agent name."); return; }
        setCBusy(true);
        // 1) Create the Hermes runtime profile (this is the agent in the Agents tab,
        //    with the chosen model). createProfile sets the model inline.
        var parts = (cModel || "").split("|");
        var provider = parts[0], model = parts[1];
        var profileBody = (provider && model) ? { name: nm, provider: provider, model: model } : { name: nm };
        // A profile left over from an earlier attempt (when the second step failed)
        // is fine: carry on and register it.
        function exists(x) { return /exist/i.test(String(x || "")); }
        Promise.resolve(hapi.createProfile ? hapi.createProfile(profileBody) : null)
          .catch(function (pe) { if (exists(pe && pe.message || pe)) return null; throw pe; })
          .then(function (res) {
            if (res && res.ok === false && !exists(res.error || res.message)) throw new Error(res.error || res.message || "Could not create the Hermes profile.");
            // 2) Register it in Paperclip for management (role, org, approvals).
            return api("/orchestration/agents", { method: "POST", body: JSON.stringify({ name: nm, instructions: cInstr, role: cRole }) });
          })
          .then(function () { setCBusy(false); setShowCreate(false); setCName(""); setCInstr(""); setCRole("general"); setTplId(""); load(); })
          .catch(function (e2) { setCBusy(false); setCErr(String(e2.message || e2)); });
      }
      function delAgent(a) {
        setDelId(null);
        api("/orchestration/agents/" + a.id, { method: "DELETE" })
          .then(function () {
            // Also remove the matching Hermes profile for unified agents (best-effort).
            try { if (hapi.deleteProfile && a.name) Promise.resolve(hapi.deleteProfile(a.name)).catch(function () {}); } catch (e) {}
            load();
          })
          .catch(function (e2) { setCErr("Delete failed: " + String(e2.message || e2)); load(); });
      }
      function openEdit(a) {
        setDelId(null); setEErr(null); setEditId(a.id);
        setERole(a.role || "general"); setEInstr(""); setELoad(true); setEBase(null);
        // Pull the current instructions (role we already have from the roster).
        api("/orchestration/agents/" + a.id)
          .then(function (d) {
            setELoad(false);
            if (d) { var r = d.role || a.role || "general", t = d.instructions || ""; setERole(r); setEInstr(t); setEBase({ role: r, instructions: t }); }
          })
          // Not loaded: the box stays empty and Save stays off. Saving an empty box used to erase the agent's instructions.
          .catch(function (e2) { setELoad(false); setEErr("Couldn't load this agent's current settings, so it can't be edited right now: " + String(e2.message || e2)); });
      }
      function saveEdit(e, a) {
        if (e) e.preventDefault();
        if (!eBase) return;                       // nothing was loaded, so there is nothing safe to save
        var body = {};
        if (eRole !== eBase.role) body.role = eRole;
        if (eInstr !== eBase.instructions) body.instructions = eInstr;
        if (!Object.keys(body).length) { setEditId(null); return; }
        setEErr(null); setEBusy(true);
        api("/orchestration/agents/" + a.id, { method: "PUT", body: JSON.stringify(body) })
          .then(function () { setEBusy(false); setEditId(null); load(); })
          .catch(function (e2) { setEBusy(false); setEErr(String(e2.message || e2)); });
      }
      var ROLES = [["general", "General"], ["ceo", "CEO"], ["cto", "CTO"], ["cmo", "CMO"], ["cfo", "CFO"], ["security", "Security"], ["engineer", "Engineer"], ["designer", "Designer"], ["pm", "PM"], ["qa", "QA"], ["devops", "DevOps"], ["researcher", "Researcher"]];

      var up = status ? status.paperclip_up : null;
      var mode = status ? status.mode : null;
      var connected = status ? status.connected : false;
      var agents = ov && ov.agents ? ov.agents : [];
      var att = waitingCount(ov);

      function stat(label, val, accent) {
        return h("div", { className: "so-stat" },
          h("div", { className: "so-stat-val" + (accent ? " so-accent" : "") }, val),
          h("div", { className: "so-stat-label" }, label));
      }

      // ---- Team chart: who reports to whom, built from each agent's manager. ----
      var ST = { running: ["so-st-run", "Working"], active: ["so-st-ok", "Ready"], idle: ["so-st-ok", "Ready"],
                 paused: ["so-st-off", "Paused"], error: ["so-st-warn", "Needs attention"],
                 pending_approval: ["so-st-warn", "Awaiting approval"] };
      function roleLabel(a) {
        if (a.title) return a.title;
        for (var i = 0; i < ROLES.length; i++) if (ROLES[i][0] === a.role) return ROLES[i][1];
        return a.role || "Agent";
      }
      function orgNode(a) {
        var st = ST[String(a.status || "").toLowerCase()] || ["so-st-off", a.status || "Unknown"];
        return h("div", { className: "so-node " + st[0], title: a.name + " · " + roleLabel(a) + " · " + st[1] },
          h("div", { className: "so-node-name" }, a.name),
          h("div", { className: "so-node-role" }, roleLabel(a)),
          h("div", { className: "so-node-st" }, h("span", { className: "so-node-dot" }), st[1]));
      }
      function orgChart(list) {
        var live = list.filter(function (a) { return String(a.status || "").toLowerCase() !== "terminated"; });
        var by = {}, kids = {}, roots = [], seen = {};
        live.forEach(function (a) { by[a.id] = a; });
        live.forEach(function (a) {
          var p = a.reports_to;
          if (p && by[p] && p !== a.id) (kids[p] = kids[p] || []).push(a); else roots.push(a);
        });
        function byName(x, y) { return String(x.name).localeCompare(String(y.name)); }
        function branch(a) {
          if (seen[a.id]) return null;          // guard against a reporting loop
          seen[a.id] = 1;
          var ch = (kids[a.id] || []).slice().sort(byName).filter(function (c) { return !seen[c.id]; });
          var allLeaves = ch.every(function (c) { return !(kids[c.id] || []).length; });
          var sub = null;
          if (ch.length) {
            sub = (allLeaves && ch.length > 4)
              ? h("ul", { className: "so-leaves" }, ch.map(function (c) { seen[c.id] = 1; return h("li", { key: c.id }, orgNode(c)); }))
              : h("ul", null, ch.map(branch));
          }
          return h("li", { key: a.id }, orgNode(a), sub);
        }
        var top = roots.slice().sort(function (x, y) {
          var d = (kids[y.id] || []).length - (kids[x.id] || []).length; return d || byName(x, y); }).map(branch);
        // Anyone only reachable through a loop still gets shown, as their own top-level card.
        live.forEach(function (a) { if (!seen[a.id]) top.push(branch(a)); });
        return h("div", { className: "so-org-scroll" }, h("ul", { className: "so-org" }, top));
      }

      return h("div", { className: "so-wrap" },
        h("div", { className: "so-top" },
          h("div", null,
            h("div", { className: "so-h1" }, "Orchestration"),
            h("div", { className: "so-sub" }, "The management layer behind your agents — org chart, schedules, approvals, and audit trail. Agents run in Hermes; Paperclip drives them.")),
          h("div", { className: "so-top-right" },
            mode ? h("span", { className: "so-mode" }, mode === "external" ? "Connected · observe-only" : "Bundled") : null,
            h("span", { className: "so-status" },
              up == null ? h("span", null, h("span", { className: "so-dot so-mut" }), "checking…")
                : up ? h("span", null, h("span", { className: "so-dot so-ok" }), "Team management on")
                : h("span", null, h("span", { className: "so-dot so-bad" }), "Team management off")))),

        loadErr ? couldNot("the team's status", loadErr, load) : null,
        up === false ? h("div", { className: "so-note" },
          "Team management isn't running on this system yet. If it was just installed or restarted, give it a few minutes. If it stays like this, ask whoever installed it to check.") : null,

        // running but not linked yet -> one-time setup, no terminal needed
        up && !connected ? h("div", { className: "so-panel" },
          h("div", { className: "so-panel-h" }, "FINISH SETTING UP YOUR TEAM"),
          h("div", { className: "so-steps" },
            h("div", { className: "so-step" }, h("span", { className: "so-num" }, "1"),
              h("span", null, h("b", null, "Open Paperclip"), " and create your owner account. Paperclip is where your team of agents is kept; you only do this once.")),
            h("div", { className: "so-step" }, h("span", { className: "so-num" }, "2"),
              h("span", null, "Come back here and press ", h("b", null, "Link my team"), ". It takes up to a minute."))),
          h("div", { className: "so-connect" },
            h("button", { type: "button", className: "so-btn", onClick: openPc }, "Open Paperclip ↗"),
            h("button", { type: "button", className: "so-btn so-primary", disabled: !!(link && link.state === "waiting"), onClick: linkTeam },
              link && link.state === "waiting" ? "Linking… up to a minute" : "Link my team")),
          link && link.state === "failed" ? h("div", { className: "so-msg so-err" }, link.message) : null,
          link && link.state === "failed" && /email/i.test(link.message || "") ? h("div", { className: "so-connect" },
            h("input", { className: "so-input", type: "email", value: linkEmail, placeholder: "Owner's email address in Paperclip",
              onChange: function (e) { setLinkEmail(e.target.value); } })) : null,
          h("div", { className: "so-connect" },
            h("button", { type: "button", className: "so-linkbtn", onClick: function () { setShowKey(!showKey); } },
              showKey ? "Hide" : "Already have a connection key? Paste it instead")),
          showKey ? h("div", { className: "so-connect" },
            h("form", { className: "so-keyform", onSubmit: connect },
              h("input", { className: "so-input", type: "password", value: apiKey, placeholder: "Connection key from Paperclip",
                autoComplete: "new-password", onChange: function (e) { setApiKey(e.target.value); } }),
              h("button", { className: "so-btn so-primary", type: "submit", disabled: busy }, busy ? "Connecting…" : "Connect"))) : null,
          err ? h("div", { className: "so-msg so-err" }, err) : null) : null,

        up && connected ? h("div", { className: "so-stats" },
          stat("Managed agents", ov ? String(agents.length) : "—"),
          h("a", { href: "/tasks" + (location.search || ""), className: "so-stat-link", title: "Answer them on the Tasks page" },
            stat("Waiting on you", att == null ? "—" : att, true)),
          stat("Mode", mode === "external" ? "External" : "Bundled")) : null,

        up && connected && mode !== "external" && company && String(company.status).toLowerCase() === "paused"
          ? h("div", { className: "so-cobanner" },
              h("div", { className: "so-cobanner-txt" },
                h("b", null, "Your company is paused, so no agent can run. "),
                "Paperclip paused it because " + pauseWhy(company.pauseReason)),
              String(company.pauseReason || "").toLowerCase() === "budget"
                ? h("div", { className: "so-cobanner-acts" },
                    h("button", { className: "so-btn so-primary", disabled: coBusy, onClick: capOffAndResume }, coBusy ? "Working…" : "Turn off cap & resume"),
                    h("button", { className: "so-btn", disabled: coBusy, onClick: resumeCompany, title: "Resume but keep the cap (it may pause again)" }, "Resume only"))
                : h("button", { className: "so-btn so-primary", disabled: coBusy, onClick: resumeCompany }, coBusy ? "Resuming…" : "▶ Resume company"))
          : null,

        up && connected ? h("div", { className: "so-panel so-biz" },
          h("div", { className: "so-panel-h so-panel-h-row" },
            h("span", null, "ABOUT YOUR BUSINESS" + (bSet && bName ? " · " + bName : "")),
            h("button", { type: "button", className: "so-btn", onClick: function () { setBOpen(!bOpen); } }, bOpen ? "Close" : (bSet ? "Edit" : "Set up"))),
          bOpen ? h("form", { className: "so-createform", onSubmit: saveBusiness },
            h("div", { className: "so-createhint" }, "Every agent reads this so their work sounds like your business. Without it they write placeholders like [Company Name]."),
            h("input", { className: "so-input", value: bName, maxLength: 120, placeholder: "Business name",
              onChange: function (e) { setBName(e.target.value); } }),
            h("textarea", { className: "so-input so-ta so-biz-ta", value: bAbout, maxLength: 4000,
              placeholder: "What you do, who your customers are, services and prices, hours, service area, how you like to sound (friendly, formal…), and a contact phone or email for customers.",
              onChange: function (e) { setBAbout(e.target.value); } }),
            h("div", { className: "so-createhint" }, "Don't put passwords or anything private here. Agents may quote it to customers."),
            bMsg ? h("div", { className: "so-msg" }, bMsg) : null,
            h("div", { className: "so-createactions" },
              h("button", { type: "submit", className: "so-btn so-primary", disabled: bBusy }, bBusy ? "Saving…" : "Save"))) : null) : null,

        up && connected && agents.length ? h("div", { className: "so-panel" },
          h("div", { className: "so-panel-h so-panel-h-row" },
            h("span", null, "TEAM CHART"),
            h("span", { className: "so-org-legend" },
              h("span", { className: "so-st-run" }, h("span", { className: "so-node-dot" }), "Working"),
              h("span", { className: "so-st-ok" }, h("span", { className: "so-node-dot" }), "Ready"),
              h("span", { className: "so-st-warn" }, h("span", { className: "so-node-dot" }), "Needs attention"),
              h("span", { className: "so-st-off" }, h("span", { className: "so-node-dot" }), "Paused"))),
          orgChart(agents)) : null,

        up && connected ? h("div", { className: "so-panel" },
          h("div", { className: "so-panel-h so-panel-h-row" },
            h("span", null, "MANAGED AGENTS"),
            mode !== "external" ? h("button", { className: "so-btn so-primary so-sm", onClick: function () { setShowCreate(!showCreate); setCErr(null); } }, showCreate ? "Close" : "+ Create agent") : null),
          showCreate && mode !== "external" ? h("div", { className: "so-ctabs" },
            h("button", { type: "button", className: "so-ctab" + (cTab === "create" ? " on" : ""), onClick: function () { setCTab("create"); } }, "Create here"),
            h("button", { type: "button", className: "so-ctab" + (cTab === "invite" ? " on" : ""), onClick: function () { setCTab("invite"); } }, "Invite an agent")) : null,
          showCreate && mode !== "external" && cTab === "invite" ? h("form", { className: "so-createform", onSubmit: genInvite },
            h("div", { className: "so-createhint" },
              "Bring in an agent that already runs somewhere else — another Hermes, OpenClaw, Claude, or any agent that can read a URL. Generate a prompt, paste it into that agent, and it sends a join request. Approve it under Waiting on you and it joins your org."),
            h("textarea", { className: "so-input so-ta", value: iMsg, maxLength: 4000,
              placeholder: "Optional note for the agent — e.g. \"Join as our Front Desk agent and handle inbound bookings.\"",
              onChange: function (e) { setIMsg(e.target.value); } }),
            iErr ? h("div", { className: "so-msg so-err" }, iErr) : null,
            h("div", { className: "so-createactions" },
              h("button", { type: "submit", className: "so-btn so-primary", disabled: iBusy }, iBusy ? "Generating…" : (iRes ? "Generate a new prompt" : "Generate invite prompt"))),
            iRes ? h("div", { className: "so-invite" },
              h("div", { className: "so-flabel" }, "Paste this into the agent"),
              h("textarea", { className: "so-input so-ta so-invite-text", readOnly: true, value: iRes.inviteMessage || "",
                onFocus: function (e) { try { e.target.select(); } catch (x) {} } }),
              h("div", { className: "so-createactions" },
                h("button", { type: "button", className: "so-btn so-primary", onClick: copyInvite }, iCopied ? "Copied ✓" : "Copy prompt")),
              h("div", { className: "so-createhint" },
                (iRes.expiresAt ? "Single-use invite, expires " + new Date(iRes.expiresAt).toLocaleString() + ". " : "") +
                "Treat it like a password — anyone with it can request to join. The join request lands in Waiting on you for approval.")) : null) : null,
          showCreate && mode !== "external" && cTab === "create" ? h("form", { className: "so-createform", onSubmit: createAgent },
            tpls.length ? h("div", { className: "so-tpls" },
              h("div", { className: "so-flabel" }, "Start from a template"),
              h("div", { className: "so-tplrow" },
                tpls.map(function (t) {
                  return h("button", { key: t.id, type: "button", title: t.summary,
                    className: "so-tpl" + (tplId === t.id ? " on" : ""),
                    onClick: function () { setTplId(t.id); setCName(t.name); setCRole(t.role || "general"); setCInstr(t.instructions || ""); } },
                    h("span", { className: "so-tplname" }, t.name),
                    h("span", { className: "so-tplsum" }, t.summary));
                })),
              h("div", { className: "so-createhint" }, "Fills in the name, role and instructions below. Edit anything before you create.")) : null,
            h("div", { className: "so-createrow" },
              h("input", { className: "so-input", value: cName, placeholder: "Agent name (e.g. Front Desk)",
                onChange: function (e) { setCName(e.target.value); } }),
              h("select", { className: "so-input so-rolesel", value: cRole, onChange: function (e) { setCRole(e.target.value); } },
                ROLES.map(function (r) { return h("option", { key: r[0], value: r[0] }, r[1]); }))),
            modelOpts.length
              ? h("label", { className: "so-field" }, h("span", { className: "so-flabel" }, "Model"),
                  h("select", { className: "so-input", value: cModel, onChange: function (e) { setCModel(e.target.value); } },
                    modelOpts.map(function (o) { return h("option", { key: o.v, value: o.v }, o.label); })))
              : h("div", { className: "so-createhint" }, "No connected models found — add a provider key in the Keys tab, then the agent will use the default model."),
            h("textarea", { className: "so-input so-ta", value: cInstr, placeholder: "Instructions (optional) — what should this agent do?",
              onChange: function (e) { setCInstr(e.target.value); } }),
            h("div", { className: "so-createhint" }, "Creates the agent in your Agents tab (Hermes, with this model) and registers it in Paperclip with the role. Pick CEO to make it your lead."),
            cErr ? h("div", { className: "so-msg so-err" }, cErr) : null,
            h("div", { className: "so-createactions" },
              h("button", { type: "submit", className: "so-btn so-primary", disabled: cBusy }, cBusy ? "Creating…" : "Create agent"))) : null,
          runErr ? h("div", { className: "so-msg so-err" }, runErr) : null,
          // Shown only while that agent is still paused: once it runs, the note is no longer true.
          runNote && (agents || []).some(function (x) { return x.id === runNote.id && isPaused(x); })
            ? h("div", { className: "so-msg so-note" }, runNote.text) : null,
          ovErr ? couldNot(ov ? "the latest team list (showing the last one read)" : "your team", ovErr, load) : null,
          ov && ov.errors && ov.errors.length ? h("div", { className: "so-msg so-note" }, "Part of this could not be read from the team board: " + ov.errors.join("; ")) : null,
          ov == null ? (ovErr ? null : h("div", { className: "so-empty" }, "Loading…"))
            : agents.length === 0 && ov.errors && ov.errors.length ? null
            : agents.length === 0 ? h("div", { className: "so-empty" }, "No managed agents yet. Use + Create agent to make one.")
            : h("div", { className: "so-list" }, agents.map(function (a, i) {
                var isEditing = editId === a.id;
                return h("div", { className: "so-agentwrap", key: a.id || i },
                  h("div", { className: "so-agent" },
                    h("span", { className: "so-agent-name" }, a.name),
                    h("span", { className: "so-agent-right" },
                      a.role ? h("span", { className: "so-agent-role" + (a.role === "ceo" ? " ceo" : "") }, String(a.role).toUpperCase()) : null,
                      a.status ? h("span", { className: "so-agent-state" + (isPaused(a) ? " paused" : "") + (a.down ? " down" : ""),
                        title: a.down ? "Not working: " + (a.down_why || "") + ". See the card on the Tasks page." : null },
                        a.down ? "Not working" : (ST[String(a.status).toLowerCase()] || [0, String(a.status)])[1]) : null,
                      mode !== "external" && a.status
                        ? h("button", { className: "so-runbtn" + (isPaused(a) ? " resume" : ""), disabled: runBusy === a.id,
                            title: isPaused(a) ? "Let Paperclip assign and run work for this agent" : "Stop this agent from picking up new work",
                            onClick: function () { toggleRun(a); } },
                            runBusy === a.id ? "…" : (isPaused(a) ? "▶ Resume" : "❚❚ Pause"))
                        : null,
                      delId === a.id
                        ? h("span", { className: "so-confirm" },
                            h("button", { className: "so-x", onClick: function () { delAgent(a); } }, "Delete"),
                            h("button", { className: "so-x so-x-mut", onClick: function () { setDelId(null); } }, "Cancel"))
                        : mode === "external" ? null : h("span", { className: "so-agent-btns" },
                            h("button", { className: "so-iconbtn", title: "Edit agent", onClick: function () { if (isEditing) { setEditId(null); } else { openEdit(a); } } }, isEditing ? "Close" : "✎"),
                            h("button", { className: "so-iconbtn", title: "Delete agent", onClick: function () { setEditId(null); setDelId(a.id); } }, "✕")))),
                  isEditing ? h("form", { className: "so-editform", onSubmit: function (e) { saveEdit(e, a); } },
                    eLoad ? h("div", { className: "so-createhint" }, "Loading current settings…") : null,
                    h("label", { className: "so-field" }, h("span", { className: "so-flabel" }, "Role"),
                      h("select", { className: "so-input", value: eRole, onChange: function (e) { setERole(e.target.value); } },
                        ROLES.map(function (r) { return h("option", { key: r[0], value: r[0] }, r[1]); }))),
                    h("label", { className: "so-field" }, h("span", { className: "so-flabel" }, "Instructions"),
                      h("textarea", { className: "so-input so-ta", value: eInstr, placeholder: eBase ? "What should this agent do?" : "", disabled: !eBase,
                        onChange: function (e) { setEInstr(e.target.value); } })),
                    h("div", { className: "so-createhint" }, "Name and model aren't changed here. Change the model on the Team page; renaming means recreating the agent."),
                    eErr ? h("div", { className: "so-msg so-err" }, eErr) : null,
                    h("div", { className: "so-createactions" },
                      h("button", { type: "submit", className: "so-btn so-primary", disabled: eBusy || eLoad || !eBase }, eBusy ? "Saving…" : "Save changes"),
                      h("button", { type: "button", className: "so-btn so-ghost", onClick: function () { setEditId(null); } }, "Cancel"))) : null);
              }))) : null,

        up && connected && mode === "external" ? h("div", { className: "so-note so-obs" },
          "Observe-only: this install watches an existing team board. It reads status here and changes nothing there, so creating, editing, pausing and deleting agents are done on that board itself.") : null,

        up && connected ? h("div", { className: "so-managed-foot" },
          h("button", { className: "so-btn so-ghost", onClick: openPc }, "Open Paperclip ↗"),
          h("button", { className: "so-btn so-ghost", onClick: disconnect }, "Disconnect key")) : null,

        h("div", { className: "so-explain" },
          h("div", { className: "so-explain-h" }, "HOW IT FITS"),
          h("div", { className: "so-explain-row" }, h("b", null, "Hermes"), " — the engine room. Where each agent actually runs: model, tools, chat, sessions."),
          h("div", { className: "so-explain-row" }, h("b", null, "Paperclip"), " — the management office. The org chart, task assignment, schedules, budgets, approvals and audit ledger. It drives agents; it doesn't run them."),
          h("div", { className: "so-explain-row" }, h("b", null, "This dashboard"), " — the only cockpit. Paperclip runs headless; you manage everything from here.")),

        h("div", { className: "so-foot" }, "Create, invite, edit, pause/resume and remove agents from here. Model lives on the Hermes profile (Agents tab). A paused agent won't pick up work until you resume it.")
      );
    }

    try { PLUGINS.register("suburban-orchestration", Orchestration); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, "register failed", e); } catch (e2) {} }

    // ---- Inject an "Orchestration" nav item ----
    function norm(x) { return (x || "").replace(/\s+/g, " ").trim().toLowerCase(); }
    var NAV_LABELS = { chat: 1, sessions: 1, files: 1, models: 1, logs: 1, cron: 1, skills: 1, plugins: 1, config: 1, overview: 1, mailboxes: 1, bookings: 1, automations: 1 };
    function navTemplate() {
      var links = document.querySelectorAll("a[href]");
      for (var i = 0; i < links.length; i++) {
        var t = norm(links[i].textContent);
        if (NAV_LABELS[t]) { var r = links[i].getBoundingClientRect(); if (r.left < 360) return links[i]; }
      }
      return null;
    }
    function href() { return "/orchestration" + (location.search || ""); }
    function markActive() {
      try {
        var el = document.getElementById("so-nav"); if (!el) return;
        el.setAttribute("href", href());
        var on = location.pathname === "/orchestration";
        el.style.borderLeft = on ? "2px solid var(--color-primary,#25c9ee)" : "2px solid transparent";
        el.style.background = on ? "var(--color-accent,rgba(37,201,238,.08))" : "";
      } catch (e) {}
    }
    function injectNav() {
      try {
        if (window.__SCT_NAV__) return;  // brand/nav.js arranges the sidebar with Hermes' own links
        if (document.getElementById("so-nav")) { markActive(); return; }
        var tmpl = navTemplate(); if (!tmpl || !tmpl.parentElement) return;
        var tmplLabel = norm(tmpl.textContent);
        var clone = tmpl.cloneNode(true);
        clone.id = "so-nav";
        clone.setAttribute("href", href()); try { clone.href = href(); } catch (e) {}
        var w = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT, null), n;
        while ((n = w.nextNode())) { if (norm(n.nodeValue) === tmplLabel) { n.nodeValue = "Orchestration"; break; } }
        if (tmpl.nextSibling) tmpl.parentElement.insertBefore(clone, tmpl.nextSibling);
        else tmpl.parentElement.appendChild(clone);
        markActive();
      } catch (e) {}
    }
    function tick() { injectNav(); }
    try {
      var mo = new MutationObserver(function () { if (tick._p) return; tick._p = setTimeout(function () { tick._p = null; tick(); }, 150); });
      if (document.body) {
        mo.observe(document.body, { childList: true, subtree: true });
        window.addEventListener("popstate", markActive);
        tick(); setTimeout(tick, 500); setTimeout(tick, 1500);
      }
    } catch (e) {}
  });
})();
