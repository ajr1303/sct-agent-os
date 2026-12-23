(function () {
  "use strict";
  var TAG = "[suburban-mail]";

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

    // Our own connectors service, behind the proxy. Cookies ride along and the
    // service validates them against Hermes, so this is authed with no extra login.
    function api(path, opts) {
      opts = opts || {};
      opts.credentials = "same-origin";
      opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
      return fetch("/api/connectors" + path, opts).then(function (r) {
        return r.text().then(function (txt) {
          var j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch (e) {}
          if (!r.ok) throw new Error((j && j.error) || ("HTTP " + r.status));
          return j;
        });
      });
    }

    function initial(addr) {
      addr = (addr || "").trim(); if (!addr) return "@";
      return addr.charAt(0).toUpperCase();
    }

    // Our service answers a refusal as {detail: "..."}; show that sentence, not a status code.
    function call(path, opts) {
      opts = opts || {}; opts.credentials = "same-origin";
      opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
      return fetch("/api/connectors" + path, opts).then(function (r) {
        return r.text().then(function (txt) {
          var j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch (e) {}
          if (!r.ok) throw new Error(j.detail || j.error || "That did not work. Try again in a moment.");
          return j;
        });
      });
    }

    // ---- Email agents have written, waiting for the owner. Nothing is sent without a press here
    // (or on the same email under Tasks, Needs you).
    function Outbox(props) {
      var s;
      s = useState(null);  var data = s[0], setData = s[1];
      s = useState(null);  var edit = s[0], setEdit = s[1];          // {id, to, subject, body}
      s = useState(0);     var busy = s[0], setBusy = s[1];
      s = useState(null);  var note = s[0], setNote = s[1];          // {id, ok, text}
      function load() { call("/mailboxes/outbox").then(setData).catch(function (e) { setData(function (d) { return d && !d.failed ? d : failed(e); }); }); }
      useEffect(function () { load(); var t = setInterval(load, 20000); return function () { clearInterval(t); }; }, []);
      function act(o, what) {
        setBusy(o.id); setNote(null);
        var save = edit && edit.id === o.id
          ? call("/mailboxes/outbox/" + o.id, { method: "PUT", body: JSON.stringify({ to: edit.to, subject: edit.subject, body: edit.body }) })
          : Promise.resolve();
        save.then(function () { return what === "save" ? { message: "Saved. It is still waiting for you." } : call("/mailboxes/outbox/" + o.id + "/" + what, { method: "POST" }); })
          .then(function (j) { setNote({ id: what === "save" ? o.id : 0, ok: true, text: j.message }); setEdit(null); })
          .catch(function (e) { setNote({ id: o.id, ok: false, text: String(e.message || e) }); })
          .then(function () { setBusy(0); load(); if (props.onChange) props.onChange(); });
      }
      if (data && data.failed) return h("div", { className: "sm-out" }, couldNot("email waiting for your approval", data.failed, load));
      if (!data || (!data.waiting.length && !data.recent.length)) return null;
      return h("div", { className: "sm-out" },
        h("div", { className: "sm-out-h" }, "Waiting for you", data.waiting.length ? h("span", { className: "sm-badge" }, data.waiting.length) : null),
        note && !note.id ? h("div", { className: "sm-msg " + (note.ok ? "sm-ok" : "sm-err") }, note.text) : null,
        !data.waiting.length ? h("div", { className: "sm-box-empty" }, "Nothing is waiting. Email your agents write will show here for you to approve before it is sent.") : null,
        data.waiting.map(function (o) {
          var e = edit && edit.id === o.id ? edit : null, mine = busy === o.id;
          function set(k) { return function (ev) { var n = Object.assign({}, e); n[k] = ev.target.value; setEdit(n); }; }
          return h("div", { className: "sm-box sm-out-item", key: o.id },
            h("div", { className: "sm-out-meta" },
              h("span", { className: "sm-badge sm-badge-mut" }, o.kind === "reply" ? "Reply" : "New email"),
              h("span", null, "From " + o.mailbox),
              o.agent ? h("span", null, "Written by " + o.agent) : null,
              o.issue_key ? h("span", null, "Task " + o.issue_key) : null),
            o.why ? h("div", { className: "sm-out-why" }, "Why: " + o.why) : null,
            e ? h("div", { className: "sm-out-edit" },
                  h("label", { className: "sm-field" }, h("span", { className: "sm-flabel" }, "To"), h("input", { className: "sm-input", value: e.to, onChange: set("to") })),
                  h("label", { className: "sm-field" }, h("span", { className: "sm-flabel" }, "Subject"), h("input", { className: "sm-input", value: e.subject, onChange: set("subject") })),
                  h("label", { className: "sm-field" }, h("span", { className: "sm-flabel" }, "Message"), h("textarea", { className: "sm-input sm-out-ta", rows: 10, value: e.body, onChange: set("body") })))
              : h("div", null,
                  h("div", { className: "sm-out-line" }, h("b", null, "To: "), o.to_addr),
                  h("div", { className: "sm-out-line" }, h("b", null, "Subject: "), o.subject),
                  h("div", { className: "sm-out-body" }, o.body)),
            o.status === "failed" && o.error && !(note && note.id === o.id) ? h("div", { className: "sm-msg sm-err" }, "The last try did not send: " + o.error) : null,
            note && note.id === o.id ? h("div", { className: "sm-msg " + (note.ok ? "sm-ok" : "sm-err") }, note.text) : null,
            h("div", { className: "sm-form-actions" },
              h("button", { type: "button", className: "sm-btn sm-ghost", disabled: mine, onClick: function () { act(o, "decline"); } }, "Decline"),
              e ? h("button", { type: "button", className: "sm-btn", disabled: mine, onClick: function () { setEdit(null); } }, "Cancel changes")
                : h("button", { type: "button", className: "sm-btn", disabled: mine, onClick: function () { setNote(null); setEdit({ id: o.id, to: o.to_addr, subject: o.subject, body: o.body }); } }, "Change it"),
              e ? h("button", { type: "button", className: "sm-btn", disabled: mine, onClick: function () { act(o, "save"); } }, "Save changes") : null,
              h("button", { type: "button", className: "sm-btn sm-primary", disabled: mine, onClick: function () { act(o, "send"); } },
                mine ? "Working…" : e ? "Save and send" : o.status === "failed" ? "Try sending again" : "Approve and send")));
        }),
        data.recent.length ? h("div", { className: "sm-out-recent" },
          h("div", { className: "sm-act-h" }, "Recently decided"),
          data.recent.map(function (o) {
            return h("div", { className: "sm-act-row", key: o.id },
              h("span", { className: "sm-act-when" }, (o.decided_at || o.created_at || "").replace("T", " ").slice(0, 16)),
              h("span", null, (o.status === "sent" ? "Sent to " : "Declined, not sent: ") + o.to_addr + " · " + o.subject));
          })) : null);
    }

    // The sending server, only shown for a hosted-domain mailbox (the big providers are known).
    function SendingServer(props) {
      var b = props.box, s;
      s = useState(false); var open = s[0], setOpen = s[1];
      s = useState(b.smtp_host || ""); var host = s[0], setHost = s[1];
      s = useState(b.smtp_port || 465); var port = s[0], setPort = s[1];
      s = useState(null);  var msg = s[0], setMsg = s[1];
      if (b.provider !== "imap") return null;
      function save() {
        call("/mailboxes/" + b.id + "/sending-server", { method: "PUT", body: JSON.stringify({ host: host, port: host ? +port : null }) })
          .then(function () { setMsg({ ok: true, text: host ? "Saved." : "Back to the usual server." }); if (props.onChange) props.onChange(); })
          .catch(function (e) { setMsg({ ok: false, text: String(e.message || e) }); });
      }
      return h("div", { className: "sm-smtp" },
        h("button", { type: "button", className: "sm-link", onClick: function () { setOpen(!open); setMsg(null); } },
          "Sending server: " + (b.smtp_host ? b.smtp_host + " (port " + (b.smtp_port || 465) + ")" : "the usual one for this mailbox") + (open ? "" : " · change")),
        open ? h("div", { className: "sm-smtp-row" },
          h("input", { className: "sm-input", value: host, placeholder: "smtp.yourdomain.com (blank for the usual one)", "aria-label": "Sending server", onChange: function (e) { setHost(e.target.value); } }),
          h("select", { className: "sm-input sm-smtp-port", value: port, "aria-label": "Port", onChange: function (e) { setPort(e.target.value); } },
            h("option", { value: 465 }, "Port 465"), h("option", { value: 587 }, "Port 587")),
          h("button", { type: "button", className: "sm-btn", onClick: save }, "Save")) : null,
        msg ? h("div", { className: "sm-msg " + (msg.ok ? "sm-ok" : "sm-err") }, msg.text) : null);
    }

    function Mailboxes() {
      var s;
      s = useState(null);  var providers = s[0], setProviders = s[1];
      s = useState(null);  var boxes = s[0], setBoxes = s[1];
      s = useState(null);  var loadErr = s[0], setLoadErr = s[1];
      s = useState(null);  var summary = s[0], setSummary = s[1];
      s = useState("imap"); var provider = s[0], setProvider = s[1];
      s = useState(null);  var gm = s[0], setGm = s[1];             // the Gmail of the Google sign-in, if there is one
      s = useState(null);  var ms = s[0], setMs = s[1];             // the Outlook mailbox of the Microsoft sign-in, if there is one
      s = useState(true);  var gmAgents = s[0], setGmAgents = s[1];
      s = useState(false); var gmBusy = s[0], setGmBusy = s[1];
      s = useState("");    var emailv = s[0], setEmail = s[1];
      s = useState("");    var host = s[0], setHost = s[1];
      s = useState(993);   var port = s[0], setPort = s[1];
      s = useState("");    var username = s[0], setUsername = s[1];
      s = useState("");    var password = s[0], setPassword = s[1];
      s = useState("");    var label = s[0], setLabel = s[1];
      s = useState(false); var busy = s[0], setBusy = s[1];
      s = useState(null);  var err = s[0], setErr = s[1];
      s = useState(null);  var ok = s[0], setOk = s[1];
      s = useState(false); var showForm = s[0], setShowForm = s[1];
      s = useState(null);  var confirmId = s[0], setConfirmId = s[1];
      s = useState(true);  var agentOk = s[0], setAgentOk = s[1];       // connect form: let agents use this mailbox
      s = useState([]);    var activity = s[0], setActivity = s[1];

      function refresh() {
        api("/mailboxes/google").then(setGm).catch(function () { setGm(null); });      // optional: the page works without it
        api("/mailboxes/microsoft").then(setMs).catch(function () { setMs(null); });
        api("/mailboxes").then(function (b) { setLoadErr(null); setBoxes(b); }).catch(function (e) { setLoadErr(String(e.message || e)); });
        api("/summary").then(setSummary).catch(function () {});
        api("/mailboxes/agent-activity").then(function (a) { setActivity(Array.isArray(a) ? a : []); }).catch(function () {});
      }
      function setAccess(id, on) {
        api("/mailboxes/" + id + "/agent-access", { method: "PUT", body: JSON.stringify({ agent_access: on }) })
          .then(refresh).catch(function (e2) { setErr(String(e2.message || e2)); });
      }

      function applyPreset(key, p) {
        p = p || providers; setProvider(key);
        if (p && p[key]) { setHost(p[key].imap_host || ""); setPort(p[key].imap_port || 993); }
      }

      useEffect(function () {
        api("/providers").then(function (p) { setProviders(p); applyPreset("imap", p); })
          .catch(function (e) { setErr("Connector service unavailable: " + (e.message || e)); });
        refresh();
        var t = setInterval(function () { api("/summary").then(setSummary).catch(function () {}); }, 60000);
        return function () { clearInterval(t); };
      }, []);

      function addGoogle(which) {
        var ms365 = which === "microsoft";
        setErr(null); setOk(null); setGmBusy(true);
        api(ms365 ? "/mailboxes/microsoft" : "/mailboxes/google", { method: "POST", body: JSON.stringify({ agent_access: gmAgents }) })
          .then(function (x) { setGmBusy(false); setOk((x.email || "The mailbox") + " is connected with your " + (ms365 ? "Microsoft" : "Google") + " sign-in."); refresh(); })
          .catch(function (e2) { setGmBusy(false); setErr(String(e2.message || e2)); });
      }
      function submit(e) {
        if (e) e.preventDefault();
        setErr(null); setOk(null);
        if (!emailv) { setErr("Enter the email address."); return; }
        if (!password) { setErr("Enter the password or app password."); return; }
        setBusy(true);
        api("/mailboxes", { method: "POST", body: JSON.stringify({
          label: label, email: emailv, provider: provider,
          imap_host: host, imap_port: +port || 993, use_ssl: true,
          username: username, password: password, agent_access: agentOk
        }) }).then(function () {
          setBusy(false); setOk("Mailbox connected."); setPassword(""); setEmail(""); setLabel(""); setUsername("");
          setShowForm(false); refresh();
        }).catch(function (e2) { setBusy(false); setErr(String(e2.message || e2)); });
      }

      function del(id) { setConfirmId(null); api("/mailboxes/" + id, { method: "DELETE" }).then(refresh).catch(function (e) { setErr("Could not remove it: " + String(e.message || e)); }); }

      function sumFor(id) {
        if (!summary || !summary.mailboxes) return null;
        for (var i = 0; i < summary.mailboxes.length; i++) if (summary.mailboxes[i].id === id) return summary.mailboxes[i];
        return null;
      }

      var provKeys = providers ? Object.keys(providers) : [];
      var hint = providers && providers[provider] ? providers[provider].hint : "";
      var isManual = provider === "imap";
      var totalUnread = summary ? summary.total_unread : null;

      // ---- Connect form ----
      function field(lbl, node) {
        return h("label", { className: "sm-field" }, h("span", { className: "sm-flabel" }, lbl), node);
      }
      var form = !showForm ? null : h("form", { className: "sm-form", onSubmit: submit },
        h("div", { className: "sm-form-grid" },
          field("Provider", h("select", { className: "sm-input", value: provider,
            onChange: function (e) { applyPreset(e.target.value); } },
            provKeys.map(function (k) { return h("option", { key: k, value: k }, providers[k].label); }))),
          field("Name (optional)", h("input", { className: "sm-input", value: label, placeholder: "e.g. Front desk",
            onChange: function (e) { setLabel(e.target.value); } })),
          field("Email address", h("input", { className: "sm-input", type: "email", value: emailv, placeholder: "you@domain.com",
            onChange: function (e) { setEmail(e.target.value); } })),
          field("Password / app password", h("input", { className: "sm-input", type: "password", value: password, placeholder: "••••••••",
            autoComplete: "new-password", onChange: function (e) { setPassword(e.target.value); } })),
          isManual ? field("IMAP host", h("input", { className: "sm-input", value: host, placeholder: "mail.yourdomain.com",
            onChange: function (e) { setHost(e.target.value); } })) : null,
          isManual ? field("IMAP port", h("input", { className: "sm-input", value: port, onChange: function (e) { setPort(e.target.value); } })) : null,
          isManual ? field("Username (optional)", h("input", { className: "sm-input", value: username, placeholder: "defaults to email",
            onChange: function (e) { setUsername(e.target.value); } })) : null
        ),
        hint ? h("div", { className: "sm-hint" }, hint) : null,
        h("label", { className: "sm-check" },
          h("input", { type: "checkbox", checked: agentOk, onChange: function (e) { setAgentOk(e.target.checked); } }),
          h("span", null, "Let my agents read this mailbox and write email for me to approve. Nothing is sent until I approve it. They cannot delete or move mail, and sign-in codes and reset links are kept from them. Best for a shared business inbox, not a personal one.")),
        err ? h("div", { className: "sm-msg sm-err" }, err) : null,
        h("div", { className: "sm-form-actions" },
          h("button", { type: "button", className: "sm-btn sm-ghost", onClick: function () { setShowForm(false); setErr(null); } }, "Cancel"),
          h("button", { type: "submit", className: "sm-btn sm-primary", disabled: busy }, busy ? "Connecting…" : "Connect mailbox"))
      );

      // ---- Mailbox cards ----
      var list = (boxes || []).map(function (b) {
        var sm = sumFor(b.id);
        var unread = sm && sm.unread != null ? sm.unread : null;
        var boxErr = sm && sm.error ? sm.error : null;
        var msgs = sm && sm.messages ? sm.messages : [];
        return h("div", { className: "sm-box", key: b.id },
          h("div", { className: "sm-box-head" },
            h("div", { className: "sm-ava" }, initial(b.email)),
            h("div", { className: "sm-box-id" },
              h("div", { className: "sm-box-label" }, b.label || b.email),
              h("div", { className: "sm-box-email" }, b.email)),
            h("div", { className: "sm-box-right" },
              boxErr ? h("span", { className: "sm-badge sm-badge-err", title: boxErr }, "error")
                : unread == null ? h("span", { className: "sm-badge sm-badge-mut" }, "…")
                : h("span", { className: "sm-badge" }, unread + " unread"),
              confirmId === b.id
                ? h("span", { className: "sm-confirm" },
                    h("button", { className: "sm-x", onClick: function () { del(b.id); } }, "Remove"),
                    h("button", { className: "sm-x sm-x-mut", onClick: function () { setConfirmId(null); } }, "Cancel"))
                : h("button", { className: "sm-iconbtn", title: "Remove", onClick: function () { setConfirmId(b.id); } }, "✕"))),
          h("label", { className: "sm-check sm-check-row" },
            h("input", { type: "checkbox", checked: !!b.agent_access, onChange: function (e) { setAccess(b.id, e.target.checked); } }),
            h("span", null, b.agent_access ? "Agents can read this mailbox and write email for you to approve. Nothing is sent until you approve it."
              : "Agents cannot use this mailbox. Tick to let them read it and write email for you to approve.")),
          h(SendingServer, { box: b, onChange: refresh }),
          boxErr ? h("div", { className: "sm-box-err" }, "Couldn't reach this mailbox: " + boxErr)
            : msgs.length === 0
              ? h("div", { className: "sm-box-empty" }, unread === 0 ? "Inbox zero — nothing unread." : "No unread preview.")
              : h("div", { className: "sm-msgs" }, msgs.map(function (m, i) {
                  return h("div", { className: "sm-msg-row", key: i },
                    h("div", { className: "sm-msg-from" }, m.from || "(unknown sender)"),
                    h("div", { className: "sm-msg-subj" }, m.subject),
                    h("div", { className: "sm-msg-date" }, (m.date || "").slice(0, 16)));
                })));
      });

      return h("div", { className: "sm-wrap" },
        h("div", { className: "sm-top" },
          h("div", null,
            h("div", { className: "sm-h1" }, "Mailboxes"),
            h("div", { className: "sm-sub" }, "Connect your business inboxes. You choose, per mailbox, whether your agents may read it and write email for you to approve.")),
          h("div", { className: "sm-top-right" },
            totalUnread != null ? h("span", { className: "sm-total" }, totalUnread + " unread across " + (summary.mailbox_count || 0)) : null,
            h("button", { className: "sm-btn sm-primary", onClick: function () { setShowForm(!showForm); setErr(null); setOk(null); } },
              showForm ? "Close" : "+ Connect a mailbox"))),
        ok ? h("div", { className: "sm-msg sm-ok" }, ok) : null,
        !showForm && err ? h("div", { className: "sm-msg sm-err" }, err) : null,
        gm && gm.connected && gm.granted && !gm.added ? h("div", { className: "sm-google" },
          h("div", null,
            h("div", { className: "sm-google-t" }, "Add " + gm.email + " with your Google sign-in"),
            h("div", { className: "sm-hint" }, "No app password needed: it uses the sign-in on the Google Workspace card (Connections). Withdrawing that sign-in also closes this mailbox."),
            h("label", { className: "sm-check" },
              h("input", { type: "checkbox", checked: gmAgents, onChange: function (e) { setGmAgents(e.target.checked); } }),
              h("span", null, "Let my agents read this mailbox and write email for me to approve. Nothing is sent until I approve it."))),
          h("button", { type: "button", className: "sm-btn sm-primary", disabled: gmBusy, onClick: function () { addGoogle("google"); } }, gmBusy ? "Checking…" : "Add mailbox")) : null,
        ms && ms.connected && ms.granted && !ms.added ? h("div", { className: "sm-google" },
          h("div", null,
            h("div", { className: "sm-google-t" }, "Add " + ms.email + " with your Microsoft sign-in"),
            h("div", { className: "sm-hint" }, "No app password needed: it uses the sign-in on the Microsoft 365 card (Connections). Withdrawing that sign-in also closes this mailbox."),
            h("label", { className: "sm-check" },
              h("input", { type: "checkbox", checked: gmAgents, onChange: function (e) { setGmAgents(e.target.checked); } }),
              h("span", null, "Let my agents read this mailbox and write email for me to approve. Nothing is sent until I approve it."))),
          h("button", { type: "button", className: "sm-btn sm-primary", disabled: gmBusy, onClick: function () { addGoogle("microsoft"); } }, gmBusy ? "Checking…" : "Add mailbox")) : null,
        form,
        h(Outbox, { onChange: refresh }),
        boxes === null ? (loadErr ? couldNot("your mailboxes", loadErr, refresh) : h("div", { className: "sm-box-empty" }, "Loading…")) : null,
        (boxes && boxes.length === 0 && !showForm)
          ? h("div", { className: "sm-zero" },
              h("div", { className: "sm-zero-title" }, "No mailboxes connected yet"),
              h("div", { className: "sm-zero-sub" }, "Connect Gmail, Microsoft 365, or any hosted-domain inbox to get started."),
              h("button", { className: "sm-btn sm-primary", onClick: function () { setShowForm(true); } }, "+ Connect a mailbox"))
          : h("div", { className: "sm-list" }, list),
        activity.length ? h("div", { className: "sm-act" },
          h("div", { className: "sm-act-h" }, "What agents did with your mail"),
          activity.slice(0, 12).map(function (a, i) {
            return h("div", { className: "sm-act-row", key: i },
              h("span", { className: "sm-act-when" }, (a.at || "").replace("T", " ").slice(0, 16)),
              h("span", null, "An agent " + a.action + (a.subject ? ": " + a.subject : "") + " (" + a.mailbox + ")"));
          })) : null,
        h("div", { className: "sm-foot" }, "Credentials are encrypted at rest. Passwords are never shown again after you connect. Agents never send on their own: every email they write waits here until you approve it.")
      );
    }

    try { PLUGINS.register("suburban-mail", Mailboxes); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, "register failed", e); } catch (e2) {} }

    // ---- Inject a "Mailboxes" nav item in the sidebar ----
    function norm(x) { return (x || "").replace(/\s+/g, " ").trim().toLowerCase(); }
    var NAV_LABELS = { chat: 1, sessions: 1, files: 1, models: 1, logs: 1, cron: 1, skills: 1, plugins: 1, config: 1, overview: 1 };
    function navTemplate() {
      var links = document.querySelectorAll("a[href]");
      for (var i = 0; i < links.length; i++) {
        var t = norm(links[i].textContent);
        if (NAV_LABELS[t]) { var r = links[i].getBoundingClientRect(); if (r.left < 360) return links[i]; }
      }
      return null;
    }
    function href() { return "/mailboxes" + (location.search || ""); }
    function markActive() {
      try {
        var el = document.getElementById("sm-nav"); if (!el) return;
        el.setAttribute("href", href());
        var on = location.pathname === "/mailboxes";
        el.style.borderLeft = on ? "2px solid var(--color-primary,#25c9ee)" : "2px solid transparent";
        el.style.background = on ? "var(--color-accent,rgba(37,201,238,.08))" : "";
      } catch (e) {}
    }
    function injectNav() {
      try {
        if (window.__SCT_NAV__) return;  // brand/nav.js arranges the sidebar with Hermes' own links
        if (document.getElementById("sm-nav")) { markActive(); return; }
        var tmpl = navTemplate(); if (!tmpl || !tmpl.parentElement) return;
        var tmplLabel = norm(tmpl.textContent);
        var clone = tmpl.cloneNode(true);
        clone.id = "sm-nav";
        clone.setAttribute("href", href()); try { clone.href = href(); } catch (e) {}
        var w = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT, null), n;
        while ((n = w.nextNode())) { if (norm(n.nodeValue) === tmplLabel) { n.nodeValue = "Mailboxes"; break; } }
        // place it right after the template nav item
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
