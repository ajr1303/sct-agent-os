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
    var useState = hooks.useState, useEffect = hooks.useEffect, useRef = hooks.useRef;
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


    // ---- Team chart ------------------------------------------------------------------
    // The whole team on one canvas: it opens fitted to the space, and you can drag it,
    // zoom it, fold a manager's team away, open any agent, and take it full screen.
    // Positions are worked out here (not by CSS) so the chart has a known size to fit and zoom.
    var NW = 188, NH = 66, HG = 18, VG = 40, SI = 30, SG = 10, MINK = 0.15, MAXK = 2.2;
    var ST = { running: ["so-st-run", "Working"], active: ["so-st-ok", "Ready"], idle: ["so-st-ok", "Ready"],
               paused: ["so-st-off", "Paused"], error: ["so-st-warn", "Needs attention"],
               pending_approval: ["so-st-warn", "Awaiting approval"] };
    var ROLES = [["general", "General"], ["ceo", "CEO"], ["cto", "CTO"], ["cmo", "CMO"], ["cfo", "CFO"], ["security", "Security"], ["engineer", "Engineer"], ["designer", "Designer"], ["pm", "PM"], ["qa", "QA"], ["devops", "DevOps"], ["researcher", "Researcher"]];
    function stOf(a) { return a.down ? ["so-st-warn", "Not working"] : (ST[String(a.status || "").toLowerCase()] || ["so-st-off", a.status || "Unknown"]); }
    function roleLabel(a) {
      if (a.title) return a.title;
      for (var i = 0; i < ROLES.length; i++) if (ROLES[i][0] === a.role) return ROLES[i][1];
      return a.role || "Agent";
    }
    function clampK(k) { return Math.max(MINK, Math.min(MAXK, k)); }
    function ago(iso) {
      var t = Date.parse(iso || ""); if (!t) return "";
      var m = Math.max(0, Math.round((Date.now() - t) / 60000));
      if (m < 1) return "just now"; if (m < 60) return m + " min ago";
      var hr = Math.round(m / 60); if (hr < 48) return hr + " h ago";
      return Math.round(hr / 24) + " days ago";
    }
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
      return h("span", { className: "so-bot" + (props.big ? " so-bot-lg" : "") + (state === "paused" ? " so-bot-off" : ""), "aria-hidden": "true",
        dangerouslySetInnerHTML: { __html: '<svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">' + art + "</svg>" } });
    }

    // Where every card and line goes. A manager whose people have no reports of their own gets
    // them stacked in a column underneath (two columns past six), which keeps a big team narrow
    // enough to see whole. Managers of managers spread sideways as usual.
    function chartLayout(list, closed, narrow) {
      var by = {}, kids = {}, roots = [], seen = {}, nodes = [], lines = [], total = {}, counted = {};
      list.forEach(function (a) { by[a.id] = a; });
      list.forEach(function (a) {
        var p = a.reports_to;
        if (p && by[p] && p !== a.id) (kids[p] = kids[p] || []).push(a); else roots.push(a);
      });
      function byName(x, y) { return String(x.name).localeCompare(String(y.name)); }
      function hasKids(a) { return (kids[a.id] || []).length > 0; }
      function count(a) {
        if (counted[a.id]) return 0;            // guard against a reporting loop
        counted[a.id] = 1; var n = 0;
        (kids[a.id] || []).forEach(function (c) { if (!counted[c.id]) n += 1 + count(c); });
        total[a.id] = n; return n;
      }
      function leafCol(ch, own) {
        // own: the manager's own card sits on top. Without it, this is a column hanging off a wider row.
        var two = ch.length > 6, rows = two ? Math.ceil(ch.length / 2) : ch.length;
        var w = two ? NW * 2 + SI : NW + SI, top = own ? NH + 18 : 0;
        return { w: w, h: top + rows * (NH + SG) - SG, ax: two ? w / 2 : (own ? NW / 2 : SI / 2), top: top, two: two,
          put: function (x, y) {
            var sx = two ? x + w / 2 : x + SI / 2, lastY = y;
            ch.forEach(function (c, i) {
              var r = two ? Math.floor(i / 2) : i, cy = y + top + r * (NH + SG);
              var cx = two ? (i % 2 ? x + NW + SI : x) : x + SI, my = cy + NH / 2;
              nodes.push({ a: c, x: cx, y: cy, kids: false, n: 0, closed: false });
              lines.push("M" + sx + " " + my + "H" + (two ? (i % 2 ? cx : cx + NW) : cx));
              if (my > lastY) lastY = my;
            });
            lines.push("M" + sx + " " + (own ? y + NH : y) + "V" + lastY);
          } };
      }
      // Narrow screens: one indented list, manager first and their people under them. It is as
      // wide as a card and a few indents, so it reads at full size on a phone and scrolls down.
      function tall(a) {
        seen[a.id] = 1;
        var me = { a: a, x: 0, y: 0, kids: hasKids(a), n: total[a.id] || 0, closed: !!closed[a.id] };
        var ch = closed[a.id] ? [] : (kids[a.id] || []).filter(function (c) { return !seen[c.id]; });
        if (closed[a.id]) (function hide(x) { (kids[x.id] || []).forEach(function (c) { if (!seen[c.id]) { seen[c.id] = 1; hide(c); } }); })(a);
        ch.forEach(function (c) { seen[c.id] = 1; });
        ch.sort(function (x, y) { return (hasKids(x) ? 1 : 0) - (hasKids(y) ? 1 : 0) || byName(x, y); });
        var subs = ch.map(tall), w = NW, ht = NH;
        subs.forEach(function (s2) { w = Math.max(w, SI + s2.w); ht += SG + s2.h; });
        return { w: w, h: ht, ax: NW / 2, put: function (x, y) {
          me.x = x; me.y = y; nodes.push(me);
          var cy = y + NH + SG, sx = x + SI / 2, lastY = y + NH;
          subs.forEach(function (s2) {
            lastY = cy + NH / 2;
            lines.push("M" + sx + " " + lastY + "H" + (x + SI));
            s2.put(x + SI, cy); cy += s2.h + SG;
          });
          if (subs.length) lines.push("M" + sx + " " + (y + NH) + "V" + lastY);
        } };
      }
      function build(a) {
        if (narrow) return tall(a);
        seen[a.id] = 1;
        var me = { a: a, x: 0, y: 0, kids: hasKids(a), n: total[a.id] || 0, closed: !!closed[a.id] };
        var ch = closed[a.id] ? [] : (kids[a.id] || []).filter(function (c) { return !seen[c.id]; });
        // A folded team is hidden, not orphaned: mark everyone under it as placed.
        if (closed[a.id]) (function hide(x) { (kids[x.id] || []).forEach(function (c) { if (!seen[c.id]) { seen[c.id] = 1; hide(c); } }); })(a);
        ch.forEach(function (c) { seen[c.id] = 1; });
        if (!ch.length) return { w: NW, h: NH, ax: NW / 2, put: function (x, y) { me.x = x; me.y = y; nodes.push(me); } };
        var mgrs = ch.filter(hasKids).sort(byName), leaves = ch.filter(function (c) { return !hasKids(c); }).sort(byName);
        if (!mgrs.length) {
          var col = leafCol(leaves, true);
          return { w: col.w, h: col.h, ax: col.ax, put: function (x, y) {
            me.x = col.two ? x + (col.w - NW) / 2 : x; me.y = y; nodes.push(me); col.put(x, y); } };
        }
        var subs = mgrs.map(build);
        if (leaves.length >= 3) subs.push(leafCol(leaves, false));
        else leaves.forEach(function (c) { subs.push(build(c)); });
        var cx = 0, pos = [], hmax = 0;
        subs.forEach(function (s2, i) { pos.push(cx); cx += s2.w + (i < subs.length - 1 ? HG : 0); if (s2.h > hmax) hmax = s2.h; });
        var first = pos[0] + subs[0].ax, last = pos[pos.length - 1] + subs[subs.length - 1].ax;
        var ax = Math.max(NW / 2, Math.min(cx - NW / 2, (first + last) / 2));
        return { w: cx, h: NH + VG + hmax, ax: ax, put: function (x, y) {
          me.x = x + ax - NW / 2; me.y = y; nodes.push(me);
          var busY = y + NH + VG / 2;
          lines.push("M" + (x + ax) + " " + (y + NH) + "V" + busY);
          lines.push("M" + (x + Math.min(first, ax)) + " " + busY + "H" + (x + Math.max(last, ax)));
          subs.forEach(function (s2, i) {
            lines.push("M" + (x + pos[i] + s2.ax) + " " + busY + "V" + (y + NH + VG));
            s2.put(x + pos[i], y + NH + VG);
          });
        } };
      }
      roots.forEach(count);
      list.forEach(function (a) { if (!counted[a.id]) count(a); });
      roots.sort(function (x, y) { return (total[y.id] || 0) - (total[x.id] || 0) || byName(x, y); });
      var tops = roots.map(build);
      // Anyone only reachable through a loop still gets shown, as their own top-level card.
      list.forEach(function (a) { if (!seen[a.id]) tops.push(build(a)); });
      var X = 0, H = 0;
      if (narrow) { tops.forEach(function (t, i) { t.put(0, H); H += t.h + (i < tops.length - 1 ? 26 : 0); if (t.w > X) X = t.w; }); }
      else tops.forEach(function (t, i) { t.put(X, 0); X += t.w + (i < tops.length - 1 ? 44 : 0); if (t.h > H) H = t.h; });
      var at = {}; nodes.forEach(function (n) { at[n.a.id] = n; });
      return { nodes: nodes, lines: lines, w: Math.max(X, NW), h: Math.max(H, NH), kids: kids, by: by, at: at, total: total };
    }
    function teamIds(L, id) {
      var out = [], seen = {};
      (function walk(x) { if (seen[x]) return; seen[x] = 1; out.push(x); (L.kids[x] || []).forEach(function (c) { walk(c.id); }); })(id);
      return out;
    }

    function OrgChart(props) {
      var live = (props.agents || []).filter(function (a) { return String(a.status || "").toLowerCase() !== "terminated"; });
      var s;
      s = useState({ k: 1, x: 0, y: 0 }); var view = s[0], setView = s[1];
      s = useState(false); var max = s[0], setMax = s[1];
      s = useState(null);  var sel = s[0], setSel = s[1];
      s = useState({});    var closed = s[0], setClosed = s[1];
      s = useState("");    var q = s[0], setQ = s[1];
      s = useState({});    var more = s[0], setMore = s[1];       // model, where it runs, last active
      s = useState(false); var nudge = s[0], setNudge = s[1];     // "hold Ctrl to zoom" reminder
      s = useState(function () { return window.innerWidth < 700; }); var narrow = s[0], setNarrow = s[1];
      var box = useRef(null), auto = useRef(true), vref = useRef(view), ptr = useRef({}), nudgeT = useRef(null);
      vref.current = view;
      var term = q.trim().toLowerCase();
      var L = chartLayout(live, term ? {} : closed, narrow);     // a search looks inside folded teams too
      var Lref = useRef(L); Lref.current = L;
      var selRef = useRef(sel); selRef.current = sel;
      var narrowRef = useRef(narrow); narrowRef.current = narrow;
      var hit = {};
      if (term) L.nodes.forEach(function (n) { if ((n.a.name + " " + roleLabel(n.a)).toLowerCase().indexOf(term) >= 0) hit[n.a.id] = 1; });
      var hits = Object.keys(hit).length;
      var cur = sel && L.by[sel] ? L.by[sel] : null;

      function room() {
        var el = box.current, w = el ? el.clientWidth : 900, ht = el ? el.clientHeight : 520;
        // The open agent panel covers part of the chart: the right side, or the bottom on a phone.
        var open = !!selRef.current, wide = w > 700;
        return { w: w - (open && wide ? 330 : 0), h: ht - (open && !wide ? Math.round(ht * 0.62) : 0) - (wide ? 30 : 0) };   // and the key along the bottom
      }
      function fitBox(x0, y0, w, ht, top) {
        var r = room(), pad = 26;
        var k = clampK(Math.min((r.w - pad * 2) / w, (r.h - pad * 2) / ht, top || 1));
        setView({ k: k, x: (r.w - w * k) / 2 - x0 * k, y: Math.max(pad, (r.h - ht * k) / 2) - y0 * k });
      }
      function fitAll() {
        auto.current = true; var l = Lref.current;
        if (!narrowRef.current) { fitBox(0, 0, l.w, l.h, 1); return; }
        // The list view fits its width and starts at the top; the rest is a drag away.
        var r = room(), k = clampK(Math.min((r.w - 24) / l.w, 1));
        setView({ k: k, x: (r.w - l.w * k) / 2, y: 14 });
      }
      function zoomAt(px, py, f) {
        auto.current = false;
        var v = vref.current, k = clampK(v.k * f);
        setView({ k: k, x: px - (px - v.x) * k / v.k, y: py - (py - v.y) * k / v.k });
      }
      function zoomBtn(f) { var r = room(); zoomAt(r.w / 2, r.h / 2, f); }
      function showAgent(id) {                       // bring one card to the middle, big enough to read
        var n = Lref.current.at[id]; if (!n) return;
        auto.current = false;
        var r = room(), k = Math.max(vref.current.k, narrowRef.current ? 0.8 : 0.95);
        setView({ k: k, x: r.w / 2 - (n.x + NW / 2) * k, y: r.h / 2 - (n.y + NH / 2) * k });
      }
      function showTeam(id) {
        var l = Lref.current, ids = teamIds(l, id), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        ids.forEach(function (i) { var n = l.at[i]; if (!n) return;
          x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + NW); y1 = Math.max(y1, n.y + NH); });
        if (x1 < x0) return;
        auto.current = false; fitBox(x0, y0, x1 - x0, y1 - y0, 1.3);
      }
      function toggle(id) { var c = {}; for (var k2 in closed) c[k2] = closed[k2]; if (c[id]) delete c[id]; else c[id] = 1; setClosed(c); }
      function pick(id) { setSel(id); }

      // Fit again whenever the shape of the chart or the space for it changes, unless the
      // owner has moved or zoomed it themselves: then it stays where they left it.
      var shape = live.length + "|" + Object.keys(closed).sort().join(",") + "|" + (term ? 1 : 0) + "|" + L.w + "x" + L.h;
      useEffect(function () { if (auto.current) fitAll(); }, [shape, max, !!sel, narrow]);
      // On a phone the panel covers the lower part of the chart: keep the agent just opened in view above it.
      useEffect(function () { if (sel && narrowRef.current) showAgent(sel); }, [sel]);
      useEffect(function () {
        function rs() { var nw = window.innerWidth < 700; if (nw !== narrowRef.current) { auto.current = true; setNarrow(nw); } else if (auto.current) fitAll(); }
        window.addEventListener("resize", rs);
        return function () { window.removeEventListener("resize", rs); };
      }, []);
      useEffect(function () {
        var el = box.current; if (!el) return;
        function wheel(e) {
          if (e.target && e.target.closest && e.target.closest(".so-ch-side")) return;
          if (!max && !e.ctrlKey && !e.metaKey) {       // leave the page's own scrolling alone
            setNudge(true); clearTimeout(nudgeT.current); nudgeT.current = setTimeout(function () { setNudge(false); }, 1800);
            return;
          }
          e.preventDefault();
          var r = el.getBoundingClientRect();
          zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? 0.012 : 0.0016)));
        }
        // A tap opens the agent panel, which can slide in under the finger. Without this the
        // browser's follow-up click would land on whatever button the panel put there.
        function tapEnd(e) { if (!(e.target && e.target.closest && e.target.closest(".so-ch-side")) && e.cancelable) e.preventDefault(); }
        el.addEventListener("wheel", wheel, { passive: false });
        el.addEventListener("touchend", tapEnd, { passive: false });
        return function () { el.removeEventListener("wheel", wheel); el.removeEventListener("touchend", tapEnd); };
      }, [max]);
      useEffect(function () {
        if (!max) return;
        function key(e) { if (e.key === "Escape") setMax(false); }
        var old = document.body.style.overflow; document.body.style.overflow = "hidden";
        window.addEventListener("keydown", key);
        return function () { window.removeEventListener("keydown", key); document.body.style.overflow = old; };
      }, [max]);
      useEffect(function () {
        props.api("/orchestration/team").then(function (d) {
          var m = {}; ((d && d.agents) || []).forEach(function (a) { m[a.id] = a; }); setMore(m);
        }).catch(function () {});       // the chart works without the extra detail
      }, [sel]);

      // Dragging moves the chart, two fingers pinch it, and a press that did not move is a click.
      function pDown(e) {
        if (e.button) return;
        if (e.target.closest && e.target.closest(".so-ch-side")) return;
        var p = ptr.current; p.pts = p.pts || {}; p.pts[e.pointerId] = [e.clientX, e.clientY];
        var ids = Object.keys(p.pts), v = vref.current;
        if (ids.length === 1) { p.sx = e.clientX; p.sy = e.clientY; p.vx = v.x; p.vy = v.y; p.moved = false; p.target = e.target; p.d0 = 0; }
        else if (ids.length === 2) {
          var a = p.pts[ids[0]], b = p.pts[ids[1]], r = box.current.getBoundingClientRect();
          p.moved = true; p.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; p.k0 = v.k;
          p.cx = ((a[0] + b[0]) / 2 - r.left - v.x) / v.k; p.cy = ((a[1] + b[1]) / 2 - r.top - v.y) / v.k;
        }
        try { box.current.setPointerCapture(e.pointerId); } catch (x) {}
      }
      function pMove(e) {
        var p = ptr.current; if (!p.pts || !p.pts[e.pointerId]) return;
        p.pts[e.pointerId] = [e.clientX, e.clientY];
        var ids = Object.keys(p.pts);
        if (ids.length >= 2 && p.d0) {
          var a = p.pts[ids[0]], b = p.pts[ids[1]], r = box.current.getBoundingClientRect();
          var k = clampK(p.k0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / p.d0);
          auto.current = false;
          setView({ k: k, x: (a[0] + b[0]) / 2 - r.left - p.cx * k, y: (a[1] + b[1]) / 2 - r.top - p.cy * k });
          return;
        }
        var dx = e.clientX - p.sx, dy = e.clientY - p.sy;
        if (!p.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
        p.moved = true; auto.current = false;
        setView({ k: vref.current.k, x: p.vx + dx, y: p.vy + dy });
      }
      function pUp(e) {
        var p = ptr.current; if (!p.pts || !p.pts[e.pointerId]) return;
        delete p.pts[e.pointerId]; p.d0 = 0;
        var left = Object.keys(p.pts);
        if (left.length === 1) { var o = p.pts[left[0]]; p.sx = o[0]; p.sy = o[1]; p.vx = vref.current.x; p.vy = vref.current.y; }
        if (left.length || p.moved || !p.target || e.type === "pointercancel") return;
        var t = p.target, tg = t.closest && t.closest("[data-tog]"), nd = t.closest && t.closest("[data-aid]");
        if (tg) toggle(tg.getAttribute("data-tog")); else if (nd) pick(nd.getAttribute("data-aid")); else setSel(null);
      }
      function dbl(e) {
        if (e.target.closest && (e.target.closest(".so-ch-side") || e.target.closest("[data-aid]"))) return;
        var r = box.current.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, 1.6);
      }
      function nodeKey(e, id, fold) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); if (fold) toggle(id); else pick(id); }
      }

      function card(n) {
        var a = n.a, st = stOf(a), dim = term && !hit[a.id];
        var foldTitle = n.closed ? "Show the " + n.n + " under " + a.name : "Hide the " + n.n + " under " + a.name;
        return h("div", { key: a.id, "data-aid": a.id, role: "button", tabIndex: 0,
            className: "so-n " + st[0] + (sel === a.id ? " on" : "") + (dim ? " dim" : "") + (term && hit[a.id] ? " hit" : ""),
            style: { left: n.x, top: n.y, width: NW, height: NH },
            title: a.name + " · " + roleLabel(a) + " · " + st[1], "aria-label": a.name + ", " + roleLabel(a) + ", " + st[1] + ". Open.",
            onKeyDown: function (e) { nodeKey(e, a.id); } },
          h(Droid, { agent: a }),
          h("div", { className: "so-n-t" },
            h("div", { className: "so-n-name" }, a.name),
            h("div", { className: "so-n-role" }, roleLabel(a)),
            h("div", { className: "so-n-st" }, h("span", { className: "so-node-dot" }), st[1])),
          n.kids ? h("span", { className: "so-n-tog" + (n.closed ? " shut" : ""), "data-tog": a.id, role: "button", tabIndex: 0,
            title: foldTitle, "aria-label": foldTitle, onKeyDown: function (e) { nodeKey(e, a.id, true); } },
            n.closed ? "+" + n.n : "–") : null);
      }

      function chip(a) {
        return h("button", { key: a.id, type: "button", className: "so-ch-chip " + stOf(a)[0],
          onClick: function () { pick(a.id); showAgent(a.id); } }, h("span", { className: "so-node-dot" }), a.name);
      }
      function fact(label, val) { return val ? h("div", { className: "so-ch-fact" }, h("span", null, label), h("b", null, val)) : null; }
      function side() {
        if (!cur) return null;
        var a = cur, x = more[a.id] || {}, st = stOf(a), boss = a.reports_to && L.by[a.reports_to];
        var team = (L.kids[a.id] || []).slice().sort(function (p, r) { return String(p.name).localeCompare(String(r.name)); });
        var all = L.total[a.id] || 0, paused = String(a.status || "").toLowerCase() === "paused";
        var why = a.down ? "Its runs are not finishing" + (a.down_why ? ": " + a.down_why : "") + ". See the card on the Tasks page."
          : paused && x.pause_reason ? "Paused: " + String(x.pause_reason).replace(/_/g, " ") + "." : "";
        return h("div", { className: "so-ch-side" },
          h("button", { type: "button", className: "so-ch-x", title: "Close", "aria-label": "Close", onClick: function () { setSel(null); } }, "✕"),
          h("div", { className: "so-ch-who" },
            h(Droid, { agent: a, big: true }),
            h("div", null,
              h("div", { className: "so-ch-name" }, a.name),
              h("div", { className: "so-ch-role" }, roleLabel(a)),
              h("div", { className: "so-ch-st " + st[0] }, h("span", { className: "so-node-dot" }), st[1]))),
          why ? h("div", { className: "so-ch-why" }, why) : null,
          h("div", { className: "so-ch-acts" },
            h("a", { className: "so-btn so-primary so-sm", href: "/team" + (location.search || "") + "#agent=" + encodeURIComponent(a.id) }, "Open agent"),
            props.canRun && a.status ? h("button", { type: "button", className: "so-btn so-sm", disabled: props.runBusy === a.id,
              onClick: function () { props.onRun(a); } }, props.runBusy === a.id ? "…" : (paused ? "▶ Resume" : "❚❚ Pause")) : null,
            props.canRun ? h("button", { type: "button", className: "so-btn so-sm", onClick: function () { setMax(false); props.onEdit(a); } }, "Edit instructions") : null,
            all ? h("button", { type: "button", className: "so-btn so-sm", onClick: function () { showTeam(a.id); } }, "Zoom to this team") : null),
          props.runMsg ? h("div", { className: "so-ch-why" }, props.runMsg) : null,
          h("div", { className: "so-ch-facts" },
            fact("Runs on", x.runs_on),
            fact("Model", x.model),
            fact("Last active", ago(x.last_active)),
            fact("Team", all ? team.length + " direct" + (all > team.length ? ", " + all + " in all" : "") : "")),
          x.capabilities ? h("div", { className: "so-ch-sec" }, h("div", { className: "so-ch-h" }, "What it does"),
            h("div", { className: "so-ch-cap" }, String(x.capabilities).length > 420 ? String(x.capabilities).slice(0, 420) + "…" : x.capabilities)) : null,
          boss ? h("div", { className: "so-ch-sec" }, h("div", { className: "so-ch-h" }, "Reports to"), h("div", { className: "so-ch-chips" }, chip(boss))) : null,
          team.length ? h("div", { className: "so-ch-sec" }, h("div", { className: "so-ch-h" }, "Direct reports (" + team.length + ")"),
            h("div", { className: "so-ch-chips" }, team.map(chip))) : null);
      }

      var folded = Object.keys(closed).length;
      return h("div", { className: "so-panel so-chart" + (max ? " so-chart-max" : "") },
        h("div", { className: "so-panel-h so-ch-bar" },
          h("span", { className: "so-ch-title" }, "TEAM CHART", h("span", { className: "so-ch-count" }, live.length + (live.length === 1 ? " agent" : " agents"))),
          h("span", { className: "so-ch-find" },
            h("input", { className: "so-input so-ch-q", type: "search", value: q, placeholder: "Find an agent", "aria-label": "Find an agent",
              onChange: function (e) { setQ(e.target.value); },
              onKeyDown: function (e) { if (e.key === "Enter") { var f = L.nodes.filter(function (n) { return hit[n.a.id]; })[0]; if (f) { pick(f.a.id); showAgent(f.a.id); } } } }),
            term ? h("span", { className: "so-ch-hits" }, hits ? hits + " found" : "No match") : null),
          h("span", { className: "so-ch-tools" },
            folded && !term ? h("button", { type: "button", className: "so-ch-b", onClick: function () { setClosed({}); } }, "Open all teams") : null,
            h("button", { type: "button", className: "so-ch-b so-ch-sq", title: "Zoom out", "aria-label": "Zoom out", onClick: function () { zoomBtn(1 / 1.3); } }, "−"),
            h("span", { className: "so-ch-pct", title: "Zoom" }, Math.round(view.k * 100) + "%"),
            h("button", { type: "button", className: "so-ch-b so-ch-sq", title: "Zoom in", "aria-label": "Zoom in", onClick: function () { zoomBtn(1.3); } }, "+"),
            h("button", { type: "button", className: "so-ch-b", title: "Show the whole team", onClick: fitAll }, "Fit all"),
            h("button", { type: "button", className: "so-ch-b so-ch-maxb", title: max ? "Back to the page (Esc)" : "Fill the screen",
              onClick: function () { auto.current = true; setMax(!max); } }, max ? "Exit full screen" : "Full screen"))),
        h("div", { className: "so-ch-view", ref: box, onPointerDown: pDown, onPointerMove: pMove, onPointerUp: pUp, onPointerCancel: pUp, onDoubleClick: dbl },
          h("div", { className: "so-ch-stage" + (view.k < 0.5 ? " far" : ""), style: { width: L.w, height: L.h, transform: "translate(" + view.x + "px," + view.y + "px) scale(" + view.k + ")" } },
            h("svg", { className: "so-ch-lines", width: L.w, height: L.h, "aria-hidden": "true" }, h("path", { d: L.lines.join(""), fill: "none" })),
            L.nodes.map(card)),
          h("div", { className: "so-org-legend so-ch-legend" },
            h("span", { className: "so-st-run" }, h("span", { className: "so-node-dot" }), "Working"),
            h("span", { className: "so-st-ok" }, h("span", { className: "so-node-dot" }), "Ready"),
            h("span", { className: "so-st-warn" }, h("span", { className: "so-node-dot" }), "Needs attention"),
            h("span", { className: "so-st-off" }, h("span", { className: "so-node-dot" }), "Paused")),
          h("div", { className: "so-ch-tip" + (nudge ? " loud" : "") },
            nudge ? "Hold Ctrl (⌘ on a Mac) and scroll to zoom" : narrow ? "Drag to move · pinch to zoom" : max ? "Drag to move · scroll to zoom · click an agent to open it" : "Drag to move · Ctrl + scroll to zoom · click an agent to open it"),
          side()));
    }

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
      s = useState(40000); var bMax = s[0], setBMax = s[1];     // the server says how much it holds
      s = useState(null); var runLen = s[0], setRunLen = s[1];   // how long one agent run may last
      s = useState(null); var runLenMsg = s[0], setRunLenMsg = s[1];
      s = useState(false); var runLenBusy = s[0], setRunLenBusy = s[1];
      function saveRunLen(mins) {
        setRunLenBusy(true); setRunLenMsg(null);
        api("/orchestration/run-limit", { method: "PUT", body: JSON.stringify({ minutes: mins }) })
          .then(function (d) {
            setRunLenBusy(false); setRunLen(d);
            var n = (d.changed || []).length;
            setRunLenMsg({ ok: true, text: "Saved. " + (n ? n + (n === 1 ? " agent" : " agents") + " updated. " : "") + "It applies from each agent's next run; a run already going keeps its old limit." });
          })
          .catch(function (e2) { setRunLenBusy(false); setRunLenMsg({ ok: false, text: "Could not save: " + String(e2.message || e2) }); });
      }
      s = useState(null); var taskCapMsg = s[0], setTaskCapMsg = s[1];
      function saveTaskCap(n) {
        setRunLenBusy(true); setTaskCapMsg(null);
        api("/orchestration/run-limit", { method: "PUT", body: JSON.stringify({ tasks_per_hour: n }) })
          .then(function (d) { setRunLenBusy(false); setRunLen(d); setTaskCapMsg({ ok: true, text: "Saved. It applies straight away." }); })
          .catch(function (e2) { setRunLenBusy(false); setTaskCapMsg({ ok: false, text: "Could not save: " + String(e2.message || e2) }); });
      }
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
          if (!d) return; if (d.max) setBMax(d.max); setBName(d.name || ""); setBAbout(d.about || ""); setBSet(!!(d.name || d.about)); setBOpen(!(d.name || d.about));
        }).catch(function () {});
        api("/orchestration/agent-templates").then(function (d) { setTpls((d && d.templates) || []); }).catch(function () {});
        api("/orchestration/run-limit").then(setRunLen).catch(function () {});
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

      function editFromChart(a) {
        openEdit(a);
        setTimeout(function () { var el = document.getElementById("so-agent-" + a.id); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 80);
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

        up && connected && agents.length ? h(OrgChart, { agents: agents, api: api, canRun: mode !== "external", runBusy: runBusy,
          runMsg: runErr || (runNote ? runNote.text : null), onRun: toggleRun, onEdit: editFromChart }) : null,

        up && connected && runLen ? h("div", { className: "so-panel so-runlen" },
          h("div", { className: "so-panel-h so-panel-h-row" },
            h("span", null, "HOW LONG AN AGENT MAY WORK IN ONE GO"),
            h("label", { className: "so-runlen-pick" },
              h("span", { className: "so-sr" }, "Minutes per run"),
              h("select", { className: "so-input so-runlen-sel", value: String(runLen.minutes), disabled: runLenBusy || runLen.read_only,
                onChange: function (e) { saveRunLen(Number(e.target.value)); } },
                (runLen.choices || []).map(function (m) { return h("option", { key: m, value: String(m) }, m + " minutes" + (m === runLen.default ? " (recommended)" : "")); })))),
          h("div", { className: "so-createhint" }, runLen.read_only
            ? "This install only reads the team board, so the run length is set on the board itself."
            : "A run is stopped when this time is up. With the automatic checks switched on (Automations page), Agent OS then restarts the task and the agent carries on from where it was. Longer suits big jobs. " +
              "Shorter means an agent that is stuck is stopped sooner and uses less of your AI plan. Until now this was fixed at 10 minutes."),
          runLenMsg ? h("div", { className: "so-runlen-msg" + (runLenMsg.ok ? "" : " so-runlen-bad"), role: runLenMsg.ok ? "status" : "alert" }, runLenMsg.text) : null) : null,
        up && connected && runLen && runLen.tasks_per_hour ? h("div", { className: "so-panel so-runlen" },
          h("div", { className: "so-panel-h so-panel-h-row" },
            h("span", null, "HOW MANY TASKS THE TEAM MAY CREATE IN AN HOUR"),
            h("label", { className: "so-runlen-pick" },
              h("span", { className: "so-sr" }, "Tasks an hour"),
              h("select", { className: "so-input so-runlen-sel", value: String(runLen.tasks_per_hour), disabled: runLenBusy,
                onChange: function (e) { saveTaskCap(Number(e.target.value)); } },
                (runLen.tasks_choices || []).map(function (m) { return h("option", { key: m, value: String(m) }, m + " tasks" + (m === runLen.tasks_default ? " (recommended)" : "")); })))),
          h("div", { className: "so-createhint" }, "This counts every task that Chat and all your agents create together (" + (runLen.tasks_this_hour || 0) +
            " in the last hour). It is a brake, so a confused agent cannot flood the board, not a limit on how much work gets done. When it is reached, new tasks wait and the agent is told to carry on with what it has. " +
            "The parts of a task that was split up are not counted. Until now this was fixed at 20."),
          taskCapMsg ? h("div", { className: "so-runlen-msg" + (taskCapMsg.ok ? "" : " so-runlen-bad"), role: taskCapMsg.ok ? "status" : "alert" }, taskCapMsg.text) : null) : null,

        up && connected ? h("div", { className: "so-panel so-biz" },
          h("div", { className: "so-panel-h so-panel-h-row" },
            h("span", null, "ABOUT YOUR BUSINESS" + (bSet && bName ? " · " + bName : "")),
            h("button", { type: "button", className: "so-btn", onClick: function () { setBOpen(!bOpen); } }, bOpen ? "Close" : (bSet ? "Edit" : "Set up"))),
          bOpen ? h("form", { className: "so-createform", onSubmit: saveBusiness },
            h("div", { className: "so-createhint" }, "Every agent reads this so their work sounds like your business. Without it they write placeholders like [Company Name]."),
            h("input", { className: "so-input", value: bName, maxLength: 120, placeholder: "Business name",
              onChange: function (e) { setBName(e.target.value); } }),
            h("textarea", { className: "so-input so-ta so-biz-ta", value: bAbout,
              placeholder: "What you do, who your customers are, services and prices, hours, service area, how you like to sound (friendly, formal…), and a contact phone or email for customers.",
              onChange: function (e) { setBAbout(e.target.value); } }),
            h("div", { className: "so-createhint so-biz-count" + (bAbout.length > bMax ? " so-biz-over" : "") },
              bAbout.length.toLocaleString() + " of " + bMax.toLocaleString() + " characters" +
              (bAbout.length > bMax ? ". Too long to save: cut " + (bAbout.length - bMax).toLocaleString() + "." : "")),
            h("div", { className: "so-createhint" }, "Don't put passwords or anything private here. Agents may quote it to customers."),
            bMsg ? h("div", { className: "so-msg" }, bMsg) : null,
            h("div", { className: "so-createactions" },
              h("button", { type: "submit", className: "so-btn so-primary", disabled: bBusy || bAbout.length > bMax }, bBusy ? "Saving…" : "Save"))) : null) : null,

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
                return h("div", { className: "so-agentwrap", key: a.id || i, id: "so-agent-" + a.id },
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
