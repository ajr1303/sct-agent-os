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
    var STATUS = { scheduled: "Scheduled", sent: "Sent", declined: "Declined", sending: "Sending", queued: "Checking it went out", cancelled: "Cancelled" };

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
      var d = droidFor(props.agent || {});
      var art = (DROIDS[d.kind] || DROIDS.tinker).replace(/@C@/g, d.color).replace(/@K@/g, DROID_INK);
      return h("span", { className: "sx-bot" + (props.big ? " sx-bot-big" : ""), "aria-hidden": "true",
        dangerouslySetInnerHTML: { __html: '<svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">' + art + "</svg>" } });
    }
    // ---- The agent that looks after social media: a droid that wanders along the top of the
    // page and says what is going on. It stands still for anyone who asked for less motion.
    var CALM = false;
    try { CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    function Stage(props) {
      var s;
      s = useState({ x: 6, flip: false }); var pos = s[0], setPos = s[1];
      s = useState(0); var tick = s[0], setTick = s[1];
      s = useState(""); var text = s[0], setText = s[1];
      s = useState([]); var media = s[0], setMedia = s[1];      // [{id, name}] attached for this request
      s = useState(""); var upErr = s[0], setUpErr = s[1];
      s = useState(0);  var upping = s[0], setUpping = s[1];
      function addMedia(e) {
        var list = Array.prototype.slice.call(e.target.files || []); e.target.value = "";
        setUpErr("");
        list.slice(0, 10 - media.length).forEach(function (f) {
          if (!/^image\/(png|jpeg|gif|webp)$|^video\/mp4$/.test(f.type)) { setUpErr("Attach PNG, JPG, GIF or WebP pictures, or MP4 video."); return; }
          setUpping(function (n) { return n + 1; });
          fetch("/api/connectors/chat/files?name=" + encodeURIComponent(f.name), { method: "POST", credentials: "same-origin",
            headers: { "Content-Type": "application/octet-stream" }, body: f })
            .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.detail || "That file could not be added."); return j; }); })
            .then(function (j) { setMedia(function (m) { return m.concat([{ id: j.id, name: f.name }]); }); })
            .catch(function (er) { setUpErr(String(er.message || er)); })
            .then(function () { setUpping(function (n) { return n - 1; }); });
        });
      }
      useEffect(function () {
        if (CALM) return;
        var t = setInterval(function () {
          setPos(function (p) { var nx = 4 + Math.round(Math.random() * 88); if (Math.abs(nx - p.x) < 14) nx = p.x < 50 ? p.x + 30 : p.x - 30; return { x: nx, flip: nx < p.x }; });
        }, 5200);
        return function () { clearInterval(t); };
      }, []);
      useEffect(function () { var t = setInterval(function () { setTick(function (n) { return n + 1; }); }, 6500); return function () { clearInterval(t); }; }, []);
      var who = props.agent || { name: "Your agent", role: "general" };
      var lines = props.lines && props.lines.length ? props.lines : ["Tell me what you would like posted."];
      var line = props.say || lines[tick % lines.length];
      var right = pos.x > 52;
      function send() { var t = text.trim(); if (t.length < 4 || props.busy || upping) return;
        props.onAsk(t, media.map(function (m) { return m.id; })).then(function (ok) { if (ok) { setText(""); setMedia([]); } }); }
      return h("section", { className: "sx-stage" + (props.cheer ? " sx-cheer" : ""), "aria-label": who.name + ", your social media agent" },
        h("div", { className: "sx-track" },
          h("div", { className: "sx-rover", style: { left: pos.x + "%" } },
            h("div", { className: "sx-hop" + (pos.flip ? " sx-flip" : "") }, h(Droid, { agent: who, big: true })),
            h("div", { className: "sx-bubble" + (right ? " sx-bubble-l" : ""), role: "status", "aria-live": "polite" },
              h("span", { className: "sx-bubble-n" }, who.name), line))),
        h("div", { className: "sx-say sx-only-sm", "aria-hidden": "true" }, h("span", { className: "sx-bubble-n" }, who.name), line),
        h("form", { className: "sx-ask", onSubmit: function (e) { e.preventDefault(); send(); } },
          h("input", { className: "sx-in sx-grow", type: "text", maxLength: 2000, "aria-label": "Tell " + who.name + " what to post", value: text,
            placeholder: "Tell " + who.name + " what to post. For example: three posts about our holiday hours", onChange: function (e) { setText(e.target.value); } }),
          h("label", { className: "sx-btn sx-file" }, upping ? "Adding…" : "Add media",
            h("input", { type: "file", multiple: true, accept: "image/png,image/jpeg,image/gif,image/webp,video/mp4", disabled: !!upping || media.length >= 10,
              "aria-label": "Add pictures or video for " + who.name + " to use", onChange: addMedia })),
          h("button", { type: "submit", className: "sx-btn sx-primary", disabled: props.busy || !!upping || text.trim().length < 4 }, props.busy ? "Sending…" : "Send")),
        media.length || upErr ? h("div", { className: "sx-chips" },
          media.map(function (m) { return h("span", { key: m.id, className: "sx-chip sx-chip-x" },
            /\.mp4$/i.test(m.name) ? null : h("img", { className: "sx-thumb", src: "/api/connectors/chat/files/" + m.id, alt: "" }), m.name,
            h("button", { type: "button", className: "sx-x", "aria-label": "Remove " + m.name, onClick: function () { setMedia(media.filter(function (y) { return y.id !== m.id; })); } }, "×")); }),
          upErr ? h("span", { className: "sx-dim", role: "alert" }, upErr) : null) : null);
    }
    function dayKey(dt) { return dt.getFullYear() + "-" + (dt.getMonth() + 1) + "-" + dt.getDate(); }
    function clock(iso) { try { return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } }
    function num(n) { if (n === null || n === undefined) return "—"; return Math.abs(n) >= 10000 ? (n / 1000).toFixed(1) + "k" : String(Math.round(n * 10) / 10); }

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
      s = useState(null);  var draft = s[0], setDraft = s[1];    // new post: {text, accounts:{}, when, image}
      s = useState(false); var setupOpen = s[0], setSetupOpen = s[1];
      s = useState("next"); var tab = s[0], setTab = s[1];       // calendar: next | sent
      s = useState(null);  var day = s[0], setDay = s[1];        // a day picked on the calendar
      s = useState(null);  var sure = s[0], setSure = s[1];      // an action waiting for a second press
      s = useState(null);  var acct = s[0], setAcct = s[1];      // account whose panel is open
      s = useState(null);  var res = s[0], setRes = s[1];        // {id, days, metrics} | {id, error}
      s = useState(null);  var places = s[0], setPlaces = s[1];  // {id, word, places, current} | {id, error}
      s = useState("");    var say = s[0], setSay = s[1];
      s = useState(false); var cheer = s[0], setCheer = s[1];

      function load(quiet) { return api("/social").then(function (x) { setD(x); if (!quiet) setErr(null); }).catch(function (e) { if (!quiet) setErr(String(e.message || e)); }); }
      useEffect(function () { load(); }, []);
      var waitingHost = d && (d.applying || d.state === "starting" || (!d.running && d.state === "running"));
      useEffect(function () {
        var t = setInterval(function () { if (!document.hidden) load(true); }, waitingHost ? 10000 : 60000);
        return function () { clearInterval(t); };
      }, [waitingHost]);
      function speak(t, happy) { setSay(t); if (happy) setCheer(true); setTimeout(function () { setSay(""); setCheer(false); }, 9000); }

      function call(name, path, body, method) {
        setBusy(name); setErr(null); setMsg(null);
        return api(path, { method: method || "POST", body: body === undefined ? undefined : JSON.stringify(body) })
          .then(function (x) { setBusy(""); setSure(null); if (x.platforms) setD(x); if (x.message) setMsg(x.message); return x; })
          .catch(function (e) { setBusy(""); setErr(String(e.message || e)); return null; });
      }
      function connect(provider) {
        call("con:" + provider, "/social/connect", { provider: provider }).then(function (x) {
          if (x && x.url) { window.open(x.url, "_blank", "noopener"); setMsg("Finish signing in on the page that opened, then come back here and press Refresh."); } });
      }
      function results(id, days) {
        setRes({ id: id, loading: true });
        api("/social/results/" + encodeURIComponent(id) + "?days=" + days).then(function (x) { setRes({ id: id, days: x.days, metrics: x.metrics }); })
          .catch(function (e) { setRes({ id: id, error: String(e.message || e) }); });
      }
      function loadPlaces(id) {
        setPlaces({ id: id, loading: true });
        api("/social/accounts/" + encodeURIComponent(id) + "/places").then(function (x) { setPlaces(Object.assign({ id: id }, x)); })
          .catch(function (e) { setPlaces({ id: id, error: String(e.message || e) }); });
      }
      function pickFile(e) {
        var files = Array.prototype.slice.call(e.target.files || []); e.target.value = "";
        if (!files.length) return;
        var have = (draft && draft.images ? draft.images.length : 0);
        if (have + files.length > 10) { setErr("A post can carry up to 10 pictures. Add " + Math.max(0, 10 - have) + " or fewer."); return; }
        var big = files.filter(function (f) { return f.size > 25 * 1024 * 1024; })[0];
        if (big) { setErr(big.name + " is larger than 25 MB."); return; }
        setBusy("up"); setErr(null);
        // One after another, so the pictures stay in the order they were chosen (a carousel's order).
        var chain = Promise.resolve();
        files.forEach(function (f) {
          chain = chain.then(function () {
            return fetch("/api/connectors/social/upload", { method: "POST", credentials: "same-origin", headers: { "Content-Type": f.type || "application/octet-stream", "X-Filename": f.name.replace(/[^A-Za-z0-9._-]/g, "_") }, body: f })
              .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(f.name + ": " + (j.detail || "could not be added.")); return j; }); })
              .then(function (j) { setDraft(function (x) { return x ? Object.assign({}, x, { images: (x.images || []).concat([j]) }) : x; }); });
          });
        });
        chain.then(function () { setBusy(""); }).catch(function (er) { setBusy(""); setErr(String(er.message || er)); });
      }
      // A second press confirms; no pop-up boxes.
      function confirmBtn(id, label, sureLabel, run, cls) {
        var on = sure === id;
        return h("button", { type: "button", className: "sx-btn" + (on ? " sx-danger" : "") + (cls ? " " + cls : ""), disabled: busy === id,
          onClick: function () { if (on) run(); else { setSure(id); setTimeout(function () { setSure(function (v) { return v === id ? null : v; }); }, 6000); } } }, on ? sureLabel : label);
      }

      if (!d && !err) return h("div", { className: "sx-wrap" }, h("div", { className: "sx-dim" }, "Loading…"));
      if (!d) return h("div", { className: "sx-wrap" }, h("div", { className: "sx-msg sx-bad" }, err));

      var ready = d.linked && d.accounts.length > 0;
      var away = !!d.unreachable;                 // a key is saved but the posting service did not answer: not the same as "not linked"
      var showSetup = (!ready && !away) || setupOpen;
      var https = /^https:/.test(d.public_url || "");
      var cal = d.calendar || [];
      var upcoming = cal.filter(function (c) { return c.state === "scheduled"; });
      var went = cal.filter(function (c) { return c.state !== "scheduled"; }).reverse();
      var who = d.agent || { name: "Your agent", role: "general" };
      var changes = d.changes || [];

      var lines = [];
      if (away) lines.push("I cannot reach the posting service right now, so I cannot show your accounts or schedule. Anything waiting for your approval is still listed below.");
      else if (!d.running) lines.push("Social posting is still starting on this server.");
      else if (!d.linked) lines.push("Finish the setup below and I can start posting for you.");
      else if (!d.accounts.length) lines.push("Connect your first account below and I will get to work.");
      else {
        if (changes.length) lines.push("I would like to make a change. It needs your approval: " + changes[0].summary + ".");
        if (d.drafts.length) lines.push(d.drafts.length === 1 ? "I wrote a post. It is waiting for your approval." : "I have " + d.drafts.length + " posts waiting for your approval.");
        if (upcoming.length) lines.push("Next one goes out " + when(upcoming[0].at) + " on " + plat(upcoming[0].platform) + ".");
        var bad = d.accounts.filter(function (a) { return a.disabled; });
        if (bad.length) lines.push(bad[0].name + " needs reconnecting before I can post there.");
        if (!d.drafts.length && !upcoming.length) lines.push("Nothing is lined up. Tell me what you would like posted.");
        lines.push("Nothing goes out until you approve it.");
      }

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
      function fact(label, body) { return h("div", { className: "sx-fact" }, h("span", { className: "sx-fact-l" }, label), h("div", { className: "sx-fact-b" }, body)); }
      function draftCard(x) {
        var ed = edit && edit.id === x.id, mine = x.agent === "You";
        return h("article", { key: x.id, className: "sx-card sx-draft" },
          h("div", { className: "sx-draft-h" },
            mine ? h("span", { className: "sx-you", "aria-hidden": "true" }, "You") : h(Droid, { agent: Object.assign({}, who, { name: x.agent }), big: true }),
            h("div", null, h("div", { className: "sx-name" }, mine ? "Your post" : x.agent), h("div", { className: "sx-wait" }, "Waiting for your approval"))),
          ed ? h("textarea", { className: "sx-in sx-text", rows: 5, "aria-label": "Post text", value: edit.text, onChange: function (e) { setEdit(Object.assign({}, edit, { text: e.target.value })); } })
             : h("div", { className: "sx-post" }, x.text),
          (x.image_views || []).length ? h("div", { className: "sx-pics" }, x.image_views.map(function (v, i) {
            if (/#video$|\.mp4$/i.test(v)) return h("video", { key: v + i, className: "sx-pic sx-vid", controls: true, preload: "metadata", playsInline: true,
              src: v.replace(/#video$/, ""), "aria-label": "Video " + (i + 1) + " of " + x.image_views.length + " on this post" });
            return h("a", { key: v + i, href: v, target: "_blank", rel: "noopener noreferrer" },
              h("img", { className: "sx-pic", src: v, alt: "Picture " + (i + 1) + " of " + x.image_views.length + " on this post", loading: "lazy",
                onError: function (e) { e.target.replaceWith(document.createTextNode("Picture " + (i + 1) + " could not be loaded. ")); } })); })) : null,
          h("div", { className: "sx-facts" },
            fact("For", ed ? (function () {
                // Every connected account, ticked if the post goes to it. One that cannot take this post says why.
                var hasVideo = !!x.video_wait || (x.image_views || []).some(function (v) { return /#video$|\.mp4($|[?#])/i.test(v); });
                var on = {}; x.accounts.forEach(function (a) { on[a.id] = a; });
                var all = d.accounts.filter(function (a) { return !a.disabled || on[a.id]; });
                x.accounts.forEach(function (a) { if (!all.some(function (y) { return y.id === a.id; })) all.push(a); });
                return h("fieldset", { className: "sx-pick sx-pick-edit" }, h("legend", { className: "sx-sr" }, "Post to"), all.map(function (a) {
                  var why = a.platform === "youtube" && !hasVideo ? "YouTube takes video only"
                    : !on[a.id] && (a.platform === "reddit" || a.platform === "discord" || a.platform === "slack" || a.platform === "pinterest") ? "needs a new draft to choose where it goes" : "";
                  var blocked = !!why && !edit.accounts[a.id];
                  return h("label", { key: a.id, className: blocked ? "sx-pick-off" : "" },
                    h("input", { type: "checkbox", checked: !!edit.accounts[a.id], disabled: blocked, onChange: function (e) {
                      var n = Object.assign({}, edit.accounts); n[a.id] = e.target.checked; setEdit(Object.assign({}, edit, { accounts: n })); } }),
                    " " + plat(a.platform) + " · " + a.name + (on[a.id] && on[a.id].where ? " · " + on[a.id].where : ""),
                    why ? h("span", { className: "sx-pick-why" }, " (" + why + (edit.accounts[a.id] ? ": untick it" : "") + ")") : null); }));
              })()
              : h("div", { className: "sx-chips" }, x.accounts.map(function (a) { return h("span", { key: a.id, className: "sx-chip", title: a.name }, plat(a.platform) + (a.where ? " · " + a.where : "")); }))),
            fact("Goes out", ed ? h("input", { className: "sx-in sx-when", type: "datetime-local", "aria-label": "Publish at. Leave empty to post when approved.", value: edit.when, onChange: function (e) { setEdit(Object.assign({}, edit, { when: e.target.value })); } })
              : (x.run_at ? when(x.run_at) : "As soon as you approve")),
            x.why ? fact("Why", x.why) : null),
          x.result ? h("div", { className: "sx-msg sx-bad" }, "Last try: " + x.result) : null,
          x.video_wait ? h("div", { className: "sx-msg", role: "status" }, x.video_wait) : null,
          h("div", { className: "sx-acts sx-left" },
            h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "ok:" + x.id || !!x.video_wait, title: x.video_wait ? "Waiting for the video" : undefined, onClick: function () {
              call("ok:" + x.id, "/social/drafts/" + x.id + "/approve", ed ? { text: edit.text, when: toIso(edit.when), accounts: picked(edit) } : {}).then(function (r) { if (r) { setEdit(null); speak(r.message || "Done.", true);
                // The platform answers a little later; look again so a refusal shows up here.
                [15000, 45000, 120000].forEach(function (ms) { setTimeout(function () { load(true); }, ms); }); } }); } },
              busy === "ok:" + x.id ? "Sending…" : (ed ? "Save and approve" : "Approve")),
            ed ? h("button", { type: "button", className: "sx-btn", disabled: busy === "ed:" + x.id, onClick: function () {
                   call("ed:" + x.id, "/social/drafts/" + x.id + "/edit", { text: edit.text, when: toIso(edit.when), accounts: picked(edit) }).then(function (r) { if (r) { setEdit(null); speak(r.message || "Saved.", true); } }); } },
                   busy === "ed:" + x.id ? "Saving…" : "Save changes") : null,
            ed ? h("button", { type: "button", className: "sx-btn", onClick: function () { setEdit(null); } }, "Cancel")
               : h("button", { type: "button", className: "sx-btn", onClick: function () { var acc = {}; x.accounts.forEach(function (a) { acc[a.id] = true; });
                   setEdit({ id: x.id, text: x.text, when: toLocal(x.run_at), accounts: acc }); } }, "Edit first"),
            h("button", { type: "button", className: "sx-btn", disabled: busy === "no:" + x.id, onClick: function () { call("no:" + x.id, "/social/drafts/" + x.id + "/decline"); } }, "Decline")));
      }
      function picked(e) { return Object.keys(e.accounts || {}).filter(function (k) { return e.accounts[k]; }); }
      function changeCard(c) {
        return h("article", { key: "c" + c.id, className: "sx-card sx-draft" },
          h("div", { className: "sx-draft-h" }, h(Droid, { agent: Object.assign({}, who, { name: c.agent }), big: true }),
            h("div", null, h("div", { className: "sx-name" }, c.agent), h("div", { className: "sx-wait" }, "Wants to make a change. Waiting for your approval"))),
          h("div", { className: "sx-post" }, c.summary),
          c.why ? h("div", { className: "sx-facts" }, fact("Why", c.why)) : null,
          c.result ? h("div", { className: "sx-msg sx-bad" }, "Last try: " + c.result) : null,
          h("div", { className: "sx-acts sx-left" },
            h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "cok:" + c.id, onClick: function () {
              call("cok:" + c.id, "/social/changes/" + c.id + "/approve").then(function (r) { if (r) speak(r.message || "Done.", true); }); } }, busy === "cok:" + c.id ? "Working…" : "Approve"),
            h("button", { type: "button", className: "sx-btn", disabled: busy === "cno:" + c.id, onClick: function () { call("cno:" + c.id, "/social/changes/" + c.id + "/decline"); } }, "Decline")));
      }
      function accountCard(a) {
        var isOpen = acct === a.id, r = res && res.id === a.id ? res : null;
        var pl = places && places.id === a.id ? places : null;
        return h("div", { key: a.id, className: "sx-acct" + (a.disabled ? " sx-acct-bad" : "") },
          h("div", { className: "sx-row" },
            h("div", { className: "sx-grow" }, h("div", { className: "sx-name" }, a.name), h("div", { className: "sx-dim" }, plat(a.platform) + (a.handle ? " · @" + a.handle : "") + (a.disabled ? " · needs reconnecting" : "")
              + (a.pick ? (a.place ? " · posts go to " + a.place : " · choose a " + a.pick + " before posting") : ""))),
            h("div", { className: "sx-acts" },
              a.disabled ? h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "con:" + a.platform, onClick: function () { connect(a.platform); } }, "Reconnect") : null,
              a.pick ? h("button", { type: "button", className: "sx-btn" + (a.place ? "" : " sx-primary"), "aria-expanded": pl !== null,
                onClick: function () { if (pl) setPlaces(null); else loadPlaces(a.id); } }, pl ? "Close" : "Posts go to") : null,
              h("button", { type: "button", className: "sx-btn", "aria-expanded": isOpen, onClick: function () { if (isOpen) setAcct(null); else { setAcct(a.id); results(a.id, 30); } } }, isOpen ? "Close" : "Results"),
              confirmBtn("rm:" + a.id, "Remove", "Press again to remove", function () { call("rm:" + a.id, "/social/accounts/" + encodeURIComponent(a.id), undefined, "DELETE"); }))),
          pl ? h("div", { className: "sx-form" },
            pl.loading ? h("div", { className: "sx-dim" }, "Loading…")
            : pl.error ? h("div", { className: "sx-dim" }, pl.error)
            : !pl.places.length ? h("div", { className: "sx-dim" }, "The platform returned no " + pl.word + "s. Check that the app or bot has been added there, then try again.")
            : h("fieldset", { className: "sx-pick" }, h("legend", null, "Which " + pl.word + " should posts go to?"),
                pl.places.map(function (x) { return h("label", { key: x.id }, h("input", { type: "radio", name: "pl-" + a.id, checked: pl.current === x.id, disabled: busy === "pl:" + a.id,
                  onChange: function () { call("pl:" + a.id, "/social/accounts/" + encodeURIComponent(a.id) + "/place", { id: x.id }).then(function (r2) { if (r2) setPlaces(null); }); } }), " " + x.name); }))) : null,
          isOpen ? h("div", { className: "sx-form" },
            !r || r.loading ? h("div", { className: "sx-dim" }, "Loading results…")
            : r.error ? h("div", { className: "sx-dim" }, "This platform did not return results: " + r.error)
            : (r.metrics.length ? h("div", { className: "sx-stats" }, r.metrics.map(function (m) {
                var up = m.change !== null && m.change !== undefined && m.change >= 0;
                return h("div", { key: m.label, className: "sx-stat" }, h("div", { className: "sx-stat-n" }, num(m.total)), h("div", { className: "sx-dim" }, m.label),
                  m.change !== null && m.change !== undefined ? h("div", { className: "sx-stat-c " + (up ? "sx-up" : "sx-down") }, (up ? "▲ " : "▼ ") + Math.abs(Math.round(m.change * 10) / 10) + "%") : null); }))
              : h("div", { className: "sx-dim" }, "No results yet. They appear a day or two after the first post.")),
            r && !r.loading && !r.error ? h("div", { className: "sx-acts sx-left" },
              h("span", { className: "sx-dim" }, "Last " + r.days + " days"),
              h("button", { type: "button", className: "sx-btn", onClick: function () { results(a.id, r.days === 30 ? 7 : 30); } }, r.days === 30 ? "Show 7 days" : "Show 30 days")) : null) : null);
      }
      function postRow(c) {
        return h("div", { key: c.id, className: "sx-item" },
          h("div", { className: "sx-row" },
            h("span", { className: "sx-grow sx-dim" }, h("span", { className: "sx-badge sx-b-" + c.state }, c.state === "scheduled" ? "Scheduled" : (c.state === "error" ? "Failed" : (c.state === "sending" ? "Sending" : "Sent"))),
              " " + (c.at ? when(c.at) : "") + " · " + plat(c.platform) + (c.account ? " · " + c.account : "")),
            h("div", { className: "sx-acts" },
              c.url ? h("a", { className: "sx-btn", href: c.url, target: "_blank", rel: "noopener noreferrer" }, "View post") : null,
              c.state === "scheduled" ? h("button", { type: "button", className: "sx-btn", disabled: busy === "mv:" + c.id, onClick: function () { call("mv:" + c.id, "/social/posts/" + encodeURIComponent(c.id) + "/cancel?back=1"); } }, "Change") : null,
              c.state === "scheduled" ? confirmBtn("del:" + c.id, "Cancel post", "Press again to cancel", function () { call("del:" + c.id, "/social/posts/" + encodeURIComponent(c.id) + "/cancel"); }) : null)),
          h("div", { className: "sx-post sx-clip" }, c.text));
      }
      function calendar() {
        var start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
        var by = {}; cal.forEach(function (c) { if (!c.at) return; var k = dayKey(new Date(c.at)); (by[k] = by[k] || []).push(c); });
        var today = dayKey(new Date()), cells = [];
        for (var i = 0; i < 28; i++) {
          (function (dt) {
            var k = dayKey(dt), list = by[k] || [], on = day === k;
            cells.push(h("button", { key: k, type: "button", className: "sx-day" + (k === today ? " sx-today" : "") + (on ? " sx-day-on" : "") + (list.length ? "" : " sx-day-empty"),
              "aria-pressed": on, "aria-label": dt.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) + ", " + list.length + (list.length === 1 ? " post" : " posts"),
              onClick: function () { setDay(on ? null : k); } },
              h("span", { className: "sx-day-n" }, dt.getDate() === 1 || i === 0 ? dt.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : dt.getDate()),
              list.slice(0, 3).map(function (c) { return h("span", { key: c.id, className: "sx-dot sx-dot-" + c.state }, clock(c.at) + " " + plat(c.platform)); }),
              list.length > 3 ? h("span", { className: "sx-dim" }, "+" + (list.length - 3) + " more") : null));
          })(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
        }
        var shown = day ? (by[day] || []) : (tab === "next" ? upcoming : went);
        return h("div", { className: "sx-col" },
          h("div", { className: "sx-row" },
            h("div", { className: "sx-h2 sx-grow" }, "Calendar"),
            h("div", { className: "sx-acts", role: "group", "aria-label": "Which posts to list" },
              h("button", { type: "button", className: "sx-btn" + (!day && tab === "next" ? " sx-on" : ""), "aria-pressed": !day && tab === "next", onClick: function () { setDay(null); setTab("next"); } }, "Coming up (" + upcoming.length + ")"),
              h("button", { type: "button", className: "sx-btn" + (!day && tab === "sent" ? " sx-on" : ""), "aria-pressed": !day && tab === "sent", onClick: function () { setDay(null); setTab("sent"); } }, "Went out (" + went.length + ")"))),
          h("div", { className: "sx-cal" },
            ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (w) { return h("div", { key: w, className: "sx-dow", "aria-hidden": "true" }, w); }), cells),
          shown.length ? h("div", { className: "sx-list" }, shown.map(postRow))
            : h("div", { className: "sx-dim" }, day ? "Nothing on that day." : (tab === "next" ? "Nothing is scheduled. Approved posts with a time appear here." : "Nothing has gone out in the last two weeks.")));
      }

      return h("div", { className: "sx-wrap" },
        h("div", { className: "sx-top" },
          h("div", null, h("div", { className: "sx-h1" }, "Social"),
            h("div", { className: "sx-sub" }, "Your accounts, the posts waiting for your approval, the calendar and the results. Nothing is published until you approve it.")),
          h("div", { className: "sx-acts" },
            h("button", { type: "button", className: "sx-btn", onClick: function () { load(); } }, "Refresh"),
            ready ? h("button", { type: "button", className: "sx-btn", onClick: function () { setSetupOpen(!setupOpen); } }, setupOpen ? "Hide setup" : "Setup") : null)),
        h(Stage, { agent: who, lines: lines, say: say, cheer: cheer, busy: busy === "ask",
          onAsk: function (t, files) { return call("ask", "/social/ask", { text: t, files: files || [] }).then(function (x) { if (x) { speak(x.message || "I have it."); setMsg(null); } return !!x; }); } }),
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
            h("div", { className: "sx-dim" }, "Once only: open the posting service and create the one account that will own your social channels. Then close sign-ups so nobody else can make one. After setup, everything is done from this page."),
            h("div", { className: "sx-acts sx-left" },
              d.public_url ? h("a", { className: "sx-btn" + (d.linked ? "" : " sx-primary"), href: d.public_url, target: "_blank", rel: "noopener noreferrer" }, "Open the posting service") : null,
              h("button", { type: "button", className: "sx-btn", disabled: busy === "lock" || d.applying, onClick: function () { call("lock", "/social/lock"); } }, "Close new sign-ups")))),
          step(3, "Link it to Agent OS", d.linked, d.linked
            ? h("div", { className: "sx-row" }, h("span", { className: "sx-dim sx-grow" }, "Linked" + (d.org ? " to " + d.org : "") + "."),
                confirmBtn("unlink", "Unlink", "Press again to unlink", function () { call("unlink", "/social/link", undefined, "DELETE"); }))
            : h("div", { className: "sx-col" },
                h("div", { className: "sx-dim" }, "In the posting service, open Settings, then Developers, then Public API, and copy the key."),
                h("div", { className: "sx-row" },
                  h("input", { className: "sx-in sx-grow", type: "password", autoComplete: "off", spellCheck: false, "aria-label": "Posting service API key", value: key, onChange: function (e) { setKey(e.target.value); } }),
                  h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "link" || !key.trim() || !d.running,
                    onClick: function () { call("link", "/social/link", { api_key: key }).then(function (x) { if (x) setKey(""); }); } }, busy === "link" ? "Checking…" : "Link")))),
          step(4, "Add your platforms", d.accounts.length > 0, h("div", { className: "sx-col" },
            h("div", { className: "sx-dim" }, "Each platform needs its own free developer app, set up once. Save its keys here, then connect your account."),
            d.platforms.map(platformCard)))) : null,

        ready ? h("div", { className: "sx-row" },
          h("div", { className: "sx-h2 sx-grow" }, "Waiting for you (" + (d.drafts.length + changes.length) + ")"),
          draft ? null : h("button", { type: "button", className: "sx-btn", onClick: function () { setDraft({ text: "", accounts: {}, when: "", images: [] }); } }, "Write a post")) : null,
        draft ? h("div", { className: "sx-card" },
          h("textarea", { className: "sx-in sx-text", rows: 4, "aria-label": "Post text", placeholder: "What do you want to say?", value: draft.text, onChange: function (e) { setDraft(Object.assign({}, draft, { text: e.target.value })); } }),
          h("fieldset", { className: "sx-pick" }, h("legend", null, "Post to"), d.accounts.filter(function (a) { return !a.disabled; }).map(function (a) {
            return h("label", { key: a.id }, h("input", { type: "checkbox", checked: !!draft.accounts[a.id], onChange: function (e) {
              var n = Object.assign({}, draft.accounts); n[a.id] = e.target.checked; setDraft(Object.assign({}, draft, { accounts: n })); } }), " " + plat(a.platform) + " · " + a.name); })),
          h("label", { className: "sx-field" }, h("span", null, "Publish at (leave empty to post when approved)"),
            h("input", { className: "sx-in sx-when", type: "datetime-local", value: draft.when, onChange: function (e) { setDraft(Object.assign({}, draft, { when: e.target.value })); } })),
          h("div", { className: "sx-row" },
            h("div", { className: "sx-grow sx-col" },
              (draft.images || []).length ? h("div", { className: "sx-chips" }, draft.images.map(function (m, i) {
                return h("span", { key: m.path, className: "sx-chip sx-chip-x" }, (i + 1) + ". ",
                  /\.mp4$/i.test(m.name) ? null : h("img", { className: "sx-thumb", src: m.path, alt: "" }), m.name,
                  h("button", { type: "button", className: "sx-x", "aria-label": "Remove " + m.name, onClick: function () {
                    setDraft(Object.assign({}, draft, { images: draft.images.filter(function (y) { return y.path !== m.path; }) })); } }, "×")); })) : null,
              h("div", { className: "sx-acts sx-left" },
                (draft.images || []).length < 10 ? h("label", { className: "sx-btn sx-file" }, busy === "up" ? "Adding…" : ((draft.images || []).length ? "Add more" : "Add pictures or video"),
                  h("input", { type: "file", multiple: true, accept: "image/png,image/jpeg,image/gif,image/webp,video/mp4", disabled: busy === "up", onChange: pickFile })) : null,
                (draft.images || []).length > 1 ? h("span", { className: "sx-dim" }, "They post in this order, as a carousel where the platform has one.") : null)),
            h("div", { className: "sx-acts" }, h("button", { type: "button", className: "sx-btn", onClick: function () { setDraft(null); } }, "Cancel"),
              h("button", { type: "button", className: "sx-btn sx-primary", disabled: busy === "new" || busy === "up" || !draft.text.trim(), onClick: function () {
                call("new", "/social/drafts", { text: draft.text, when: toIso(draft.when), images: (draft.images || []).map(function (m) { return { id: m.id, path: m.path }; }),
                  accounts: Object.keys(draft.accounts).filter(function (k) { return draft.accounts[k]; }) }).then(function (x) { if (x) setDraft(null); }); } }, "Add to drafts")))) : null,
        d.linked || away ? changes.map(changeCard) : null,
        away && !ready && d.drafts.length ? d.drafts.map(draftCard) : null,
        ready ? (d.drafts.length || changes.length ? d.drafts.map(draftCard)
          : (draft ? null : h("div", { className: "sx-dim" }, "Nothing is waiting. Tell " + who.name + " what you would like posted, or write one yourself."))) : null,

        d.linked ? calendar() : null,

        d.linked ? h("div", { className: "sx-row" }, h("div", { className: "sx-h2 sx-grow" }, "Accounts (" + d.accounts.length + ")"),
          ready && !setupOpen ? h("button", { type: "button", className: "sx-btn", onClick: function () { setSetupOpen(true); } }, "Add an account") : null) : null,
        d.linked ? (d.accounts.length ? h("div", { className: "sx-col" }, d.accounts.map(accountCard))
          : h("div", { className: "sx-dim" }, "No account is connected yet. Add a platform in step 4.")) : null,

        d.linked && d.meta ? h("div", { className: "sx-acct" + (d.meta.error ? " sx-acct-bad" : "") },
          h("div", { className: "sx-row" },
            h("div", { className: "sx-grow" }, h("div", { className: "sx-name" }, "Facebook and Instagram: reading and replies"),
              h("div", { className: "sx-dim" }, d.meta.pages.length
                ? "Connected: " + d.meta.pages.map(function (p) { return p.name + (p.instagram ? " and @" + p.instagram : ""); }).join(", ") + ". " + who.name + " can read past posts and comments, and propose replies for your approval."
                : "Lets " + who.name + " read what is already on your Page and Instagram, and propose replies to comments. Nothing is posted without your approval.")),
            h("div", { className: "sx-acts" },
              h("button", { type: "button", className: "sx-btn" + (d.meta.pages.length ? "" : " sx-primary"), disabled: busy === "meta" || !d.meta.ready,
                onClick: function () { call("meta", "/social/meta/connect").then(function (x) { if (x && x.url) window.location.href = x.url; }); } }, d.meta.pages.length ? "Connect again" : "Connect"),
              d.meta.pages.length ? confirmBtn("metaoff", "Disconnect", "Press again to disconnect", function () { call("metaoff", "/social/meta", undefined, "DELETE"); }) : null)),
          d.meta.error ? h("div", { className: "sx-msg sx-bad" }, d.meta.error) : null,
          d.meta.pages.length && d.meta.auto ? h("div", { className: "sx-row" },
            h("div", { className: "sx-grow sx-dim" }, d.meta.auto.on
              ? "Checking for new comments a few times a day. " + who.name + " drafts replies and each one waits here for your approval." + (d.meta.auto.note ? " Last check had a problem: " + d.meta.auto.note : "")
              : "New comments are only read when you ask. Turn this on to have " + who.name + " draft replies as comments come in; nothing is posted without your approval."),
            h("button", { type: "button", className: "sx-btn" + (d.meta.auto.on ? "" : " sx-primary"), "aria-pressed": !!d.meta.auto.on, disabled: busy === "auto",
              onClick: function () { call("auto", "/social/comments/auto", { on: !d.meta.auto.on }); } }, d.meta.auto.on ? "Turn off" : "Draft replies automatically")) : null,
          !d.meta.pages.length ? h("div", { className: "sx-dim" }, !d.meta.ready
            ? "Save the Facebook app keys in Setup first, then update Agent OS."
            : h("span", null, "Before you press Connect, in your Meta app add this address under Facebook Login, Settings, Valid OAuth Redirect URIs: ",
                h("code", { className: "sx-code" }, d.meta.redirect), " and make sure the app has these permissions: " + d.meta.scopes.join(", ") + ".")) : null) : null,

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
