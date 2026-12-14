(function () {
  "use strict";
  var TAG = "[suburban-live]";
  function whenReady(cb, tries) {
    tries = tries || 0;
    var P = window.__HERMES_PLUGINS__, S = window.__HERMES_PLUGIN_SDK__;
    if (P && S && S.React) { cb(P, S); return; }
    if (tries > 200) { try { console.warn(TAG, "SDK not ready"); } catch (e) {} return; }
    setTimeout(function () { whenReady(cb, tries + 1); }, 50);
  }
  whenReady(function (PLUGINS, SDK) {
    var h = SDK.React.createElement, hooks = SDK.hooks || {}, useState = hooks.useState, useEffect = hooks.useEffect;
    var ACCENT = "#25c9ee", AMBER = "#ffbd38", FAINT = "#27405f";
    // The same droids as the Agents page (kept in step with plugins/suburban-agents).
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
      return h("span", { className: "lv-bot" + (props.big ? " lv-bot-big" : ""), "aria-hidden": "true",
        dangerouslySetInnerHTML: { __html: '<svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">' + art + "</svg>" } });
    }
    function api(path) {
      return fetch("/api/connectors" + path, { credentials: "same-origin" }).then(function (r) {
        return r.text().then(function (txt) {
          var j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch (e) {}
          if (!r.ok) throw new Error((j && (j.error || j.detail)) || "Could not load the live view.");
          return j;
        });
      });
    }
    function clock(iso) { try { return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } }
    function ago(iso) {
      var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
      return m < 1 ? "just now" : (m < 60 ? m + " min ago" : (m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"));
    }
    var STATE = { working: "Working", waiting: "Waiting on you", idle: "Idle", paused: "Paused", stuck: "Needs attention" };
    var q = function () { return location.search || ""; };

    function Live() {
      var s;
      s = useState(null); var d = s[0], setD = s[1];
      s = useState(null); var err = s[0], setErr = s[1];
      s = useState(null); var geo = s[0], setGeo = s[1];
      s = useState(0);    var tick = s[0], setTick = s[1];

      useEffect(function () {
        var alive = true;
        // Paint the last picture this browser saw straight away, then replace it with the fresh one.
        try { var kept = JSON.parse(window.sessionStorage.getItem("sct-live") || "null"); if (kept && kept.ok) setD(kept); } catch (e) {}
        function load() { api("/live").then(function (x) { if (!alive) return; setD(x); setErr(null);
            try { if (x && x.ok) window.sessionStorage.setItem("sct-live", JSON.stringify(x)); } catch (e) {} })
          .catch(function (e) { if (alive) setErr(String(e.message || e)); }); }
        load();
        var t = setInterval(function () { if (!document.hidden) load(); }, 8000);
        return function () { alive = false; clearInterval(t); };
      }, []);

      // Lines are drawn from where the cards really are, so they follow any screen size.
      useEffect(function () {
        var stage = document.getElementById("lv-stage");
        if (!stage || !d || !d.ok) return;
        function measure() {
          var S = stage.getBoundingClientRect();
          var narrow = getComputedStyle(stage).gridTemplateColumns.trim().split(/\s+/).length < 3;
          function box(sel) { var el = stage.querySelector(sel); if (!el) return null; var r = el.getBoundingClientRect();
            return { l: r.left - S.left, t: r.top - S.top, r: r.right - S.left, b: r.bottom - S.top, cx: r.left - S.left + r.width / 2, cy: r.top - S.top + r.height / 2 }; }
          var hub = box("[data-lv='hub']"); if (!hub) { setGeo(null); return; }
          if (narrow) {
            // Phones and narrow windows: the cards are stacked, so one short route per busy agent.
            // It drops from the lead down the middle, turns in the gap above the card, and enters it.
            var hx = S.width / 2, routes = [];
            (d.agents || []).forEach(function (a, i) {
              if (a.id === d.lead_id || (a.state !== "working" && a.state !== "waiting")) return;
              var b = box("[data-lv-agent='" + a.id + "']"); if (!b) return;
              var gy = (b.t - 7).toFixed(1), pts = [[hx, hub.b], [hx, gy], [b.cx, gy], [b.cx, b.t]];
              if (a.state === "waiting") pts.reverse();          // amber runs back up toward you
              routes.push({ c: a.state === "waiting" ? AMBER : ACCENT, dur: 2.2 + (i % 3) * 0.4,
                d: "M" + pts.map(function (p) { return (+p[0]).toFixed(1) + "," + (+p[1]).toFixed(1); }).join(" L") });
            });
            setGeo({ w: S.width, h: S.height, lit: routes, faint: [], one: true });
            return;
          }
          function curve(ax, ay, bx, by) { var dx = Math.max(40, Math.abs(bx - ax) / 2); return "M" + ax.toFixed(1) + "," + ay.toFixed(1) + " C" + (ax + dx).toFixed(1) + "," + ay.toFixed(1) + " " + (bx - dx).toFixed(1) + "," + by.toFixed(1) + " " + bx.toFixed(1) + "," + by.toFixed(1); }
          var lit = [], faint = [];
          var you = box("[data-lv='you']"), auto = box("[data-lv='auto']"), need = box("[data-lv='need']");
          if (you) (d.inbound ? lit : faint).push({ d: curve(you.r, you.cy, hub.l, hub.cy), c: ACCENT, dur: 2.4 });
          if (auto) ((d.automations || {}).recent ? lit : faint).push({ d: curve(auto.r, auto.cy, hub.l, hub.cy), c: ACCENT, dur: 3.2 });
          (d.agents || []).forEach(function (a, i) {
            if (a.id === d.lead_id) return;
            var b = box("[data-lv-agent='" + a.id + "']"); if (!b) return;
            var p = curve(hub.r, hub.cy, b.cx, b.cy);
            if (a.state === "working") lit.push({ d: p, c: ACCENT, dur: 2.6 + (i % 4) * 0.35 });
            else faint.push({ d: p });
            if (a.state === "waiting" && need) {
              var drop = S.height - 14;
              lit.push({ c: AMBER, dur: 4.4, d: "M" + b.cx.toFixed(1) + "," + b.b.toFixed(1) + " C" + b.cx.toFixed(1) + "," + drop.toFixed(1) + " " + (need.r + 180).toFixed(1) + "," + drop.toFixed(1) + " " + need.r.toFixed(1) + "," + need.cy.toFixed(1) });
            }
          });
          setGeo({ w: S.width, h: S.height, lit: lit, faint: faint });
        }
        var raf = requestAnimationFrame(measure);
        var ro = window.ResizeObserver ? new ResizeObserver(function () { measure(); }) : null;
        if (ro) ro.observe(stage);
        window.addEventListener("resize", measure);
        return function () { cancelAnimationFrame(raf); if (ro) ro.disconnect(); window.removeEventListener("resize", measure); };
      }, [d]);
      useEffect(function () { var t = setInterval(function () { setTick(function (n) { return n + 1; }); }, 30000); return function () { clearInterval(t); }; }, []);

      if (!d && !err) return h("div", { className: "lv-wrap" }, h("div", { className: "lv-dim" }, "Loading…"));
      if (!d) return h("div", { className: "lv-wrap" }, h("div", { className: "lv-note" }, err));
      if (!d.ok) return h("div", { className: "lv-wrap" }, h("h1", { className: "lv-h1" }, "Live"),
        h("div", { className: "lv-note" }, (d.note || "Nothing to show yet.") + " ", h("a", { className: "lv-link", href: "/orchestration" + q() }, "Open Orchestration")));

      var agents = d.agents || [], lead = null, team = [];
      agents.forEach(function (a) { if (a.id === d.lead_id) lead = a; else team.push(a); });
      var midnight = new Date(); midnight.setHours(0, 0, 0, 0);
      var today = (d.done_times || []).filter(function (t) { return new Date(t) >= midnight; }).length;
      var working = d.counts.working, need = d.needs || { count: 0 };
      var dots = [];
      if (geo) geo.lit.forEach(function (p, i) { (geo.one ? [0] : [0, 0.5]).forEach(function (k) {
        dots.push(h("div", { key: i + ":" + k, className: "lv-dot", style: { offsetPath: "path('" + p.d + "')", background: p.c, boxShadow: "0 0 10px " + p.c,
          animationDuration: p.dur + "s", animationDelay: "-" + (p.dur * k + i * 0.3).toFixed(2) + "s" } })); }); });

      function card(a) {
        var cls = "lv-agent lv-" + a.state;
        return h("a", { key: a.id, className: cls, "data-lv-agent": a.id, href: "/tasks" + q(), title: "Open Tasks" },
          a.state === "working" || a.state === "waiting" ? h("span", { className: "lv-ring", "aria-hidden": "true" }) : null,
          h("div", { className: "lv-who" }, h(Droid, { agent: a }),
            h("div", { className: "lv-id" }, h("div", { className: "lv-name" }, a.name), h("div", { className: "lv-role" }, a.title || a.role))),
          h("div", { className: "lv-task" }, a.task || (a.state === "idle" ? "Nothing assigned" : (a.state === "paused" ? "Paused" : "Stopped with an error"))),
          h("div", { className: "lv-state" }, STATE[a.state] || a.state));
      }

      return h("div", { className: "lv-wrap" },
        h("div", { className: "lv-top" },
          h("div", { className: "lv-title" }, h("h1", { className: "lv-h1" }, "Live"), h("span", { className: "lv-dim" }, "Your team, right now")),
          h("div", { className: "lv-counts" },
            h("span", null, h("b", { className: "lv-c-acc" }, working), working === 1 ? " agent working" : " agents working"),
            h("span", { title: need.checked === false ? "The team board could not be read just now, so there may be more." : null },
              h("b", { className: need.count ? "lv-c-warn" : "" }, need.count + (need.checked === false ? "+" : "")), " waiting on you"),
            h("span", null, h("b", null, d.done_times ? today : "—"), " done today"))),
        err ? h("div", { className: "lv-note" }, "Showing the last picture; the latest refresh failed.")
          : d.age > 90 ? h("div", { className: "lv-note" }, "The picture of your team is " + Math.round(d.age / 60) + " min old; the team board is slow to answer. The count waiting on you is current.") : null,
        h("div", { id: "lv-stage", className: "lv-stage" },
          geo ? h("svg", { className: "lv-lines", width: geo.w, height: geo.h, "aria-hidden": "true" },
            geo.faint.map(function (p, i) { return h("path", { key: "f" + i, d: p.d, fill: "none", stroke: FAINT, strokeWidth: 1 }); }),
            geo.lit.map(function (p, i) { return h("g", { key: "l" + i },
              h("path", { d: p.d, fill: "none", stroke: p.c, strokeWidth: 5, opacity: 0.1 }),
              h("path", { d: p.d, fill: "none", stroke: p.c, strokeWidth: 1.2, opacity: 0.55 }),
              h("path", { className: "lv-flow", d: p.d, fill: "none", stroke: p.c, strokeWidth: 2 })); })) : null,
          dots,
          h("div", { className: "lv-left" },
            h("a", { className: "lv-src", "data-lv": "you", href: "/chat" + q() },
              h("div", { className: "lv-lab" }, "You"),
              h("div", { className: "lv-src-text" }, d.inbound ? "New: " + d.inbound.title : "Ask in Chat or add a task, and it shows up here."),
              h("div", { className: "lv-dim" }, d.inbound ? ago(d.inbound.at) : "Open Chat")),
            d.automations ? h("a", { className: "lv-src", "data-lv": "auto", href: "/automations" + q() },
              h("div", { className: "lv-lab" }, "Automations"),
              h("div", { className: "lv-src-text" }, d.automations.active + (d.automations.active === 1 ? " workflow is on" : " workflows are on")),
              h("div", { className: "lv-dim" }, d.automations.last_run ? "Last one ran " + ago(d.automations.last_run) : "None has run yet")) : null,
            need.count ? h("a", { className: "lv-src lv-need", "data-lv": "need", href: "/tasks" + q() },
              h("div", { className: "lv-lab lv-c-warn" }, "Needs you · " + need.count),
              h("div", { className: "lv-src-text" }, need.first ? (need.first.agent ? need.first.agent + ": " : "") + need.first.text : "Something is waiting for your answer."),
              h("span", { className: "lv-btn" }, "Answer in Tasks")) : null),
          h("div", { className: "lv-mid" },
            lead ? h("a", { className: "lv-hub" + (working ? " lv-hub-on" : ""), "data-lv": "hub", href: "/team" + q() },
              h("span", { className: "lv-orbit", "aria-hidden": "true" }),
              h(Droid, { agent: lead, big: true }),
              h("div", { className: "lv-hub-name" }, lead.name),
              h("div", { className: "lv-hub-line" }, lead.state === "working" ? "Working" : (working ? working + (working === 1 ? " job" : " jobs") + " in progress" : "All quiet")))
              : h("div", { className: "lv-hub", "data-lv": "hub" }, h("div", { className: "lv-hub-name" }, "Your team"),
                  h("div", { className: "lv-hub-line" }, working ? working + " in progress" : "All quiet"))),
          h("div", { className: "lv-team" }, team.length ? team.map(card) : h("div", { className: "lv-dim" }, "No other agents yet."))),
        h("div", { className: "lv-log" },
          h("div", { className: "lv-lab" }, "Just happened"),
          (d.events || []).length ? d.events.map(function (e, i) { return h("div", { key: i, className: "lv-ev" }, h("span", { className: "lv-ev-at" }, clock(e.at)), h("span", null, e.text)); })
            : h("div", { className: "lv-dim" }, "Nothing has happened in the last little while.")));
    }
    try { PLUGINS.register("suburban-live", Live); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, "register failed", e); } catch (e2) {} }
  });
})();
