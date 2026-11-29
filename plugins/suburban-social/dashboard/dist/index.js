(function () {
  "use strict";
  var TAG = "[suburban-social]";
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
      try { return new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
      catch (e) { return ""; }
    }
    // A date-and-time box works in this computer's own time; send it with its offset.
    function toIso(local) { if (!local) return ""; var d = new Date(local); return isNaN(d) ? "" : d.toISOString(); }
    function toLocal(iso) {
      if (!iso) return ""; var d = new Date(iso); if (isNaN(d)) return "";
      function p(n) { return (n < 10 ? "0" : "") + n; }
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
    }
    var PLAT = { facebook: "Facebook", instagram: "Instagram", "instagram-standalone": "Instagram", x: "X", linkedin: "LinkedIn", "linkedin-page": "LinkedIn page",
      reddit: "Reddit", discord: "Discord", youtube: "YouTube", tiktok: "TikTok", threads: "Threads", pinterest: "Pinterest", bluesky: "Bluesky", mastodon: "Mastodon" };
    function plat(id) { return PLAT[id] || id; }
    var STATUS = { scheduled: "Scheduled", sent: "Sent", declined: "Declined", sending: "Sending" };

    function Social() {
      var s;
      s = useState(null);  var d = s[0], setD = s[1];
      s = useState(null);  var err = s[0], setErr = s[1];
      s = useState(null);  var msg = s[0], setMsg = s[1];
      s = useState("");    var busy = s[0], setBusy = s[1];
      s = useState("");    var key = s[0], setKey = s[1];
      s = useState(null);  var addr = s[0], setAddr = s[1];
      s = useState(null);  var open = s[0], setOpen = s[1];      // platform being set up
      s = useState({});    var pk = s[0], setPk = s[1];
      s = useState(null);  var edit = s[0], setEdit = s[1];      // {id, text, when}
      s = useState(null);  var draft = s[0], setDraft = s[1];    // new post: {text, accounts:{}, when}
      s = useState(false); var setupOpen = s[0], setSetupOpen = s[1];

      function load(quiet) { return api("/social").then(function (x) { setD(x); if (!quiet) setErr(null); }).catch(function (e) { if (!quiet) setErr(String(e.message || e)); }); }
      useEffect(function () { load(); }, []);
      var waitingHost = d && (d.applying || d.state === "starting" || (!d.running && d.state === "running"));
      useEffect(function () {
        if (!waitingHost) return;
        var t = setInterval(function () { load(true); }, 10000);
        return function () { clearInterval(t); };
      }, [waitingHost]);

      function call(name, path, body, method) {
        setBusy(name); setErr(null); setMsg(null);
        return api(path, { method: method || "POST", body: body === undefined ? undefined : JSON.stringify(body) })
          .then(function (x) { setBusy(""); if (x.platforms) setD(x); if (x.message) setMsg(x.message); return x; })
          .catch(function (e) { setBusy(""); setErr(String(e.message || e)); return null; });
      }
      function connect(provider) {
        call("con:" + provider, "/social/connect", { provider: provider }).then(function (x) {
          if (x && x.url) { window.open(x.url, "_blank", "noopener"); setMsg("Finish signing in on the page that opened, then come back here and press Refresh."); } });
      }

      if (!d && !err) return h("div", { className: "sx-wrap" }, h("div", { className: "sx-dim" }, "Loading…"));
      if (!d) return h("div", { className: "sx-wrap" }, h("div", { className: "sx-msg sx-bad" }, err));

      var ready = d.linked && d.accounts.length > 0;
      var showSetup = !ready || setupOpen;
      var https = /^https:/.test(d.public_url || "");

      function step(n, title, done, body) {
        return h("div", { className: "sx-step" + (done ? " sx-done" : "") },
          h("div", { className: "sx-step-h" }, h("span", { className: "sx-num", "aria-hidden": "true" }, done ? "✓" : n), h("span", null, title)),
          h("div", { className: "sx-step-b" }, body));
      }
      function platformCard(p) {
        var isOpen = open === p.id;
        return h("div", { key: p.id, className: "sx-plat" },
          h("div", { className: "sx-row" },
            h("div", { className: "sx-grow" }, h("div", { className: "sx-name" }, p.label, p.saved ? h("span", { className: "sx-badge sx-ok" }, "Keys saved") : null),
              p.note ? h("div", { className: "sx-dim" }, p.note) : null),
            h("div", { className: "sx-acts" },
              p.saved && d.linked ? p.redirects.map(function (r) { var prov = r.split("/").pop();
                return h("button", { key: prov, type: "button", className: "sx-btn sx-primary", disabled: busy === "con:" + prov, onClick: function () { connect(prov); } }, "Connect " + plat(prov)); }) : null,
              h("button", { type: "button", className: "sx-btn", "aria-expanded": isOpen, onClick: function () { setOpen(isOpen ? null : p.id); setPk({}); } }, isOpen ? "Close" : (p.saved ? "Change keys" : "Set up")))),
          isOpen ? h("div", { className: "sx-form" },
            h("ol", { className: "sx-ol" },
              h("li", null, "Create a developer app at ", h("a", { className: "sx-link", href: p.portal, target: "_blank", rel: "noopener noreferrer" }, p.portal.replace(/^https:\/\//, "")),
                ". The click-by-click steps are in ", h("a", { className: "sx-link", href: p.guide, target: "_blank", rel: "noopener noreferrer" }, "this guide"), "."),
              h("li", null, "Where it asks for a redirect or callback address, enter:",
                p.redirects.length ? p.redirects.map(function (r) { return h("code", { key: r, className: "sx-code" }, r); })
                  : h("span", { className: "sx-dim" }, " (set the address in step 1 first)")),
              h("li", null, "Copy the app's keys into the boxes below and save.")),
            p.keys.map(function (k) { return h("label", { key: k[0], className: "sx-field" }, h("span", null, k[1]),
              h("input", { className: "sx-in", type: "password", autoComplete: "off", spellCheck: false, value: pk[k[0]] || "",
                onChange: function (e) { var n = Object.assign({}, pk); n[k[0]] = e.target.value; setPk(n); } })); }),
            h("div", { className: "sx-acts" }, h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "plat" || d.applying,
              onClick: function () { call("plat", "/social/platform", { id: p.id, keys: pk }).then(function (x) { if (x) { setOpen(null); setPk({}); } }); } }, busy === "plat" ? "Saving…" : "Save keys"))) : null);
      }
      function draftCard(x) {
        var ed = edit && edit.id === x.id;
        return h("div", { key: x.id, className: "sx-card" },
          h("div", { className: "sx-row" },
            h("div", { className: "sx-chips" }, x.accounts.map(function (a) { return h("span", { key: a.id, className: "sx-chip" }, plat(a.platform) + " · " + a.name); })),
            h("span", { className: "sx-dim" }, x.run_at ? "For " + when(x.run_at) : "Posts when you approve")),
          ed ? h("textarea", { className: "sx-in sx-text", rows: 5, "aria-label": "Post text", value: edit.text, onChange: function (e) { setEdit(Object.assign({}, edit, { text: e.target.value })); } })
             : h("div", { className: "sx-post" }, x.text),
          ed ? h("label", { className: "sx-field" }, h("span", null, "Publish at (leave empty to post when approved)"),
            h("input", { className: "sx-in sx-when", type: "datetime-local", value: edit.when, onChange: function (e) { setEdit(Object.assign({}, edit, { when: e.target.value })); } })) : null,
          x.image_url ? h("a", { className: "sx-link", href: x.image_url, target: "_blank", rel: "noopener noreferrer" }, "View the picture") : null,
          h("div", { className: "sx-dim" }, (x.agent === "You" ? "Written by you" : "From " + x.agent) + (x.why ? " · " + x.why : "")),
          x.result ? h("div", { className: "sx-msg sx-bad" }, "Last try: " + x.result) : null,
          h("div", { className: "sx-acts sx-left" },
            h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "ok:" + x.id, onClick: function () {
              call("ok:" + x.id, "/social/drafts/" + x.id + "/approve", ed ? { text: edit.text, when: toIso(edit.when) } : {}).then(function (r) { if (r) setEdit(null); }); } },
              busy === "ok:" + x.id ? "Sending…" : (ed ? "Save and approve" : "Approve")),
            ed ? h("button", { type: "button", className: "sx-btn", onClick: function () { setEdit(null); } }, "Cancel")
               : h("button", { type: "button", className: "sx-btn", onClick: function () { setEdit({ id: x.id, text: x.text, when: toLocal(x.run_at) }); } }, "Edit"),
            h("button", { type: "button", className: "sx-btn", disabled: busy === "no:" + x.id, onClick: function () { call("no:" + x.id, "/social/drafts/" + x.id + "/decline"); } }, "Decline")));
      }

      return h("div", { className: "sx-wrap" },
        h("div", { className: "sx-top" },
          h("div", null, h("div", { className: "sx-h1" }, "Social"),
            h("div", { className: "sx-sub" }, "Your accounts, the posts waiting for your approval, and what went out. Nothing is published until you approve it.")),
          h("div", { className: "sx-acts" },
            h("button", { type: "button", className: "sx-btn", onClick: function () { load(); } }, "Refresh"),
            ready ? h("button", { type: "button", className: "sx-btn", onClick: function () { setSetupOpen(!setupOpen); } }, setupOpen ? "Hide setup" : "Setup") : null,
            d.public_url && d.running ? h("a", { className: "sx-btn", href: d.public_url, target: "_blank", rel: "noopener noreferrer" }, "Open the posting calendar") : null)),
        msg ? h("div", { className: "sx-msg sx-good", role: "status" }, msg) : null,
        err ? h("div", { className: "sx-msg sx-bad", role: "alert" }, err) : null,
        d.error ? h("div", { className: "sx-msg sx-bad" }, d.error) : null,
        !d.running ? h("div", { className: "sx-msg" }, d.state_note || "Social posting is not running on this server yet. It starts with the next update.") : null,
        d.applying ? h("div", { className: "sx-msg" }, "Applying your last change on the server. This takes a minute or two.") : null,
        !d.applying && d.apply && !d.apply.ok ? h("div", { className: "sx-msg sx-bad" }, d.apply.message) : null,

        showSetup ? h("div", { className: "sx-card" },
          h("div", { className: "sx-name" }, "Set up social posting"),
          step(1, "Give it a web address", https, h("div", { className: "sx-col" },
            h("div", { className: "sx-dim" }, "Facebook, LinkedIn and most platforms only send you back to an https address. Point a hostname at this server's social service (on a Cloudflare tunnel: http://social:4007), then save it here."),
            h("div", { className: "sx-row" },
              h("input", { className: "sx-in sx-grow", type: "text", spellCheck: false, "aria-label": "Social posting address", placeholder: "https://social.example.com",
                value: addr === null ? (d.public_url || "") : addr, onChange: function (e) { setAddr(e.target.value); } }),
              h("button", { type: "button", className: "sx-btn", disabled: busy === "addr" || d.applying || addr === null || addr === d.public_url,
                onClick: function () { call("addr", "/social/address", { url: addr.trim().replace(/\/+$/, "") }).then(function (x) { if (x) setAddr(null); }); } }, "Save address")))),
          step(2, "Create your login", d.linked, h("div", { className: "sx-col" },
            h("div", { className: "sx-dim" }, "Open the posting service and create the one account that will own your social channels. Then close sign-ups so nobody else can make one."),
            h("div", { className: "sx-acts sx-left" },
              d.public_url ? h("a", { className: "sx-btn sx-primary", href: d.public_url, target: "_blank", rel: "noopener noreferrer" }, "Open it") : null,
              h("button", { type: "button", className: "sx-btn", disabled: busy === "lock" || d.applying, onClick: function () { call("lock", "/social/lock"); } }, "Close new sign-ups")))),
          step(3, "Link it to Agent OS", d.linked, d.linked
            ? h("div", { className: "sx-row" }, h("span", { className: "sx-dim sx-grow" }, "Linked" + (d.org ? " to " + d.org : "") + "."),
                h("button", { type: "button", className: "sx-btn", disabled: busy === "unlink", onClick: function () { call("unlink", "/social/link", undefined, "DELETE"); } }, "Unlink"))
            : h("div", { className: "sx-col" },
                h("div", { className: "sx-dim" }, "In the posting service, open Settings, then Developers, then Public API, and copy the key."),
                h("div", { className: "sx-row" },
                  h("input", { className: "sx-in sx-grow", type: "password", autoComplete: "off", spellCheck: false, "aria-label": "Posting service API key", value: key, onChange: function (e) { setKey(e.target.value); } }),
                  h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "link" || !key.trim() || !d.running,
                    onClick: function () { call("link", "/social/link", { api_key: key }).then(function (x) { if (x) setKey(""); }); } }, busy === "link" ? "Checking…" : "Link")))),
          step(4, "Add your platforms", d.accounts.length > 0, h("div", { className: "sx-col" },
            h("div", { className: "sx-dim" }, "Each platform needs its own free developer app, set up once. Save its keys here, then connect your account."),
            d.platforms.map(platformCard)))) : null,

        d.linked ? h("div", { className: "sx-h2" }, "Accounts (" + d.accounts.length + ")") : null,
        d.linked ? (d.accounts.length ? h("div", { className: "sx-chips" }, d.accounts.map(function (a) {
            return h("span", { key: a.id, className: "sx-chip sx-chip-lg" + (a.disabled ? " sx-chip-bad" : "") }, plat(a.platform) + " · " + a.name + (a.disabled ? " · needs reconnecting" : "")); }))
          : h("div", { className: "sx-dim" }, "No account is connected yet. Add a platform in step 4.")) : null,

        ready ? h("div", { className: "sx-row" },
          h("div", { className: "sx-h2 sx-grow" }, "Waiting for you (" + d.drafts.length + ")"),
          draft ? null : h("button", { type: "button", className: "sx-btn", onClick: function () { setDraft({ text: "", accounts: {}, when: "" }); } }, "Write a post")) : null,
        draft ? h("div", { className: "sx-card" },
          h("textarea", { className: "sx-in sx-text", rows: 4, "aria-label": "Post text", placeholder: "What do you want to say?", value: draft.text, onChange: function (e) { setDraft(Object.assign({}, draft, { text: e.target.value })); } }),
          h("fieldset", { className: "sx-pick" }, h("legend", null, "Post to"), d.accounts.filter(function (a) { return !a.disabled; }).map(function (a) {
            return h("label", { key: a.id }, h("input", { type: "checkbox", checked: !!draft.accounts[a.id], onChange: function (e) {
              var n = Object.assign({}, draft.accounts); n[a.id] = e.target.checked; setDraft(Object.assign({}, draft, { accounts: n })); } }), " " + plat(a.platform) + " · " + a.name); })),
          h("label", { className: "sx-field" }, h("span", null, "Publish at (leave empty to post when approved)"),
            h("input", { className: "sx-in sx-when", type: "datetime-local", value: draft.when, onChange: function (e) { setDraft(Object.assign({}, draft, { when: e.target.value })); } })),
          h("div", { className: "sx-acts" }, h("button", { type: "button", className: "sx-btn", onClick: function () { setDraft(null); } }, "Cancel"),
            h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "new" || !draft.text.trim(), onClick: function () {
              call("new", "/social/drafts", { text: draft.text, when: toIso(draft.when), accounts: Object.keys(draft.accounts).filter(function (k) { return draft.accounts[k]; }) })
                .then(function (x) { if (x) setDraft(null); }); } }, "Add to drafts"))) : null,
        ready ? (d.drafts.length ? d.drafts.map(draftCard)
          : (draft ? null : h("div", { className: "sx-dim" }, "Nothing is waiting. Ask your social media agent for this week's posts, or write one yourself."))) : null,

        d.recent.length ? h("div", { className: "sx-h2" }, "Recently decided") : null,
        d.recent.length ? h("div", { className: "sx-list" }, d.recent.map(function (x) {
          return h("div", { key: x.id, className: "sx-item" },
            h("div", { className: "sx-row" }, h("span", { className: "sx-badge sx-b-" + x.status }, STATUS[x.status] || x.status),
              h("span", { className: "sx-dim" }, x.accounts.map(function (a) { return plat(a.platform); }).join(", ") + " · " + (x.result || "") + (x.decided_at ? " · " + when(x.decided_at) : ""))),
            h("div", { className: "sx-post sx-clip" }, x.text)); })) : null);
    }
    try { PLUGINS.register("suburban-social", Social); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, "register failed", e); } catch (e2) {} }
  });
})();
