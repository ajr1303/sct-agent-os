(function () {
  "use strict";
  var TAG = "[suburban-agents]";

  function whenReady(cb, tries) {
    tries = tries || 0;
    var P = window.__HERMES_PLUGINS__, S = window.__HERMES_PLUGIN_SDK__;
    if (P && S && S.React) { cb(P, S); return; }
    if (tries > 200) { try { console.warn(TAG, "SDK not ready"); } catch (e) {} return; }
    setTimeout(function () { whenReady(cb, tries + 1); }, 50);
  }

  whenReady(function (PLUGINS, SDK) {
    var h = SDK.React.createElement;
    var hooks = SDK.hooks || {};
    var useState = hooks.useState, useEffect = hooks.useEffect;
    var rfFor = null;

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
    function whenStr(iso) {
      try {
        var d = new Date(iso); if (!iso || isNaN(d.getTime())) return "never";
        var secs = Math.floor((Date.now() - d.getTime()) / 1000);
        if (secs < 60) return "just now";
        if (secs < 3600) return Math.floor(secs / 60) + " min ago";
        if (secs < 86400) return Math.floor(secs / 3600) + " h ago";
        return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      } catch (e) { return ""; }
    }
    var ROLES = [["general", "General"], ["ceo", "CEO"], ["cto", "CTO"], ["cmo", "CMO"], ["cfo", "CFO"], ["security", "Security"], ["engineer", "Engineer"], ["designer", "Designer"], ["pm", "PM"], ["qa", "QA"], ["devops", "DevOps"], ["researcher", "Researcher"]];
    var ST = { running: ["sg-run", "Working"], active: ["sg-ok", "Ready"], idle: ["sg-ok", "Ready"], paused: ["sg-off", "Paused"],
               error: ["sg-warn", "Needs attention"], pending_approval: ["sg-warn", "Awaiting approval"] };
    // An agent the watch found not working stays "idle" on the board. Tasks shows a card for it,
    // so this page must not call it Ready.
    function st(a) { return a.down ? ["sg-warn", "Not working"] : (ST[String(a.status || "").toLowerCase()] || ["sg-off", a.status || "Unknown"]); }
    function roleLabel(r) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i][0] === r) return ROLES[i][1]; return r || "General"; }
    // --- Droid avatars ---------------------------------------------------------------
    // Every agent gets a small droid: its body comes from the job it does and its
    // colour from its name, so the same agent always looks the same. Drawn here as
    // plain shapes, so there are no image files to ship or load.
    var DROIDS = {
      commander: "<ellipse cx=\"32\" cy=\"61\" rx=\"13\" ry=\"2\" fill=\"@C@\" opacity=\".25\"/><rect x=\"30\" y=\"2\" width=\"4\" height=\"10\" rx=\"2\" fill=\"@C@\"/><rect x=\"23.5\" y=\"5\" width=\"3\" height=\"7\" rx=\"1.5\" fill=\"@C@\" opacity=\".7\"/><rect x=\"37.5\" y=\"5\" width=\"3\" height=\"7\" rx=\"1.5\" fill=\"@C@\" opacity=\".7\"/><rect x=\"6\" y=\"32\" width=\"8\" height=\"15\" rx=\"4\" fill=\"@C@\" opacity=\".55\"/><rect x=\"50\" y=\"32\" width=\"8\" height=\"15\" rx=\"4\" fill=\"@C@\" opacity=\".55\"/><rect x=\"13\" y=\"10\" width=\"38\" height=\"46\" rx=\"19\" fill=\"@C@\"/><path d=\"M13 29a19 19 0 0 1 38 0v1H13z\" fill=\"#FFFFFF\" opacity=\".26\"/><rect x=\"16\" y=\"23\" width=\"32\" height=\"13\" rx=\"6.5\" fill=\"@K@\"/><circle cx=\"25\" cy=\"29.5\" r=\"2.8\" fill=\"@C@\"/><circle cx=\"39\" cy=\"29.5\" r=\"2.8\" fill=\"@C@\"/><path d=\"M25 43l7 3 7-3\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M25 48l7 3 7-3\" fill=\"none\" stroke=\"@K@\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".55\"/>",
      vault: "<rect x=\"18\" y=\"56\" width=\"28\" height=\"4\" rx=\"2\" fill=\"@C@\" opacity=\".4\"/><rect x=\"22\" y=\"5\" width=\"20\" height=\"11\" rx=\"5\" fill=\"@C@\" opacity=\".75\"/><circle cx=\"28\" cy=\"10.5\" r=\"1.9\" fill=\"@K@\"/><circle cx=\"36\" cy=\"10.5\" r=\"1.9\" fill=\"@K@\"/><rect x=\"6\" y=\"28\" width=\"6\" height=\"12\" rx=\"3\" fill=\"@C@\" opacity=\".55\"/><rect x=\"52\" y=\"28\" width=\"6\" height=\"12\" rx=\"3\" fill=\"@C@\" opacity=\".55\"/><rect x=\"11\" y=\"15\" width=\"42\" height=\"38\" rx=\"10\" fill=\"@C@\"/><rect x=\"11\" y=\"15\" width=\"42\" height=\"12\" rx=\"10\" fill=\"#FFFFFF\" opacity=\".2\"/><circle cx=\"32\" cy=\"35\" r=\"11\" fill=\"@K@\"/><circle cx=\"32\" cy=\"35\" r=\"7\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"1.8\"/><line x1=\"32\" y1=\"35\" x2=\"36.5\" y2=\"30.5\" stroke=\"@C@\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><circle cx=\"32\" cy=\"35\" r=\"1.8\" fill=\"#FFFFFF\"/><circle cx=\"17\" cy=\"21\" r=\"1.5\" fill=\"@K@\" opacity=\".5\"/><circle cx=\"47\" cy=\"21\" r=\"1.5\" fill=\"@K@\" opacity=\".5\"/><circle cx=\"17\" cy=\"47\" r=\"1.5\" fill=\"@K@\" opacity=\".5\"/><circle cx=\"47\" cy=\"47\" r=\"1.5\" fill=\"@K@\" opacity=\".5\"/>",
      sentinel: "<line x1=\"46\" y1=\"13\" x2=\"51\" y2=\"5\" stroke=\"@C@\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><path d=\"M46 3.5a6 6 0 0 1 9 5z\" fill=\"#FFFFFF\"/><rect x=\"7\" y=\"11\" width=\"50\" height=\"23\" rx=\"11.5\" fill=\"@C@\"/><rect x=\"7\" y=\"11\" width=\"50\" height=\"10\" rx=\"10\" fill=\"#FFFFFF\" opacity=\".2\"/><rect x=\"12\" y=\"18\" width=\"40\" height=\"9\" rx=\"4.5\" fill=\"@K@\"/><rect x=\"30\" y=\"20.5\" width=\"12\" height=\"4\" rx=\"2\" fill=\"#FFFFFF\"/><circle cx=\"18\" cy=\"22.5\" r=\"1.6\" fill=\"@C@\"/><circle cx=\"23\" cy=\"22.5\" r=\"1.6\" fill=\"@C@\" opacity=\".5\"/><rect x=\"28\" y=\"34\" width=\"8\" height=\"5\" fill=\"@K@\" opacity=\".6\"/><path d=\"M19 39h26l5 14H14z\" fill=\"@C@\"/><path d=\"M27 43h10v6H27z\" fill=\"@K@\" opacity=\".55\"/><circle cx=\"32\" cy=\"46\" r=\"1.7\" fill=\"#FFFFFF\"/><rect x=\"10\" y=\"53\" width=\"44\" height=\"8\" rx=\"4\" fill=\"@K@\" stroke=\"@C@\" stroke-width=\"1.8\"/><circle cx=\"17\" cy=\"57\" r=\"1.7\" fill=\"@C@\"/><circle cx=\"27\" cy=\"57\" r=\"1.7\" fill=\"@C@\"/><circle cx=\"37\" cy=\"57\" r=\"1.7\" fill=\"@C@\"/><circle cx=\"47\" cy=\"57\" r=\"1.7\" fill=\"@C@\"/>",
      tinker: "<rect x=\"29\" y=\"2\" width=\"6\" height=\"6\" rx=\"1.5\" fill=\"@C@\" opacity=\".7\"/><rect x=\"15\" y=\"7\" width=\"34\" height=\"25\" rx=\"8\" fill=\"@C@\"/><rect x=\"15\" y=\"7\" width=\"34\" height=\"10\" rx=\"8\" fill=\"#FFFFFF\" opacity=\".2\"/><circle cx=\"25\" cy=\"20\" r=\"6.5\" fill=\"@K@\" stroke=\"#FFFFFF\" stroke-width=\"1.8\"/><circle cx=\"39\" cy=\"20\" r=\"6.5\" fill=\"@K@\" stroke=\"#FFFFFF\" stroke-width=\"1.8\"/><circle cx=\"25\" cy=\"20\" r=\"2.4\" fill=\"@C@\"/><circle cx=\"39\" cy=\"20\" r=\"2.4\" fill=\"@C@\"/><rect x=\"29\" y=\"32\" width=\"6\" height=\"4\" fill=\"@K@\" opacity=\".6\"/><path d=\"M45 42l9-7\" fill=\"none\" stroke=\"@C@\" stroke-width=\"3.2\" stroke-linecap=\"round\"/><path d=\"M52 29.5a5 5 0 1 0 6 6\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><path d=\"M19 42l-7 5\" fill=\"none\" stroke=\"@C@\" stroke-width=\"3.2\" stroke-linecap=\"round\"/><rect x=\"17\" y=\"36\" width=\"30\" height=\"18\" rx=\"6\" fill=\"@C@\"/><rect x=\"23\" y=\"41\" width=\"18\" height=\"3\" rx=\"1.5\" fill=\"@K@\" opacity=\".55\"/><rect x=\"23\" y=\"46.5\" width=\"11\" height=\"3\" rx=\"1.5\" fill=\"@K@\" opacity=\".55\"/><circle cx=\"23\" cy=\"57\" r=\"4.5\" fill=\"@K@\" stroke=\"@C@\" stroke-width=\"1.8\"/><circle cx=\"41\" cy=\"57\" r=\"4.5\" fill=\"@K@\" stroke=\"@C@\" stroke-width=\"1.8\"/>",
      courier: "<ellipse cx=\"32\" cy=\"58.5\" rx=\"15\" ry=\"3.2\" fill=\"none\" stroke=\"@C@\" stroke-width=\"1.8\" opacity=\".7\"/><line x1=\"17.5\" y1=\"21\" x2=\"17.5\" y2=\"8\" stroke=\"@C@\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><circle cx=\"17.5\" cy=\"7\" r=\"2.4\" fill=\"#FFFFFF\"/><rect x=\"14\" y=\"18\" width=\"7\" height=\"11\" rx=\"3.5\" fill=\"@C@\" opacity=\".7\"/><rect x=\"43\" y=\"18\" width=\"7\" height=\"11\" rx=\"3.5\" fill=\"@C@\" opacity=\".7\"/><rect x=\"19\" y=\"8\" width=\"26\" height=\"46\" rx=\"13\" fill=\"@C@\"/><rect x=\"19\" y=\"8\" width=\"26\" height=\"14\" rx=\"13\" fill=\"#FFFFFF\" opacity=\".2\"/><rect x=\"22.5\" y=\"15\" width=\"19\" height=\"15\" rx=\"7.5\" fill=\"@K@\"/><circle cx=\"28\" cy=\"22.5\" r=\"2.3\" fill=\"#FFFFFF\"/><circle cx=\"36\" cy=\"22.5\" r=\"2.3\" fill=\"#FFFFFF\"/><rect x=\"25\" y=\"36\" width=\"14\" height=\"10\" rx=\"2\" fill=\"#FFFFFF\"/><path d=\"M26 37.5l6 4.5 6-4.5\" fill=\"none\" stroke=\"@K@\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>",
      oracle: "<path d=\"M12 44l-6 7 9-2z\" fill=\"@C@\" opacity=\".6\"/><path d=\"M52 44l6 7-9-2z\" fill=\"@C@\" opacity=\".6\"/><path d=\"M32 5l20 11.5v23L32 51 12 39.5v-23z\" fill=\"@C@\"/><path d=\"M32 5l20 11.5v6H12v-6z\" fill=\"#FFFFFF\" opacity=\".2\"/><circle cx=\"32\" cy=\"28\" r=\"12.5\" fill=\"@K@\"/><circle cx=\"32\" cy=\"28\" r=\"8.5\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"1.8\"/><circle cx=\"32\" cy=\"28\" r=\"4.2\" fill=\"@C@\"/><circle cx=\"35.5\" cy=\"24.5\" r=\"1.7\" fill=\"#FFFFFF\"/><path d=\"M17 60l8-4 6 2.5 8-6 8 2.5\" fill=\"none\" stroke=\"@C@\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"47\" cy=\"55\" r=\"2\" fill=\"#FFFFFF\"/>",
      warden: "<ellipse cx=\"32\" cy=\"61\" rx=\"12\" ry=\"2\" fill=\"@C@\" opacity=\".25\"/><path d=\"M32 5l21 7v17c0 13-9 22-21 28C20 51 11 42 11 29V12z\" fill=\"@C@\"/><path d=\"M32 5l21 7v6H11v-6z\" fill=\"#FFFFFF\" opacity=\".2\"/><rect x=\"18\" y=\"19\" width=\"28\" height=\"11\" rx=\"5.5\" fill=\"@K@\"/><circle cx=\"26\" cy=\"24.5\" r=\"2.4\" fill=\"@C@\"/><circle cx=\"38\" cy=\"24.5\" r=\"2.4\" fill=\"@C@\"/><path d=\"M24 39l6 6 11-12\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
      herald: "<rect x=\"19\" y=\"48\" width=\"22\" height=\"11\" rx=\"5.5\" fill=\"@C@\" opacity=\".7\"/><line x1=\"30\" y1=\"9\" x2=\"30\" y2=\"3.5\" stroke=\"@C@\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><circle cx=\"30\" cy=\"3.5\" r=\"2.3\" fill=\"#FFFFFF\"/><circle cx=\"30\" cy=\"28\" r=\"20\" fill=\"@C@\"/><path d=\"M10 28a20 20 0 0 1 40 0z\" fill=\"#FFFFFF\" opacity=\".2\"/><rect x=\"15\" y=\"22\" width=\"30\" height=\"12\" rx=\"6\" fill=\"@K@\"/><circle cx=\"24\" cy=\"28\" r=\"2.4\" fill=\"#FFFFFF\"/><circle cx=\"36\" cy=\"28\" r=\"2.4\" fill=\"#FFFFFF\"/><path d=\"M53 19a13 13 0 0 1 0 18\" fill=\"none\" stroke=\"@C@\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><path d=\"M58 14a20 20 0 0 1 0 28\" fill=\"none\" stroke=\"@C@\" stroke-width=\"2.4\" stroke-linecap=\"round\" opacity=\".55\"/><rect x=\"25\" y=\"52\" width=\"10\" height=\"3\" rx=\"1.5\" fill=\"@K@\" opacity=\".55\"/>"
    };
    var DROID_INK = "#06101B";
    var DROID_COLORS = ["#29C5F6", "#4ADE9B", "#FF9F5A", "#B9A6FF", "#FF7A8A", "#5EEAD4", "#F9A8D4", "#A3E635", "#93C5FD"];
    // Job first (the role, then words in the title), so a team reads at a glance.
    var DROID_BY_ROLE = { ceo: "commander", cfo: "vault", cto: "tinker", engineer: "tinker", devops: "sentinel", security: "sentinel",
                          cmo: "herald", designer: "herald", researcher: "oracle", qa: "warden", pm: "courier" };
    var DROID_BY_WORD = [
      [/financ|account|bookkeep|treasur|billing|payroll/, "vault"],
      [/complian|regulat|legal|audit|quality|review/, "warden"],
      [/network|secur|infrastructure|storage|backup|monitor/, "sentinel"],
      [/analy|research|trading|data|insight|forecast/, "oracle"],
      [/social|market|brand|content|design|sales/, "herald"],
      [/help ?desk|support|intake|triage|lead|customer|success|reception/, "courier"],
      [/automat|engineer|tool|develop|build|deploy/, "tinker"]
    ];
    var DROID_KINDS = ["tinker", "courier", "oracle", "sentinel", "herald", "warden", "vault"];
    function droidHash(t) { var n = 0, x = String(t || ""); for (var i = 0; i < x.length; i++) n = (n * 31 + x.charCodeAt(i)) >>> 0; return n; }
    function droidFor(a) {
      var role = String(a.role || "").toLowerCase(), words = (String(a.title || "") + " " + String(a.name || "")).toLowerCase();
      var seed = droidHash(a.name || a.id), kind = null;
      if (role === "ceo") return { kind: "commander", color: "#F2C14E" };
      for (var i = 0; i < DROID_BY_WORD.length && !kind; i++) if (DROID_BY_WORD[i][0].test(words)) kind = DROID_BY_WORD[i][1];
      if (!kind) kind = DROID_BY_ROLE[role] || DROID_KINDS[seed % DROID_KINDS.length];
      return { kind: kind, color: DROID_COLORS[seed % DROID_COLORS.length] };
    }
    function Droid(props) {
      var a = props.agent || {}, d = droidFor(a), state = String(a.status || "").toLowerCase();
      var art = (DROIDS[d.kind] || DROIDS.tinker).replace(/@C@/g, d.color).replace(/@K@/g, DROID_INK);
      return h("span", { className: "sg-bot sg-bot-" + (props.size || "sm") + (state === "running" ? " sg-bot-run" : "") + (state === "paused" ? " sg-bot-off" : ""), "aria-hidden": "true",
        dangerouslySetInnerHTML: { __html: '<svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">' + art + "</svg>" } });
    }

    function pcBase() { var L = window.__SCT_LINKS__; if (L && L.paperclip) return L.paperclip.replace(/\/+$/, ""); return location.protocol + "//" + location.hostname + ":3100"; }

    // Team templates: save this team's shape to a file, or install one made on another server.
    function Templates(props) {
      var a = useState(null), plan = a[0], setPlan = a[1];      // { doc, check }
      var b = useState(null), msg = b[0], setMsg = b[1];
      var c = useState(false), busy = c[0], setBusy = c[1];
      var d = useState(null), done = d[0], setDone = d[1];
      function save() {
        setBusy(true); setMsg(null);
        fetch("/api/connectors/orchestration/team-template", { credentials: "same-origin" }).then(function (r) {
          return r.text().then(function (t) {
            if (!r.ok) { var j = {}; try { j = JSON.parse(t); } catch (e) {} throw new Error(j.error || j.detail || "Could not save the template."); }
            var name = (/filename="([^"]+)"/.exec(r.headers.get("content-disposition") || "") || [])[1] || "team-template.json";
            var url = URL.createObjectURL(new Blob([t], { type: "application/json" })), link = document.createElement("a");
            link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
            var n = r.headers.get("x-agents"), hid = Number(r.headers.get("x-hidden-secrets") || 0);
            setMsg({ t: "Saved " + n + " agents to " + name + "." + (hid ? " Something that looked like a key or password was removed from " + hid + (hid === 1 ? " agent's" : " agents'") + " instructions." : "") });
          });
        }).catch(function (e) { setMsg({ t: e.message, err: true }); }).then(function () { setBusy(false); });
      }
      function pick(ev) {
        var f = ev.target.files && ev.target.files[0]; ev.target.value = ""; setDone(null); setMsg(null); setPlan(null);
        if (!f) return;
        if (f.size > 2 * 1024 * 1024) { setMsg({ t: "That file is too big to be a team template.", err: true }); return; }
        var rd = new FileReader();
        rd.onload = function () {
          var doc; try { doc = JSON.parse(String(rd.result)); } catch (e) { setMsg({ t: "That file is not an Agent OS team template.", err: true }); return; }
          api("/orchestration/team-template/check", { method: "POST", body: JSON.stringify({ template: doc }) })
            .then(function (chk) { setPlan({ doc: doc, check: chk }); }).catch(function (e) { setMsg({ t: e.message, err: true }); });
        };
        rd.readAsText(f);
      }
      function install() {
        setBusy(true); setMsg(null);
        api("/orchestration/team-template/install", { method: "POST", body: JSON.stringify({ template: plan.doc }) })
          .then(function (r) { setDone(r); setPlan(null); if (props.onChange) props.onChange(); })
          .catch(function (e) { setMsg({ t: e.message, err: true }); }).then(function () { setBusy(false); });
      }
      var chk = plan && plan.check;
      return h("div", { className: "sg-tpl" },
        h("div", { className: "sg-tpl-h" },
          h("div", null,
            h("div", { className: "sg-tpl-t" }, "Team templates"),
            h("div", { className: "sg-tpl-s" }, "Save this team's shape (who the agents are, their instructions, who reports to whom) to a file, or install one on this server. A template never contains keys, tasks, files or memory.")),
          h("div", { className: "sg-tpl-b" },
            h("button", { type: "button", className: "sg-btn", disabled: busy, onClick: save }, "Save this team as a template"),
            h("label", { className: "sg-btn sg-tpl-up" }, "Install a template…", h("input", { type: "file", accept: ".json,application/json", onChange: pick })))),
        msg ? h("div", { className: "sg-msg" + (msg.err ? " sg-msg-err" : "") }, msg.t) : null,
        chk ? h("div", { className: "sg-tpl-plan" },
          h("div", { className: "sg-tpl-pt" }, "“" + chk.name + "” will add " + chk.create + (chk.create === 1 ? " agent" : " agents") + " to this server"),
          chk.agents.map(function (x) {
            return h("div", { className: "sg-tpl-row", key: x.name },
              h("span", { className: "sg-tpl-act" + (x.action === "skip" ? " skip" : "") }, x.action === "skip" ? "Skip" : "Add"),
              h("span", { className: "sg-tpl-n" }, x.name, x.title ? h("span", { className: "sg-tpl-ti" }, x.title) : null),
              h("span", { className: "sg-tpl-note" }, x.note || (x.reports_to ? "Reports to " + x.reports_to : "") ));
          }),
          h("div", { className: "sg-tpl-foot" }, "New agents run on this server and use its main AI model. Check their instructions afterwards: they were written for another business."),
          h("div", { className: "sg-tpl-b" },
            h("button", { type: "button", className: "sg-btn sg-btn-go", disabled: busy || !chk.create, onClick: install }, busy ? "Adding…" : "Add " + chk.create + (chk.create === 1 ? " agent" : " agents")),
            h("button", { type: "button", className: "sg-btn", disabled: busy, onClick: function () { setPlan(null); } }, "Cancel"))) : null,
        done ? h("div", { className: "sg-msg" + (done.failed && done.failed.length ? " sg-msg-err" : "") },
          (done.created.length ? "Added " + done.created.join(", ") + ". " : "No agents were added. ")
          + (done.skipped.length ? "Already here, left alone: " + done.skipped.join(", ") + ". " : "")
          + (done.failed.length ? "Could not add: " + done.failed.map(function (f) { return f.name + " (" + f.why + ")"; }).join("; ") + "." : "")) : null);
    }

    function Agents() {
      var s;
      s = useState(null);  var data = s[0], setData = s[1];        // {agents, can_edit, paperclip_up}
      s = useState(null);  var sel = s[0], setSel = s[1];          // agent id
      s = useState(null);  var det = s[0], setDet = s[1];          // loaded detail
      s = useState(null);  var f = s[0], setF = s[1];              // form values
      s = useState(false); var busy = s[0], setBusy = s[1];
      s = useState(null);  var msg = s[0], setMsg = s[1];          // {ok, text}
      s = useState(null);  var err = s[0], setErr = s[1];
      s = useState("");    var q = s[0], setQ = s[1];
      s = useState(null);  var mi = s[0], setMi = s[1];            // model-change info for the open agent
      s = useState(null);  var mSel = s[0], setMSel = s[1];        // {provider, model} picked
      s = useState(false); var mAsk = s[0], setMAsk = s[1];
      s = useState("");    var rf = s[0], setRf = s[1];            // "", "wait" or the outcome of "Refresh the list"

      function load() {
        return api("/orchestration/team").then(function (d) { setData(d); setErr(null); return d; })
          .catch(function (e) { setErr(String(e.message || e)); });
      }
      function loadModel(id) {
        return api("/orchestration/team/" + encodeURIComponent(id) + "/model").then(function (m) { setMi(m); return m; })
          .catch(function () { setMi({ can_change: false, why_not: null, options: [] }); });
      }
      // Re-read which providers and models each agent can use, without waiting for the half-hourly run.
      function refreshModels(id) {
        setRf("wait"); rfFor = id;
        var before = JSON.stringify((mi && mi.options) || []);
        api("/orchestration/team/models/refresh", { method: "POST" }).then(function () {
          var tries = 0;
          (function again() {
            setTimeout(function () {
              if (rfFor !== id) return;      // another agent was opened meanwhile
              loadModel(id).then(function (m) {
                tries++;
                if (m && JSON.stringify(m.options || []) !== before) { setRf("The list is up to date."); return; }
                if (tries < 9) again(); else setRf("Nothing new was found. If you added a key a moment ago, press Restart Gateway in the left menu and try again.");
              });
            }, 15000);
          })();
        }).catch(function (e) { setRf(String(e.message || e)); });
      }
      function pollModel(id, wait) {
        setTimeout(function () {
          loadModel(id).then(function (m) {
            if (m && m.job && m.job.state === "running") { pollModel(id); return; }
            api("/orchestration/team/" + encodeURIComponent(id)).then(function (d) {
              setDet(function (old) { return old && old.id === id ? Object.assign({}, old, { model: d.model, provider: d.provider, hermes_version: d.hermes_version, model_checked_at: d.model_checked_at, model_error: d.model_error }) : old; });
            }).catch(function () {});
            load();
          });
        }, wait || 5000);
      }
      function changeModel() {
        var id = sel, pick = mSel;
        setMAsk(false);
        api("/orchestration/team/" + encodeURIComponent(id) + "/model", { method: "POST", body: JSON.stringify(pick) })
          .then(function (r) { setMi(function (old) { return Object.assign({}, old || {}, { job: r.job }); }); setMSel(null); pollModel(id, r.job && r.job.state === "done" ? 300 : 5000); })
          .catch(function (e) { setMi(function (old) { return Object.assign({}, old || {}, { job: { state: "failed", message: String(e.message || e) } }); }); });
      }
      function resetModel() {
        var id = det.id; setErr(null);
        api("/orchestration/team/" + encodeURIComponent(id) + "/model", { method: "DELETE" })
          .then(function (r) { setMi(function (old) { return Object.assign({}, old || {}, { job: r.job }); }); setMSel(null); pollModel(id, 300); })
          .catch(function (e) { setErr(String(e.message || e)); });
      }
      function modelPanel() {
        if (!mi) return null;
        var job = mi.job, running = job && job.state === "running";
        var jobLine = job ? h("div", { className: "sg-msg " + (job.state === "done" ? "sg-msg-ok" : job.state === "running" ? "" : "sg-msg-err") }, job.message) : null;
        if (!mi.can_change) return (mi.why_not || jobLine) ? h("div", { className: "sg-model" },
          h("div", { className: "sg-flabel" }, "Change model"), jobLine,
          mi.why_not ? h("div", { className: "sg-hint" }, mi.why_not) : null) : null;
        var opts = mi.options || [];
        var curP = (mSel && mSel.provider) || det.provider || (opts[0] && opts[0].slug) || "";
        var prov = opts.filter(function (o) { return o.slug === curP; })[0] || opts[0] || { slug: "", models: [] };
        var curM = (mSel && mSel.model) || (prov.models.indexOf(det.model) >= 0 ? det.model : prov.models[0]) || "";
        var changed = prov.slug !== det.provider || curM !== det.model;
        return h("div", { className: "sg-model" },
          h("div", { className: "sg-flabel" }, "Change model"),
          h("div", { className: "sg-model-row" },
            h("select", { className: "sg-in", "aria-label": "Provider", value: prov.slug, disabled: running,
              onChange: function (e) { var o = opts.filter(function (x) { return x.slug === e.target.value; })[0]; setMSel({ provider: o.slug, model: o.models[0] }); setMAsk(false); } },
              opts.map(function (o) { return h("option", { key: o.slug, value: o.slug }, o.name || o.slug); })),
            h("select", { className: "sg-in", "aria-label": "Model", value: curM, disabled: running,
              onChange: function (e) { setMSel({ provider: prov.slug, model: e.target.value }); setMAsk(false); } },
              prov.models.map(function (m) { return h("option", { key: m, value: m }, m); })),
            mAsk
              ? h("span", { className: "sg-dacts" },
                  h("button", { type: "button", className: "sg-btn sg-primary", onClick: changeModel }, mi.local ? "Yes, switch" : "Yes, switch and restart"),
                  h("button", { type: "button", className: "sg-btn", onClick: function () { setMAsk(false); } }, "Cancel"))
              : h("button", { type: "button", className: "sg-btn", disabled: running || !changed || mi.busy,
                  onClick: function () { setMSel({ provider: prov.slug, model: curM }); setMAsk(true); } }, running ? "Switching…" : "Change model"),
            mi.local && mi.own_model && !mAsk ? h("button", { type: "button", className: "sg-btn", disabled: mi.busy, onClick: resetModel }, "Use server default") : null),
          jobLine,
          h("div", { className: "sg-hint" }, mi.local
            ? (mAsk ? det.name + " will use this model for the next task it starts. Other agents on this server are not changed, and nothing restarts."
              : mi.busy ? det.name + " is working on a task right now. Change its model when it is idle."
              : mi.own_model ? det.name + " has its own model. Other agents on this server use the server's default."
              : "This agent uses this server's default model. Pick another to give it its own. Only providers with a key under Settings, Keys are listed.")
            : mAsk
            ? "This restarts " + det.name + "'s gateway on its own machine, which takes about a minute. If the new model doesn't come up, the previous one is restored."
            : mi.busy ? det.name + " is working on a task right now. Change its model when it is idle."
            : "Only providers that machine already has a key for are listed. To use another provider, add its key on the machine first."),
          mAsk || running ? null : h("div", { className: "sg-hint" }, "Just added a key? ",
            rf === "wait" ? "Reading the list again. This takes about a minute…"
              : h("button", { type: "button", className: "sg-linkbtn", onClick: function () { refreshModels(det.id); } }, "Refresh the list"),
            rf && rf !== "wait" ? " " + rf : null));
      }
      function toForm(d) {
        return { name: d.name || "", title: d.title || "", role: d.role || "general", reports_to: d.reports_to || "",
                 capabilities: d.capabilities || "", instructions: (d.instructions && d.instructions.text) || "" };
      }
      function open(id) {
        setSel(id); setDet(null); setF(null); setMsg(null);
        setMi(null); setMSel(null); setMAsk(false); setRf(""); rfFor = null; loadModel(id);
        api("/orchestration/team/" + encodeURIComponent(id)).then(function (d) { setDet(d); setF(toForm(d)); })
          .catch(function (e) { setDet({ id: id, error: String(e.message || e) }); });
      }
      useEffect(function () {
        load();
        var t = setInterval(load, 30000);
        // The team chart links here with the agent to open: /agents#agent=<id>. Used once, then cleared.
        try {
          var m = /[#&]agent=([^&]+)/.exec(location.hash || "");
          if (m) { open(decodeURIComponent(m[1])); history.replaceState(null, "", location.pathname + location.search); }
        } catch (e) {}
        return function () { clearInterval(t); };
      }, []);

      var agents = (data && data.agents) || [];
      var canEdit = !!(data && data.can_edit);
      var byId = {}; agents.forEach(function (a) { byId[a.id] = a; });
      var shown = agents.filter(function (a) {
        var t = q.trim().toLowerCase();
        return !t || (a.name + " " + (a.title || "") + " " + (a.runs_on || "")).toLowerCase().indexOf(t) >= 0;
      });
      var busyNow = agents.filter(function (a) { return String(a.status || "").toLowerCase() === "running"; });
      function nowStrip() {
        if (!agents.length) return null;
        return h("div", { className: "sg-now", "aria-live": "polite" },
          h("div", { className: "sg-now-h" }, "Working right now"),
          busyNow.length === 0 ? h("div", { className: "sg-now-none" }, "Nobody is on a task at the moment.")
            : h("div", { className: "sg-now-list" }, busyNow.slice(0, 12).map(function (a) {
                return h("button", { type: "button", key: a.id, className: "sg-now-card", onClick: function () { open(a.id); } },
                  h(Droid, { agent: a, size: "md" }),
                  h("span", { className: "sg-row-main" },
                    h("span", { className: "sg-row-name" }, a.name),
                    h("span", { className: "sg-row-sub" }, a.title || roleLabel(a.role))));
              })));
      }
      var dirty = !!(det && f && JSON.stringify(f) !== JSON.stringify(toForm(det)));

      function set(k) { return function (e) { var n = Object.assign({}, f); n[k] = e.target.value; setF(n); setMsg(null); }; }
      function save(e) {
        e.preventDefault();
        if (!dirty || busy) return;
        var o = toForm(det), body = {};
        Object.keys(f).forEach(function (k) { if (f[k] !== o[k]) body[k] = f[k]; });
        if (body.instructions !== undefined && det.instructions) body.instructions_hash = det.instructions.hash || null;
        setBusy(true); setMsg(null);
        api("/orchestration/team/" + encodeURIComponent(sel), { method: "PUT", body: JSON.stringify(body) })
          .then(function () { return Promise.all([api("/orchestration/team/" + encodeURIComponent(sel)), load()]); })
          .then(function (r) { setBusy(false); setDet(r[0]); setF(toForm(r[0])); setMsg({ ok: true, text: "Saved. The agent uses this from its next task." }); })
          .catch(function (e2) { setBusy(false); setMsg({ ok: false, text: String(e2.message || e2) }); });
      }
      function toggle() {
        var act = String(det.status).toLowerCase() === "paused" ? "resume" : "pause";
        setBusy(true); setMsg(null);
        api("/orchestration/agents/" + encodeURIComponent(sel) + "/" + act, { method: "POST" })
          .then(function (a) {
            // The board can accept a resume and still hold the agent. Say why, as Orchestration does.
            if (act === "resume" && a && a.resumed === false) setMsg({ ok: false, text: det.name + " is not resumed yet: " + (a.why || "the board still holds it.") +
              (a.retrying ? " Agent OS keeps trying and switches it on as soon as the board allows." : "") });
            return Promise.all([api("/orchestration/team/" + encodeURIComponent(sel)), load()]);
          })
          .then(function (r) { setBusy(false); setDet(Object.assign({}, det, { status: r[0].status, pause_reason: r[0].pause_reason })); })
          .catch(function (e2) { setBusy(false); setMsg({ ok: false, text: String(e2.message || e2) }); });
      }

      function row(a) {
        var x = st(a);
        return h("button", { type: "button", key: a.id, className: "sg-row " + x[0] + (sel === a.id ? " on" : ""), onClick: function () { open(a.id); } },
          h(Droid, { agent: a }),
          h("span", { className: "sg-row-main" },
            h("span", { className: "sg-row-name" }, a.name),
            h("span", { className: "sg-row-sub" }, (a.title || roleLabel(a.role)) + " · " + (a.model || a.runs_on))),
          h("span", { className: "sg-row-st" }, h("span", { className: "sg-dot" }), x[1]));
      }
      function field(label, control, hint) {
        return h("label", { className: "sg-field" }, h("span", { className: "sg-flabel" }, label), control,
          hint ? h("span", { className: "sg-hint" }, hint) : null);
      }
      function modelFact(a) {
        if (a.model) return h("span", null, a.model, a.provider ? h("span", { className: "sg-dim" }, " · " + a.provider) : null,
          h("span", { className: "sg-fact-s" }, "Reported by its Hermes" + (a.hermes_version ? " " + a.hermes_version : "") + ", " + whenStr(a.model_checked_at)));
        if (a.model_checked_at) return h("span", null, h("span", { className: "sg-dim" }, "Unknown"),
          h("span", { className: "sg-fact-s" }, (a.model_error || "Its gateway did not answer.") + " Checked " + whenStr(a.model_checked_at) + "."));
        return h("span", null, h("span", { className: "sg-dim" }, "Not checked yet"),
          h("span", { className: "sg-fact-s" }, "Read from the agent's own Hermes every 30 minutes."));
      }
      function fact(label, val) { return h("div", { className: "sg-fact" }, h("div", { className: "sg-fact-l" }, label), h("div", { className: "sg-fact-v" }, val)); }

      // Agents on their own machines reach the task tools over HTTP; their instructions have to say so.
      function taskTools(ro) {
        var note = det.task_tools_note;
        if (!note) return null;
        var has = String(f.instructions || "").indexOf("--- Agent OS task tools ---") >= 0;
        if (has) return h("div", { className: "sg-note" }, "This agent's instructions tell it how to split, finish and pass on tasks.");
        return h("div", { className: "sg-note" },
          h("div", null, "This agent runs on its own machine, so it can't split a big task, pass one to a colleague or ask you a question unless its instructions say how. Add the note, then save."),
          ro ? null : h("div", { className: "sg-dacts", style: { marginTop: "10px" } },
            h("button", { type: "button", className: "sg-btn", disabled: busy, onClick: function () {
              setF(function (cur) { var o = {}; for (var k in cur) o[k] = cur[k];
                o.instructions = String(cur.instructions || "").replace(/\s+$/, "") + (cur.instructions ? "\n\n" : "") + note + "\n"; return o; });
              setMsg(null);
            } }, "Add task tools to instructions")));
      }

      function detail() {
        if (!sel) return h("div", { className: "sg-detail sg-empty" }, "Select an agent to see and edit its details.");
        if (!det) return h("div", { className: "sg-detail sg-empty" }, "Loading…");
        if (det.error) return h("div", { className: "sg-detail sg-empty" }, "Couldn't load this agent: " + det.error);
        var x = st(det), ro = !canEdit, ins = det.instructions || {};
        var mgrs = agents.filter(function (a) { return a.id !== det.id; });
        return h("form", { className: "sg-detail", onSubmit: save },
          h("div", { className: "sg-dhead " + x[0] },
            h("div", { className: "sg-dwho" },
              h(Droid, { agent: det, size: "lg" }),
              h("div", null,
                h("div", { className: "sg-dname" }, det.name),
                h("div", { className: "sg-dsub" }, h("span", { className: "sg-dot" }), x[1],
                  det.pause_reason ? " (" + String(det.pause_reason).replace(/_/g, " ") + ")" : ""))),
            h("div", { className: "sg-dacts" },
              canEdit ? h("button", { type: "button", className: "sg-btn", disabled: busy, onClick: toggle },
                String(det.status).toLowerCase() === "paused" ? "▶ Resume" : "Pause") : null,
              h("a", { className: "sg-link", href: pcBase() + "/", target: "_blank", rel: "noopener" }, "Open Paperclip ↗"))),
          h("div", { className: "sg-facts" },
            fact("Runs on", det.runs_on),
            fact("Model", modelFact(det)),
            fact("Last active", whenStr(det.last_active)),
            fact("Reports to", det.reports_to && byId[det.reports_to] ? byId[det.reports_to].name : "Nobody (top of the team)")),
          modelPanel(),
          ro ? h("div", { className: "sg-note" }, "This dashboard is connected to an external Paperclip in read-only mode. Edit agents there.") : null,
          h("div", { className: "sg-grid" },
            field("Name", h("input", { className: "sg-in", value: f.name, maxLength: 80, disabled: ro || det.local, onChange: set("name") }),
              det.local ? "Runs on this server; the name is tied to its Hermes profile and can't be changed." : null),
            field("Title", h("input", { className: "sg-in", value: f.title, maxLength: 120, disabled: ro, placeholder: "e.g. Help Desk Lead", onChange: set("title") })),
            field("Role", h("select", { className: "sg-in", value: f.role, disabled: ro, onChange: set("role") },
              ROLES.map(function (r) { return h("option", { key: r[0], value: r[0] }, r[1]); }))),
            field("Reports to", h("select", { className: "sg-in", value: f.reports_to, disabled: ro, onChange: set("reports_to") },
              [h("option", { key: "", value: "" }, "Nobody (top of the team)")].concat(
                mgrs.map(function (a) { return h("option", { key: a.id, value: a.id }, a.name + (a.title ? " · " + a.title : "")); }))))),
          field("What this agent does", h("textarea", { className: "sg-in sg-ta", rows: 4, value: f.capabilities, maxLength: 4000, disabled: ro,
            placeholder: "A short description. Other agents and the chat read this to decide who should get a task.", onChange: set("capabilities") })),
          field("Instructions" + (ins.source === "file" && ins.path ? " (" + ins.path + ")" : ""),
            h("textarea", { className: "sg-in sg-ta sg-instr", rows: 16, value: f.instructions, disabled: ro, spellCheck: false,
              placeholder: "How this agent should work: its job, its limits, how it hands work over.", onChange: set("instructions") }),
            ins.other_files ? "This agent has " + ins.other_files + " more instruction file" + (ins.other_files === 1 ? "" : "s") + " in Paperclip. Only the main one is edited here." : null),
          taskTools(ro),
          f.name ? h("div", { className: "sg-note" },
            h("div", null, h("b", null, "Vault: "), "passwords and private notes for " + f.name + " are kept in its own vault, encrypted. The agent uses a login without seeing the password."),
            h("div", null, h("a", { href: "/connections?vault=" + encodeURIComponent(f.name), className: "sg-link" }, "Open " + f.name + "'s vault"))) : null,
          det.problem ? h("div", { className: "sg-note" },
            h("div", null, h("b", null, "Why it stopped: "), det.problem.why + "."),
            h("div", null, det.problem.state === "needs_owner" ? (det.problem.fix || "") + " Then answer the card under Tasks > Needs you."
              : det.problem.state === "waiting" ? "Agent OS is waiting a few minutes and will then clear the error and restart it."
              : "Agent OS cleared the error and restarted it (try " + det.problem.attempts + " of 3).")) : null,
          msg ? h("div", { className: "sg-msg " + (msg.ok ? "sg-msg-ok" : "sg-msg-err") }, msg.text) : null,
          canEdit ? h("div", { className: "sg-save" },
            h("span", { className: "sg-hint" }, "Gateway address, keys, budgets and run history are managed in Paperclip."),
            h("span", { className: "sg-dacts" },
              dirty ? h("button", { type: "button", className: "sg-btn", disabled: busy, onClick: function () { setF(toForm(det)); setMsg(null); } }, "Discard") : null,
              h("button", { type: "submit", className: "sg-btn sg-primary", disabled: busy || !dirty }, busy ? "Saving…" : "Save changes"))) : null);
      }

      var up = data ? data.paperclip_up : null;
      return h("div", { className: "sg-wrap" },
        h("div", { className: "sg-top" },
          h("div", null,
            h("div", { className: "sg-h1" }, "Agents"),
            h("div", { className: "sg-sub" }, "Everyone on your team. Open an agent to change what it does, who it reports to and how it works.")),
          agents.length > 6 ? h("input", { className: "sg-in sg-search", value: q, placeholder: "Filter agents…", onChange: function (e) { setQ(e.target.value); } }) : null),
        err ? h("div", { className: "sg-msg sg-msg-err" }, err) : null,
        up === false ? h("div", { className: "sg-note" }, "Team management isn't running yet, so there are no agents to show. If the system was just installed or restarted, give it a few minutes.") : null,
        data && data.connected === false ? h("div", { className: "sg-note" }, "Your team isn't linked yet. ",
          h("a", { href: "/orchestration" + (location.search || "") }, "Finish setup on the Orchestration page"), ", then come back here.") : null,
        data && data.connected !== false && up !== false ? nowStrip() : null,
        h("div", { className: "sg-cols" },
          h("div", { className: "sg-list" },
            data == null ? h("div", { className: "sg-empty" }, err ? "Couldn't load your agents. Try again in a minute." : "Loading…")
              : data.connected === false ? null
              : shown.length === 0 ? h("div", { className: "sg-empty" }, agents.length ? "No agent matches." : "No agents yet. Create one on the Orchestration page.")
              : shown.map(row)),
          detail()),
        data && data.connected !== false && up !== false ? h(Templates, { onChange: function () { try { load(); } catch (e) {} } }) : null);
    }

    try { PLUGINS.register("suburban-agents", Agents); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, "register failed", e); } catch (e2) {} }
  });
})();
