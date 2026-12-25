(function () {
  "use strict";
  var TAG = "[suburban-connections]";
  function whenReady(cb, tries) {
    tries = tries || 0;
    var P = window.__HERMES_PLUGINS__, S = window.__HERMES_PLUGIN_SDK__;
    if (P && S && S.React) { cb(P, S); return; }
    if (tries > 200) { try { console.warn(TAG, "SDK not ready"); } catch (e) {} return; }
    setTimeout(function () { whenReady(cb, tries + 1); }, 50);
  }
  whenReady(function (PLUGINS, SDK) {
    var h = SDK.React.createElement, hooks = SDK.hooks || {}, useState = hooks.useState, useEffect = hooks.useEffect;
    function api(path, opts) {
      opts = opts || {}; opts.credentials = "same-origin";
      opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
      return fetch("/api/connectors" + path, opts).then(function (r) {
        return r.text().then(function (txt) {
          var j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch (e) {}
          if (!r.ok) throw new Error((j && (j.error || j.detail)) || "That didn't work. Please try again.");
          return j;
        });
      });
    }
    function when(iso) {
      if (!iso) return "never";
      try { return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
      catch (e) { return ""; }
    }
    function initials(label) { return (label || "?").replace(/[^A-Za-z0-9 ]/g, "").split(" ").map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase(); }

    // ---- Vault: the logins the team uses on other machines. Typed here by the owner, stored
    // encrypted, used by agents through Agent OS without the password ever being shown to them.
    function Vault() {
      var s;
      s = useState(null);  var d = s[0], setD = s[1];
      s = useState("");    var err = s[0], setErr = s[1];
      s = useState("");    var msg = s[0], setMsg = s[1];
      s = useState("");    var busy = s[0], setBusy = s[1];
      s = useState(null);  var form = s[0], setForm = s[1];           // null, or the login being added or changed
      s = useState(null);  var shown = s[0], setShown = s[1];         // {id, secret} while a password is on screen
      s = useState(0);     var sure = s[0], setSure = s[1];
      // Whose vault is on screen: "" = everyone's items, "*" = shared items, or one agent's name.
      s = useState(function () { try { return new URLSearchParams(window.location.search).get("vault") || ""; } catch (e) { return ""; } }); var who = s[0], setWho = s[1];
      function load() { api("/vault").then(setD).catch(function (e) { setErr(String(e.message || e)); }); }
      useEffect(function () { load(); var t = setInterval(load, 20000); return function () { clearInterval(t); }; }, []);
      function act(tag, path, opts, good) {
        setBusy(tag); setErr(""); setMsg("");
        return api(path, opts).then(function (x) { setBusy(""); if (x && x.logins) setD(x); setMsg((x && (x.said || x.note)) || good || ""); return x; })
          .catch(function (e) { setBusy(""); setErr(String(e.message || e)); });
      }
      function blank() { return { id: null, kind: "ssh", agent: who && who !== "*" ? who : "", name: "", host: "", port: "", username: "", secret: "", note: "", ask: true, look_free: true, readable: false }; }
      function setK(key, v) { setForm(function (f) { var n = Object.assign({}, f); n[key] = v; if (key === "kind" && v === "note") { n.ask = false; } return n; }); }
      var KINDS = { ssh: "Server or device", share: "File share (NAS or Windows share)", note: "Note" };
      function save() {
        act("save", "/vault", { method: "POST", body: JSON.stringify(Object.assign({}, form, { port: parseInt(form.port, 10) || 0 })) }, "Saved in " + (form.agent ? form.agent + "'s vault." : "the shared vault."))
          .then(function (x) { if (x && x.logins) setForm(null); });
      }
      function reveal(l) {
        if (shown && shown.id === l.id) { setShown(null); return; }
        api("/vault/" + l.id + "/reveal", { method: "POST" }).then(function (x) {
          setShown({ id: l.id, secret: x.secret });
          setTimeout(function () { setShown(function (cur) { return cur && cur.id === l.id ? null : cur; }); }, 30000);
        }).catch(function (e) { setErr(String(e.message || e)); });
      }
      function copy(text) { try { navigator.clipboard.writeText(text).then(function () { setMsg("Copied. Paste it where it is needed, then clear your clipboard."); }); } catch (e) { setErr("Your browser would not copy it. Select the text and copy it yourself."); } }
      function field(label, key, type, hint, ph) {
        return h("label", { className: "cx-field" }, h("span", null, label),
          h("input", { className: "cx-in", type: type || "text", autoComplete: type === "password" ? "new-password" : "off", spellCheck: false, placeholder: ph || "",
            value: form[key], onChange: function (e) { var v = e.target.value; setForm(function (f) { var n = Object.assign({}, f); n[key] = v; return n; }); } }),
          hint ? h("span", { className: "cx-hint" }, hint) : null);
      }
      function tick(label, key, hint) {
        return h("label", { className: "cx-tick" },
          h("input", { type: "checkbox", checked: !!form[key], onChange: function (e) { var v = e.target.checked; setForm(function (f) { var n = Object.assign({}, f); n[key] = v; return n; }); } }),
          h("span", null, h("b", null, label), h("span", { className: "cx-hint" }, " " + hint)));
      }
      if (!d) return h("div", { className: "cx-card" }, h("div", { className: "cx-name" }, "Vault"), h("div", { className: "cx-dim" }, err || "Loading…"));
      var owners = (d.agents || []).slice();
      d.logins.forEach(function (l) { if (l.agent && owners.indexOf(l.agent) === -1) owners.push(l.agent); });
      var list = d.logins.filter(function (l) { return !who || (who === "*" ? !l.agent : l.agent === who); });
      function count(a) { return d.logins.filter(function (l) { return a === "*" ? !l.agent : l.agent === a; }).length; }
      return h("div", { className: "cx-vault" },
        h("div", { className: "cx-h2" }, "Vault: logins and notes for your agents"),
        h("div", { className: "cx-sub" }, "Each agent has its own vault, and there is a shared one for everybody. Save a login here once and the agent can use it " +
          "without ever seeing the password. Everything is stored encrypted on this server. Never type a password into Chat, a task or a comment; put it here."),
        h("div", { className: "cx-chips", role: "group", "aria-label": "Whose vault to show" },
          [["", "Everything (" + d.logins.length + ")"], ["*", "Shared (" + count("*") + ")"]].concat(owners.map(function (a) { return [a, a + " (" + count(a) + ")"]; })).map(function (o) {
            return h("button", { key: o[0] || "all", type: "button", className: "cx-chip" + (who === o[0] ? " cx-chip-on" : ""), "aria-pressed": who === o[0], onClick: function () { setWho(o[0]); } }, o[1]);
          })),
        msg ? h("div", { className: "cx-msg cx-good", role: "status" }, msg) : null,
        err ? h("div", { className: "cx-msg cx-bad", role: "alert" }, err) : null,
        d.waiting.length ? h("div", { className: "cx-grid" }, d.waiting.map(function (q) {
          return h("div", { key: q.id, className: "cx-card cx-ask" },
            h("div", { className: "cx-name" }, q.agent + (q.kind === "run" ? " wants to run a command as " : q.kind === "files" ? " wants to open files with " : " wants to read ") + q.login),
            h("div", { className: "cx-about" }, q.why + (q.task ? "  (task " + q.task + ")" : "")),
            q.kind !== "read" ? h("pre", { className: "cx-cmd" }, q.command) : null,
            q.input ? h("div", { className: "cx-dim" }, "Input it sends to that command (a name in {{vault:…}} is replaced by that login's password on the server):") : null,
            q.input ? h("pre", { className: "cx-cmd" }, q.input) : null,
            h("div", { className: "cx-acts cx-left" },
              h("button", { type: "button", className: "cx-btn cx-primary", disabled: busy === "ok" + q.id, onClick: function () { act("ok" + q.id, "/vault/requests/" + q.id + "/approve", { method: "POST" }); } }, q.kind === "run" ? "Approve and run" : q.kind === "files" ? "Approve" : "Allow once"),
              h("button", { type: "button", className: "cx-btn", disabled: busy === "no" + q.id, onClick: function () { act("no" + q.id, "/vault/requests/" + q.id + "/decline", { method: "POST" }); } }, "Decline")));
        })) : null,
        h("div", { className: "cx-grid" }, list.map(function (l) {
          var see = shown && shown.id === l.id, note = l.kind === "note";
          return h("div", { key: l.id, className: "cx-card" },
            h("div", { className: "cx-top" },
              h("div", { className: "cx-logo", "aria-hidden": "true" }, initials(l.name)),
              h("div", { className: "cx-meta" }, h("div", { className: "cx-name" }, l.name),
                h("div", { className: "cx-cat" }, (l.agent ? l.agent + "'s vault" : "Shared") + " · " + (note ? "Note" : (l.kind === "share" ? "File share · " : "") + l.username + " at " + l.host +
                  (l.port !== (l.kind === "share" ? 445 : 22) ? " port " + l.port : "")))),
              h("span", { className: "cx-badge" }, l.ask ? (l.look_free && !note ? "Looks freely, asks before changes" : "Asks you each time") : "Used without asking")),
            l.note ? h("div", { className: "cx-about" }, l.note) : null,
            h("div", { className: "cx-dim" }, (l.made_by && l.made_by !== "owner" ? "Password made by " + l.made_by + ". " : "") +
              (note ? "" : l.readable ? "The agent may read the password. " : "The agent cannot read the password. ") + "Last used " + when(l.last_used_at) + "."),
            see ? h("div", { className: "cx-secret" }, h("code", null, shown.secret),
              h("button", { type: "button", className: "cx-btn", onClick: function () { copy(shown.secret); } }, "Copy")) : null,
            h("div", { className: "cx-acts cx-left" },
              note ? null : h("button", { type: "button", className: "cx-btn", disabled: busy === "t" + l.id, onClick: function () { act("t" + l.id, "/vault/" + l.id + "/test", { method: "POST" }); } }, busy === "t" + l.id ? "Testing…" : "Test"),
              h("button", { type: "button", className: "cx-btn", onClick: function () { reveal(l); } }, see ? "Hide" : note ? "Show note" : "Show password"),
              h("button", { type: "button", className: "cx-btn", onClick: function () { setShown(null); setForm({ id: l.id, kind: l.kind, agent: l.agent, name: l.name, host: l.host, port: l.port, username: l.username, secret: "", note: l.note, ask: l.ask, look_free: !!l.look_free, readable: l.readable }); } }, "Change"),
              l.known_machine ? h("button", { type: "button", className: "cx-btn", title: "Use this after the machine was rebuilt or replaced", onClick: function () { act("f" + l.id, "/vault/" + l.id + "/forget-machine", { method: "POST" }, "Forgotten. The next use remembers the machine again."); } }, "Forget machine identity") : null,
              h("button", { type: "button", className: "cx-btn", disabled: busy === "x" + l.id, onClick: function () {
                if (sure !== l.id) { setSure(l.id); setTimeout(function () { setSure(0); }, 6000); return; }
                setSure(0); act("x" + l.id, "/vault/" + l.id, { method: "DELETE" }, "Removed from the vault. Nothing changed on the machine itself."); } }, sure === l.id ? "Press again to remove" : "Remove")));
        })),
        list.length || !d.logins.length ? null : h("div", { className: "cx-dim" }, "Nothing saved here yet."),
        form ? h("div", { className: "cx-card cx-form" },
          h("div", { className: "cx-name" }, form.id ? "Change this item" : "Add to the vault"),
          h("label", { className: "cx-field" }, h("span", null, "Whose vault"),
            h("select", { className: "cx-in", value: form.agent, onChange: function (e) { setK("agent", e.target.value); } },
              [h("option", { key: "", value: "" }, "Shared: every agent")].concat(owners.map(function (a) { return h("option", { key: a, value: a }, a + " only"); }))),
            h("span", { className: "cx-hint" }, "An agent sees its own vault and the shared one, not another agent's.")),
          h("label", { className: "cx-field" }, h("span", null, "What it is"),
            h("select", { className: "cx-in", value: form.kind, onChange: function (e) { setK("kind", e.target.value); } },
              Object.keys(KINDS).map(function (k) { return h("option", { key: k, value: k }, KINDS[k]); })),
            h("span", { className: "cx-hint" }, form.kind === "ssh" ? "The agent can have commands run on it over SSH." : form.kind === "share" ? "The agent can list and read files on it, and test that writing is refused. Nothing is changed." : "Private text for the agent: instructions, account numbers, anything it should know and keep to itself.")),
          field("Name", "name", "text", "Your own label, for example: Backup NAS, Argus."),
          form.kind === "note" ? h("label", { className: "cx-field" }, h("span", null, form.id ? "New text (leave empty to keep the saved note)" : "The note"),
            h("textarea", { className: "cx-in", rows: 5, value: form.secret, onChange: function (e) { setK("secret", e.target.value); } }),
            h("span", { className: "cx-hint" }, "Encrypted when you press Save.")) : null,
          form.kind === "note" ? null : field("Address", "host", "text", "The machine's name or IP address."),
          form.kind === "note" ? null : field("User name", "username", "text"),
          form.kind === "note" ? null : field(form.id ? "New password (leave empty to keep the saved one)" : "Password", "secret", "password", form.kind === "ssh" ? "Or paste an SSH private key. Encrypted when you press Save; not shown to agents." : "Encrypted when you press Save; not shown to agents."),
          form.kind === "note" ? null : field("Port", "port", "number", "Leave empty unless you know it is different."),
          field(form.kind === "note" ? "What it is about" : "What it is for", "note", "text", "The agent sees this line, so say what the " + (form.kind === "note" ? "note covers." : "account may do.")),
          tick("Ask me each time", "ask", form.kind === "note" ? "You approve each time the agent reads it." : "You approve each use before it happens. Leave on for admin logins; turn off for a read-only account."),
          form.kind !== "note" && form.ask ? tick("Let agents look without asking", "look_free", form.kind === "share" ? "Listing and reading files on the share needs no approval. Files that look like passwords or keys are still asked about." : "Commands that only look (list files, check disk space, see what is running) run at once. Anything that changes the machine still waits for your approval.") : null,
          form.kind === "note" ? null : tick("The agent may read the password", "readable", "Only for logins that must be typed somewhere Agent OS cannot reach, such as a web page. A password an agent has read can end up in its notes."),
          h("div", { className: "cx-acts cx-left" },
            h("button", { type: "button", className: "cx-btn cx-primary", disabled: busy === "save", onClick: save }, busy === "save" ? "Saving…" : "Save"),
            h("button", { type: "button", className: "cx-btn", onClick: function () { setForm(null); } }, "Cancel")))
        : h("div", { className: "cx-acts cx-left" },
            h("button", { type: "button", className: "cx-btn" + (d.logins.length ? "" : " cx-primary"), onClick: function () { setErr(""); setMsg(""); setForm(blank()); } }, who && who !== "*" ? "Add to " + who + "'s vault" : "Add a login or note")),
        d.activity.length ? h("div", { className: "cx-log" }, d.activity.slice(0, 12).map(function (x, i) {
          return h("div", { key: i, className: "cx-row" + (x.ok ? "" : " cx-row-bad") },
            h("span", { className: "cx-when" }, when(x.at)),
            h("span", null, x.who + " · " + x.login + " · " + x.what),
            x.ok || !x.note ? null : h("span", { className: "cx-why" }, x.note));
        })) : null);
    }

    // ---- Your browser: a Chrome linked through the Agent OS extension. Each one is either
    // "Send this page" (agents cannot touch it; the owner sends pages) or "Agents use it"
    // (named agents work in their own window, on sites the owner shares in the extension).
    function Browsers() {
      var s;
      s = useState(null); var d = s[0], setD = s[1];
      s = useState("");   var err = s[0], setErr = s[1];
      s = useState("");   var msg = s[0], setMsg = s[1];
      s = useState(null); var code = s[0], setCode = s[1];
      s = useState(false); var how = s[0], setHow = s[1];
      function load() { api("/browser").then(setD).catch(function (e) { setErr(String(e.message || e)); }); }
      useEffect(function () { load(); var t = setInterval(load, 10000); return function () { clearInterval(t); }; }, []);
      function act(path, opts, good) {
        setErr(""); setMsg("");
        return api(path, opts).then(function (x) { if (x && x.links) setD(x); setMsg(good || ""); return x; }).catch(function (e) { setErr(String(e.message || e)); });
      }
      if (!d) return h("div", { className: "cx-vault" }, h("div", { className: "cx-h2" }, "Your browser"), err ? h("div", { className: "cx-msg cx-bad", role: "alert" }, err) : h("div", { className: "cx-dim" }, "Loading…"));
      function link() { act("/browser/pair", { method: "POST" }).then(function (x) { if (x && x.code) { setCode(x.code); setHow(true); } }); }
      function setMode(l, mode) {
        if (mode === l.mode) return;
        if (mode === "drive" && !window.confirm("Let agents use \"" + l.name + "\"?\n\nThe agents you tick below will be able to open the sites you share in the extension, signed in as you, in a window of their own. " +
          "They can read those sites. They can click and type only where you allow it in the extension, for the time you choose. They never get your passwords, and Agent OS's own pages stay closed to them.")) return;
        act("/browser/" + l.id, { method: "POST", body: JSON.stringify({ mode: mode }) }, mode === "drive" ? "Agents may now use " + l.name + ". Tick who, then share sites in the extension." : l.name + " is back on Send this page. Agents cannot use it.");
      }
      function toggle(l, id) {
        var has = l.agents.indexOf(id) !== -1, next = has ? l.agents.filter(function (x) { return x !== id; }) : l.agents.concat([id]);
        act("/browser/" + l.id, { method: "POST", body: JSON.stringify({ agents: next }) });
      }
      var people = [{ id: "chat", name: "The chat assistant" }].concat(d.agents || []);
      var steps = h("ol", { className: "cx-steps" },
        h("li", null, h("a", { href: "/api/connectors/browser/extension.zip", className: "cx-link" }, "Download the extension"), " and unzip it. Keep the folder; Chrome runs it from there."),
        h("li", null, "In Chrome open ", h("b", null, "chrome://extensions"), ", turn on ", h("b", null, "Developer mode"), " (top right), press ", h("b", null, "Load unpacked"), " and choose the unzipped ", h("b", null, "agent-os-browser"), " folder."),
        h("li", null, "Press the Agent OS icon in Chrome's toolbar (under the puzzle piece if it is hidden). Type this address: ", h("b", null, window.location.origin),
          code ? [" and this code: ", h("b", { key: "c", className: "cx-code" }, code), " (good for 10 minutes, for one browser)."] : ". Then press Link a browser here for a code."),
        h("li", null, "The browser starts on Send this page. Nothing is shared with agents until you choose it."));
      return h("div", { className: "cx-vault cx-browsers" },
        h("div", { className: "cx-h2" }, "Your browser"),
        h("div", { className: "cx-sub" }, "For websites with no app to connect and no login you want to hand over. Link your own Chrome with the Agent OS extension. " +
          "Then either send a page to a task yourself, or let the agents you choose use the sites you share, signed in as you."),
        msg ? h("div", { className: "cx-msg cx-good", role: "status" }, msg) : null,
        err ? h("div", { className: "cx-msg cx-bad", role: "alert" }, err) : null,
        h("div", { className: "cx-acts cx-left" },
          h("button", { type: "button", className: "cx-btn cx-primary", onClick: link }, d.links.length ? "Link another browser" : "Link a browser"),
          h("button", { type: "button", className: "cx-btn", "aria-expanded": how, onClick: function () { setHow(!how); } }, how ? "Hide the steps" : "How to install the extension")),
        how ? h("div", { className: "cx-card" }, steps) : null,
        d.links.length ? h("div", { className: "cx-grid cx-grid-wide" }, d.links.map(function (l) {
          var drive = l.mode === "drive";
          return h("div", { key: l.id, className: "cx-card" + (l.online ? " cx-on" : "") },
            h("div", { className: "cx-top" },
              h("div", { className: "cx-logo", "aria-hidden": "true" }, "CH"),
              h("div", { className: "cx-meta" }, h("div", { className: "cx-name" }, l.name),
                h("div", { className: "cx-cat" }, (l.online ? "Online now" : "Offline. Last seen " + when(l.last_seen)) + (l.version ? " · extension " + l.version : "")),
                l.version && d.extension_version && l.version !== d.extension_version ? h("div", { className: "cx-hint" }, "A newer extension (" + d.extension_version + ") came with this Agent OS. Download it again and reload it in Chrome.") : null),
              h("span", { className: "cx-badge" + (l.online ? "" : " cx-badge-soon") }, l.online ? (l.paused ? "Paused" : "Online") : "Offline")),
            h("div", { className: "cx-chips", role: "group", "aria-label": "How " + l.name + " is used" },
              h("button", { type: "button", className: "cx-chip" + (!drive ? " cx-chip-on" : ""), "aria-pressed": !drive, onClick: function () { setMode(l, "send"); } }, "Send this page"),
              h("button", { type: "button", className: "cx-chip" + (drive ? " cx-chip-on" : ""), "aria-pressed": drive, onClick: function () { setMode(l, "drive"); } }, "Agents use it")),
            h("div", { className: "cx-about" }, drive
              ? "Agents you tick can open the sites you share in the extension, in a window of their own, and read them. They click and type only where you allow it there, for as long as you choose."
              : "Agents cannot use this browser. When one needs a page, open it and press Send this page in the extension. They get the page's text and a picture of it."),
            h("div", { className: "cx-hint" }, drive ? "Who may use it" : "Who may read pages you send without picking a task"),
            h("div", { className: "cx-ticks" }, people.map(function (a) {
              return h("label", { key: a.id, className: "cx-tick" },
                h("input", { type: "checkbox", checked: l.agents.indexOf(a.id) !== -1, onChange: function () { toggle(l, a.id); } }), h("span", null, a.name));
            })),
            drive ? h("div", { className: "cx-hint" }, "Sites shared in the extension") : null,
            drive ? (l.sites.length ? h("div", { className: "cx-log" }, l.sites.map(function (x) {
              return h("div", { key: x.host, className: "cx-row" }, h("span", null, x.host), h("span", { className: "cx-why" }, x.now === "act" ? "look, click and type until " + new Date(x.until).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "look only"));
            })) : h("div", { className: "cx-dim" }, "None yet. Open a site in that Chrome, press the Agent OS icon and choose what agents may do there.")) : null,
            h("div", { className: "cx-acts" },
              h("button", { type: "button", className: "cx-btn cx-danger", onClick: function () {
                if (window.confirm("Remove " + l.name + "? The extension stops working at once and pages it sent are deleted. You can link it again later.")) act("/browser/" + l.id, { method: "DELETE" }, "Removed.");
              } }, "Remove")));
        })) : null,
        (d.pages || []).length ? h("div", { className: "cx-hint" }, "Pages you sent (kept 30 days)") : null,
        (d.pages || []).length ? h("div", { className: "cx-log" }, d.pages.slice(0, 15).map(function (x) {
          return h("div", { key: x.id, className: "cx-row" },
            h("span", { className: "cx-when" }, when(x.at)),
            h("span", null, x.title + " · " + x.host + (x.task ? " · for " + x.task : "")),
            h("button", { type: "button", className: "cx-btn cx-mini", onClick: function () { act("/browser/pages/" + x.id, { method: "DELETE" }, "Deleted."); } }, "Delete"));
        })) : null,
        (d.activity || []).length ? h("div", { className: "cx-hint" }, "What agents did in your browser") : null,
        (d.activity || []).length ? h("div", { className: "cx-log" }, d.activity.slice(0, 20).map(function (x, i) {
          return h("div", { key: i, className: "cx-row" + (x.ok ? "" : " cx-row-bad") },
            h("span", { className: "cx-when" }, when(x.at)),
            h("span", null, (x.who || "agent") + " · " + x.action + (x.host ? " · " + x.host : "") + " · " + x.browser),
            x.ok ? null : h("span", { className: "cx-why" }, x.note || (x.state === "expired" ? "no answer" : "refused")));
        })) : null);
    }

    function Connections() {
      var s;
      s = useState(null);  var d = s[0], setD = s[1];
      s = useState(null);  var err = s[0], setErr = s[1];
      s = useState(null);  var msg = s[0], setMsg = s[1];
      s = useState("");    var busy = s[0], setBusy = s[1];
      s = useState(null);  var open = s[0], setOpen = s[1];       // app id whose form is open
      s = useState({});    var f = s[0], setF = s[1];
      s = useState("write"); var access = s[0], setAccess = s[1];
      s = useState("all"); var cat = s[0], setCat = s[1];
      s = useState("");    var q = s[0], setQ = s[1];

      // Coming back from a sign-in, the server says once how it went.
      function load() { return api("/apps").then(function (x) { setD(x); setErr(x.error || null); if (x.message) setMsg(x.message); }).catch(function (e) { setErr(String(e.message || e)); }); }
      useEffect(function () { load(); }, []);

      function call(name, path, opts) {
        setBusy(name); setErr(null); setMsg(null);
        return api(path, opts).then(function (x) { setBusy(""); setD(x); if (x.message) setMsg(x.message); return x; })
          .catch(function (e) { setBusy(""); setErr(String(e.message || e)); return null; });
      }
      function startConnect(a) {
        setOpen(a.id); setF({}); setErr(null); setMsg(null);
        setAccess(a.read_only || !a.has_writes ? "read" : (a.access || "write"));
      }
      function signIn(a) {
        // Leaves this page for the provider's own sign-in; it sends the owner back here afterwards.
        setBusy("connect:" + a.id); setErr(null); setMsg(null);
        api("/apps/" + a.id + "/signin", { method: "POST", body: JSON.stringify({ fields: f, access: access }) })
          .then(function (x) { if (x && x.url) window.location.href = x.url; else setBusy(""); })
          .catch(function (e) { setBusy(""); setErr(String(e.message || e)); });
      }
      function copyText(t) { try { navigator.clipboard.writeText(t).then(function () { setMsg("Copied the redirect address."); }); } catch (e) {} }
      function submit(a) {
        call("connect:" + a.id, "/apps/" + a.id + "/connect", { method: "POST", body: JSON.stringify({ fields: f, access: access }) })
          .then(function (x) { if (x) { setOpen(null); setF({}); } });
      }

      if (!d && !err) return h("div", { className: "cx-wrap" }, h("div", { className: "cx-dim" }, "Loading connections…"));
      if (!d) return h("div", { className: "cx-wrap" }, h("div", { className: "cx-msg cx-bad" }, err));

      var apps = d.apps || [];
      var cats = ["all"].concat(apps.map(function (a) { return a.category; }).filter(function (c, i, l) { return l.indexOf(c) === i; }));
      var connected = apps.filter(function (a) { return a.connected; });
      var ql = q.trim().toLowerCase();
      var shown = apps.filter(function (a) {
        if (cat !== "all" && a.category !== cat) return false;
        return !ql || (a.label + " " + a.about + " " + a.category).toLowerCase().indexOf(ql) >= 0;
      });

      function form(a) {
        return h("div", { className: "cx-form" },
          h("ol", { className: "cx-steps" }, a.steps.map(function (t, i) { return h("li", { key: i }, t); })),
          a.oauth ? (a.redirect ? h("div", { className: "cx-field" },
            h("span", null, a.oauth === "microsoft" ? "Redirect address to add on the app in Microsoft Entra (platform: Web)" : "Redirect address to add in Google Cloud Console"),
            h("div", { className: "cx-redirect" },
              h("code", null, a.redirect),
              h("button", { type: "button", className: "cx-btn", onClick: function () { copyText(a.redirect); } }, "Copy")))
            : h("div", { className: "cx-msg cx-bad" }, "This server has no public dashboard address yet, which " + a.label + " needs to send you back here after you sign in.")) : null,
          a.fields.map(function (fl) {
            return h("label", { key: fl.key, className: "cx-field" },
              h("span", null, fl.label + (fl.optional ? " (optional)" : "")),
              h("input", { className: "cx-in", type: fl.secret ? "password" : "text", autoComplete: "off", spellCheck: false,
                placeholder: a.connected && fl.secret ? "Leave blank to keep the saved one" : (fl.placeholder || ""),
                value: f[fl.key] || "",
                onChange: function (e) { var n = Object.assign({}, f); n[fl.key] = e.target.value; setF(n); } }));
          }),
          a.oauth === "microsoft" ? h("label", { className: "cx-tick" },
            h("input", { type: "checkbox", checked: f.mail !== "no", onChange: function (e) { var n = Object.assign({}, f); n.mail = e.target.checked ? "yes" : "no"; setF(n); } }),
            h("span", null, "Include Outlook mail, so this account's mailbox can be added on the Mailboxes page. Untick if Microsoft refuses the sign-in because of the mail permissions; files and the calendar do not need it.")) : null,
          a.has_writes && !a.read_only ? h("fieldset", { className: "cx-access" },
            h("legend", null, "What agents may do"),
            h("label", null, h("input", { type: "radio", name: "acc-" + a.id, checked: access === "write", onChange: function () { setAccess("write"); } }),
              a.oauth ? " Read, create and add; other changes ask you first"
                : " Read and make changes (" + a.actions.filter(function (x) { return x.write; }).map(function (x) { return x.name.replace(/_/g, " "); }).join(", ") + ")"),
            h("label", null, h("input", { type: "radio", name: "acc-" + a.id, checked: access === "read", onChange: function () { setAccess("read"); } }),
              " Read only")) : h("div", { className: "cx-dim" }, "Agents can only read from " + a.label + "."),
          a.oauth ? h("div", { className: "cx-dim" }, "Creating a new file, uploading one, adding rows" + (a.oauth === "microsoft" ? "" : " or text") + ", and adding a calendar event with no guests happen straight away. Overwriting, renaming, moving, trashing, sharing, inviting guests, and changing or deleting an event each come to you for approval first. Email is never sent from here: " + (a.oauth === "microsoft" ? "an Outlook" : "a Gmail") + " mailbox is added on the Mailboxes page, where every email waits for your approval. " +
              "The sign-in is checked with " + a.label + " before it is saved and is stored encrypted on this box. You can withdraw it at any time here, or " +
              (a.oauth === "microsoft" ? "by deleting the client secret or the app in Microsoft Entra." : "at myaccount.google.com/connections."))
            : h("div", { className: "cx-dim" }, "The login is checked with " + a.label + " before it is saved, stored encrypted on this box, and never shown again. " +
            (d.n8n_connected ? "It is also saved in n8n so workflows can use it." : "Connect n8n on the Automations page to have it saved there too.")),
          h("div", { className: "cx-acts" },
            h("button", { type: "button", className: "cx-btn", onClick: function () { setOpen(null); setF({}); } }, "Cancel"),
            a.oauth ? h("button", { type: "button", className: "cx-btn cx-primary", disabled: busy === "connect:" + a.id || !a.redirect,
              onClick: function () { signIn(a); } }, busy === "connect:" + a.id ? (a.oauth === "microsoft" ? "Opening Microsoft…" : "Opening Google…") : (a.oauth === "microsoft" ? "Sign in with Microsoft" : "Sign in with Google"))
            : h("button", { type: "button", className: "cx-btn cx-primary", disabled: busy === "connect:" + a.id,
              onClick: function () { submit(a); } }, busy === "connect:" + a.id ? "Checking…" : (a.connected ? "Save" : "Connect"))));
      }

      function card(a) {
        var isOpen = open === a.id;
        return h("div", { key: a.id, className: "cx-card" + (a.connected ? " cx-on" : "") + (isOpen ? " cx-open" : "") },
          h("div", { className: "cx-top" },
            h("div", { className: "cx-logo", "aria-hidden": "true" }, initials(a.label)),
            h("div", { className: "cx-meta" },
              h("div", { className: "cx-name" }, a.label),
              h("div", { className: "cx-cat" }, a.category)),
            a.connected ? h("span", { className: "cx-badge" }, a.access === "read" ? "Connected · read only" : "Connected") : null),
          h("div", { className: "cx-about" }, a.about),
          a.connected ? h("div", { className: "cx-dim" }, "As " + (a.connected_as || "?") + " · last used " + when(a.last_used_at) +
            (a.in_n8n ? " · in n8n" : "")) : null,
          a.connected && a.n8n_note && !a.in_n8n ? h("div", { className: "cx-dim" }, a.n8n_note) : null,
          a.connected && a.granted ? h("div", { className: "cx-dim" },
            (a.granted.calendar ? "Calendar: on. Add it on the Bookings page to see it there too. " : (a.oauth === "microsoft" ? "Calendar: not granted at sign-in. " : "Calendar: left unticked at sign-in. ")) +
            (a.oauth === "microsoft"
              ? (a.granted.mail ? "Outlook mail: allowed. Add the mailbox on the Mailboxes page to use it." : "Outlook mail: not included in this sign-in.")
              : (a.granted.mail ? "Gmail: allowed. Add the mailbox on the Mailboxes page to use it." : "Gmail: left unticked at sign-in."))) : null,
          isOpen ? form(a) : h("div", { className: "cx-acts cx-left" },
            a.connected ? [
              h("button", { key: "t", type: "button", className: "cx-btn", disabled: busy === "test:" + a.id,
                onClick: function () { call("test:" + a.id, "/apps/" + a.id + "/test", { method: "POST" }); } }, busy === "test:" + a.id ? "Testing…" : "Test"),
              a.has_writes && !a.read_only ? h("button", { key: "a", type: "button", className: "cx-btn", disabled: busy === "acc:" + a.id,
                onClick: function () { call("acc:" + a.id, "/apps/" + a.id + "/access", { method: "POST", body: JSON.stringify({ access: a.access === "read" ? "write" : "read" }) }); } },
                a.access === "read" ? "Allow changes" : "Make read only") : null,
              h("button", { key: "e", type: "button", className: "cx-btn", onClick: function () { startConnect(a); } }, a.oauth ? "Sign in again" : "Change login"),
              h("button", { key: "x", type: "button", className: "cx-btn", disabled: busy === "rm:" + a.id,
                onClick: function () { if (window.confirm("Disconnect " + a.label + "? Agents and n8n lose access. Nothing changes in " + a.label + ".")) call("rm:" + a.id, "/apps/" + a.id, { method: "DELETE" }); } }, "Disconnect")
            ] : h("button", { type: "button", className: "cx-btn cx-primary", onClick: function () { startConnect(a); } }, "Connect")));
      }

      return h("div", { className: "cx-wrap" },
        h("div", { className: "cx-h1" }, "Connections"),
        h("div", { className: "cx-sub" }, "Connect a business app once and every agent, Chat and n8n can use it. " +
          connected.length + " of " + apps.length + " connected."),
        msg ? h("div", { className: "cx-msg cx-good", role: "status" }, msg) : null,
        err ? h("div", { className: "cx-msg cx-bad", role: "alert" }, err) : null,
        h(Vault),
        h(Browsers),
        h("div", { className: "cx-h2" }, "Business apps"),
        h("div", { className: "cx-bar" },
          h("input", { className: "cx-in cx-search", type: "search", placeholder: "Search apps", "aria-label": "Search apps", value: q,
            onChange: function (e) { setQ(e.target.value); } }),
          h("div", { className: "cx-chips", role: "group", "aria-label": "Filter by category" }, cats.map(function (c) {
            return h("button", { key: c, type: "button", className: "cx-chip" + (cat === c ? " cx-chip-on" : ""), "aria-pressed": cat === c,
              onClick: function () { setCat(c); } }, c === "all" ? "All" : c);
          }))),
        h("div", { className: "cx-grid" }, shown.map(card)),
        shown.length ? null : h("div", { className: "cx-dim" }, "No app matches."),
        h("div", { className: "cx-h2" }, "Coming with one-click sign-in"),
        h("div", { className: "cx-grid" }, (d.coming || []).map(function (c) {
          return h("div", { key: c.id, className: "cx-card cx-soon" },
            h("div", { className: "cx-top" },
              h("div", { className: "cx-logo", "aria-hidden": "true" }, initials(c.label)),
              h("div", { className: "cx-meta" }, h("div", { className: "cx-name" }, c.label), h("div", { className: "cx-cat" }, c.category)),
              h("span", { className: "cx-badge cx-badge-soon" }, "Coming")),
            h("div", { className: "cx-about" }, c.about),
            h("div", { className: "cx-dim" }, c.today));
        })),
        (d.activity || []).length ? h("div", { className: "cx-h2" }, "Recent use") : null,
        (d.activity || []).length ? h("div", { className: "cx-log" }, d.activity.slice(0, 25).map(function (x, i) {
          return h("div", { key: i, className: "cx-row" + (x.ok ? "" : " cx-row-bad") },
            h("span", { className: "cx-when" }, when(x.at)),
            h("span", null, (x.who || "agent") + " · " + x.app + " · " + x.action.replace(/_/g, " ") + (x.write ? " (change)" : "")),
            (x.ok && !x.note) ? null : h("span", { className: "cx-why" }, x.note || "failed"));
        })) : null);
    }
    try { PLUGINS.register("suburban-connections", Connections); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, "register failed", e); } catch (e2) {} }
  });
})();
