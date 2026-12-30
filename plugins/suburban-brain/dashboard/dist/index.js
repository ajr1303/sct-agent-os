(function () {
  "use strict";
  var TAG = "[suburban-brain]";
  function whenReady(cb, tries) {
    tries = tries || 0;
    var P = window.__HERMES_PLUGINS__, S = window.__HERMES_PLUGIN_SDK__;
    if (P && S && S.React) { cb(P, S); return; }
    if (tries > 200) { try { console.warn(TAG, "SDK not ready"); } catch (e) {} return; }
    setTimeout(function () { whenReady(cb, tries + 1); }, 50);
  }
  whenReady(function (PLUGINS, SDK) {
    var h = SDK.React.createElement, hooks = SDK.hooks || {}, useState = hooks.useState, useEffect = hooks.useEffect, useRef = hooks.useRef;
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
      try {
        var d = new Date(/[zZ+]/.test(String(iso).slice(10)) ? iso : iso + "Z"), mins = Math.round((Date.now() - d.getTime()) / 60000);
        if (isNaN(mins)) return "";
        if (mins < 1) return "just now";
        if (mins < 60) return mins + " min ago";
        if (mins < 1440) return Math.round(mins / 60) + " h ago";
        return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
      } catch (e) { return ""; }
    }
    // One colour per author, chosen to stay apart on a dark background. The owner is always white.
    var PALETTE = ["#25c9ee", "#ffb454", "#7ee787", "#ff7b9c", "#b592ff", "#f2e05c", "#4dd4ac", "#ff9466", "#79b8ff", "#e384ff", "#a5d66b", "#ffa8d9", "#5fe0e6", "#d9b38c"];
    var KIND = { note: "Note", pnote: "Project note", pfile: "Project file", file: "File", project: "Project", folder: "Folder", task: "Task", ghost: "Not written yet" };
    var DID = { read: "read", write: "wrote", found: "found", link: "linked", search: "searched for", "import": "brought in" };

    // ---- The graph: a small force layout drawn on a canvas. Nothing is loaded from outside.
    function Graph(props) {
      var cv = useRef(null), st = useRef(null), pr = useRef(props); pr.current = props;
      useEffect(function () {
        var c = cv.current; if (!c) return;
        var g = c.getContext("2d"), S = st.current = { nodes: [], edges: [], byId: {}, cam: { x: 0, y: 0, k: 1 }, alpha: 0, pulses: [], sparks: [], fitCount: 0, spread: 1, hover: null, drag: null, raf: 0, w: 0, h: 0 };
        var still = false; try { still = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
        function size() {
          var dpr = Math.min(2, window.devicePixelRatio || 1); S.w = c.clientWidth; S.h = c.clientHeight;
          var same = c.width === Math.round(S.w * dpr) && c.height === Math.round(S.h * dpr);
          c.width = Math.round(S.w * dpr); c.height = Math.round(S.h * dpr); S.dpr = dpr;
          if (!same && !S.touched && S.nodes.length && S.alpha === 0) fit();     // the box changed size and nobody has moved the map: show all of it again
          wake();
        }
        function wake() { if (!S.raf) S.raf = requestAnimationFrame(frame); }
        S.wake = wake;
        S.load = function (data) {
          var old = S.byId, nodes = [], byId = {}, n = data.nodes.length, R = 40 * Math.sqrt(n + 1);
          data.nodes.forEach(function (d, i) {
            var o = old[d.id], a = i * 2.39996, r = R * Math.sqrt((i + 0.5) / n);
            var nd = { id: d.id, d: d, x: o ? o.x : Math.cos(a) * r, y: o ? o.y : Math.sin(a) * r, vx: 0, vy: 0, deg: 0 };
            nodes.push(nd); byId[d.id] = nd;
          });
          var edges = [];
          data.edges.forEach(function (e) { var a = byId[e[0]], b = byId[e[1]]; if (a && b && a !== b) { edges.push([a, b]); a.deg++; b.deg++; } });
          nodes.forEach(function (nd) {
            var k = nd.d.k;
            nd.q = 1 + Math.sqrt(nd.deg) * 0.8;
            nd.r = k === "project" || k === "folder" ? 9 + Math.min(7, Math.sqrt(nd.deg) * 0.45) : k === "task" ? 5.5 : k === "note" ? 5 + Math.min(5, nd.deg * 0.7) : k === "ghost" ? 4 : 3.6;
          });
          // Starting places: each hub (a folder, project or busy task) gets its own patch on a wide ring,
          // and every note starts beside the hub it belongs to. The forces then only have to tidy up.
          var hubs = nodes.filter(function (nd) { var k = nd.d.k; return (k === "folder" || k === "project" || k === "task") && nd.deg >= 3; })
            .sort(function (x, y) { return y.deg - x.deg; });
          var nbr = {}; edges.forEach(function (e) {
            [[e[0], e[1]], [e[1], e[0]]].forEach(function (pr2) { var m = pr2[0], hb = pr2[1]; if (hubs.indexOf(hb) >= 0 && (!nbr[m.id] || nbr[m.id].deg < hb.deg)) nbr[m.id] = hb; });
          });
          var totw = 0; hubs.forEach(function (hb) { hb.wd = (18 + Math.sqrt(hb.deg) * 7) * S.spread; totw += hb.wd * 1.7 / S.spread; });
          var ring = Math.max(180, totw / 6.2832) * S.spread, ang = 0, order = [];
          hubs.forEach(function (hb, i) { if (i % 2) order.push(hb); else order.unshift(hb); });      // big ones apart, not side by side
          order.forEach(function (hb) {
            ang += hb.wd * 0.85 / ring;
            if (!old[hb.id]) { hb.x = Math.cos(ang) * ring; hb.y = Math.sin(ang) * ring; }
            ang += hb.wd * 0.85 / ring;
          });
          nodes.forEach(function (nd, i) {
            if (old[nd.id] || hubs.indexOf(nd) >= 0) return;
            var hb = nbr[nd.id], a2 = Math.random() * 6.2832, rr;
            if (hb) { rr = hb.wd * Math.sqrt(Math.random()); nd.x = hb.x + Math.cos(a2) * rr; nd.y = hb.y + Math.sin(a2) * rr; }
            else { rr = ring * 0.45 * Math.sqrt(Math.random()); nd.x = Math.cos(a2) * rr; nd.y = Math.sin(a2) * rr; }
          });
          var fresh = !S.nodes.length; S.nodes = nodes; S.edges = edges; S.byId = byId; S.alpha = fresh ? 1 : 0.35;
          if (fresh || nodes.length > S.fitCount * 1.3) { S.fitNext = true; S.touched = false; } S.fitCount = nodes.length;
          if (fresh) S.cam = { x: 0, y: 0, k: Math.max(0.25, Math.min(1.2, Math.min(S.w, S.h) / (R * 2.6))) };
          wake();
        };
        function fit() {                                   // show the whole map, with a little room round it
          var x0, x1, y0, y1, N = S.nodes, i, t; if (!N.length || !S.w) return;
          function box() { x0 = 1e9; x1 = -1e9; y0 = 1e9; y1 = -1e9; for (i = 0; i < N.length; i++) { if (N[i].x < x0) x0 = N[i].x; if (N[i].x > x1) x1 = N[i].x; if (N[i].y < y0) y0 = N[i].y; if (N[i].y > y1) y1 = N[i].y; } }
          box();
          // A tall screen and a wide map (or the other way round): turn the map a quarter so it uses the space.
          if ((S.h > S.w * 1.25 && (x1 - x0) > (y1 - y0) * 1.15) || (S.w > S.h * 1.25 && (y1 - y0) > (x1 - x0) * 1.15)) {
            for (i = 0; i < N.length; i++) { t = N[i].x; N[i].x = -N[i].y; N[i].y = t; }
            box();
          }
          S.cam.x = (x0 + x1) / 2; S.cam.y = (y0 + y1) / 2;
          S.cam.k = Math.max(0.06, Math.min(1.4, Math.min(S.w / (x1 - x0 + 170), S.h / (y1 - y0 + 200))));
        }
        S.pulse = function (id, color) { if (S.byId[id]) { S.pulses.push({ id: id, t: performance.now(), color: color }); wake(); } };
        S.focus = function (id) { var nd = S.byId[id]; if (nd) { S.touched = true; S.cam.x = nd.x; S.cam.y = nd.y; S.cam.k = Math.max(S.cam.k, 1.1); wake(); } };
        function tick() {
          var N = S.nodes, n = N.length, i, j, a, b, dx, dy, d2, f, step = n > 1100 ? 2 : 1, al = S.alpha, sp2 = S.spread * S.spread;
          for (i = 0; i < n; i++) {
            a = N[i];
            for (j = i + 1 + (step > 1 ? (i % 2) : 0); j < n; j += step) {
              b = N[j]; dx = a.x - b.x; dy = a.y - b.y; d2 = dx * dx + dy * dy;
              var big = a.q * b.q;                       // hubs push each other apart harder, so folders spread out
              if (d2 > (big > 6 ? 250000 : 40000) * sp2) continue;
              if (d2 < 1) { dx = (Math.random() - 0.5); dy = (Math.random() - 0.5); d2 = 1; }
              f = Math.min(420 * step * big * sp2 / d2, 1.6) * al; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
            }
            a.vx -= a.x * 0.0015 * al; a.vy -= a.y * 0.0015 * al;
          }
          for (i = 0; i < S.edges.length; i++) {
            a = S.edges[i][0]; b = S.edges[i][1]; dx = b.x - a.x; dy = b.y - a.y;
            var d = Math.sqrt(dx * dx + dy * dy) || 1, top = Math.max(a.deg, b.deg), want = (22 + (a.r + b.r) * 2 + Math.min(90, Math.sqrt(top) * 4.5)) * S.spread; f = (d - want) / d * 0.07 * al;
            a.vx += dx * f / a.q; a.vy += dy * f / a.q; b.vx -= dx * f / b.q; b.vy -= dy * f / b.q;   // a hub is heavy: its notes come to it
          }
          for (i = 0; i < n; i++) {
            a = N[i]; if (S.drag && S.drag.node === a) { a.vx = a.vy = 0; continue; }
            a.vx *= 0.62; a.vy *= 0.62; a.x += Math.max(-30, Math.min(30, a.vx)); a.y += Math.max(-30, Math.min(30, a.vy));
          }
          S.alpha *= 0.988;
          if (S.alpha < 0.012) { S.alpha = 0; if (S.fitNext && !S.touched) fit(); S.fitNext = false; }
          else if (S.fitNext && !S.touched && S.alpha < 0.5 && ((S.ticks = (S.ticks || 0) + 1) % 12 === 0)) fit();
        }
        function frame(now) {
          S.raf = 0;
          var p = pr.current, cam = S.cam, dpr = S.dpr || 1, i, nd, e;
          var zs = cam.k < 1 ? 1 / Math.sqrt(cam.k) : 1; var labs = [];      // zoomed out, dots are drawn a little larger so they can still be seen
          if (S.alpha > 0) tick();
          // Alive: every dot drifts a little round its place, and now and then a signal runs along a
          // line from one note to another, the way the page would look if you could see it thinking.
          var live = !still && !pr.current.calm, tt = now / 1000, q;
          for (i = 0; i < S.nodes.length; i++) {
            q = S.nodes[i];
            if (q.ph === undefined) { q.ph = Math.random() * 6.2832; q.sp = 0.35 + Math.random() * 0.5; q.am = 1.6 + Math.random() * 2.2; }
            q.px = q.x + (live ? Math.sin(tt * q.sp + q.ph) * q.am : 0); q.py = q.y + (live ? Math.cos(tt * q.sp * 0.83 + q.ph * 1.7) * q.am : 0);
          }
          if (live && S.edges.length && now - (S.lastSpark || 0) > 160 && S.sparks.length < 40) {
            S.lastSpark = now;
            var se = S.edges[(Math.random() * S.edges.length) | 0], fwd = Math.random() < 0.5;
            S.sparks.push({ a: fwd ? se[0] : se[1], b: fwd ? se[1] : se[0], t: now, d: 900 + Math.random() * 900 });
          }
          g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, S.w, S.h);
          g.translate(S.w / 2, S.h / 2); g.scale(cam.k, cam.k); g.translate(-cam.x, -cam.y);
          var sel = p.selected, hot = S.hover ? S.hover.id : sel, near = {};
          if (hot) { near[hot] = 1; for (i = 0; i < S.edges.length; i++) { e = S.edges[i]; if (e[0].id === hot) near[e[1].id] = 1; else if (e[1].id === hot) near[e[0].id] = 1; } }
          function dim(nd) {
            if (p.hits && !p.hits[nd.id]) return true;
            if (p.kinds && p.kinds[nd.d.k] === false) return true;
            if (p.who && nd.d.who !== p.who && nd.d.k !== "project" && nd.d.k !== "folder" && nd.d.k !== "task") return true;
            return hot ? !near[nd.id] : false;
          }
          g.lineWidth = 1 / cam.k;
          for (i = 0; i < S.edges.length; i++) {
            e = S.edges[i]; var lit = hot && (e[0].id === hot || e[1].id === hot);
            g.strokeStyle = lit ? "rgba(232,241,247,.75)" : (dim(e[0]) || dim(e[1])) ? "rgba(140,170,190,.06)" : "rgba(140,170,190,.26)";
            g.beginPath(); g.moveTo(e[0].px, e[0].py); g.lineTo(e[1].px, e[1].py); g.stroke();
          }
          for (i = 0; i < S.nodes.length; i++) {
            nd = S.nodes[i]; var d = nd.d, k = d.k, col = k === "project" || k === "folder" || k === "task" || k === "ghost" ? "#9fb4c4" : p.color(d.who), off = dim(nd);
            g.globalAlpha = off ? 0.16 : 1; g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.6 / cam.k;
            g.beginPath();
            if (k === "project" || k === "folder") { g.moveTo(nd.px, nd.py - (nd.r * zs)); g.lineTo(nd.px + (nd.r * zs), nd.py); g.lineTo(nd.px, nd.py + (nd.r * zs)); g.lineTo(nd.px - (nd.r * zs), nd.py); g.closePath(); g.stroke(); }
            else if (k === "task") { g.arc(nd.px, nd.py, (nd.r * zs), 0, 6.2832); g.stroke(); }
            else if (k === "ghost") { g.setLineDash([2, 2]); g.arc(nd.px, nd.py, (nd.r * zs), 0, 6.2832); g.stroke(); g.setLineDash([]); }
            else if (k === "file" || k === "pfile") { g.rect(nd.px - (nd.r * zs), nd.py - (nd.r * zs), (nd.r * zs) * 2, (nd.r * zs) * 2); g.fill(); }
            else { g.arc(nd.px, nd.py, (nd.r * zs), 0, 6.2832); g.fill(); if (d.private) { g.strokeStyle = "#fff"; g.setLineDash([2, 2]); g.beginPath(); g.arc(nd.px, nd.py, (nd.r * zs) + 2.5, 0, 6.2832); g.stroke(); g.setLineDash([]); } }
            if (nd.id === sel) { g.strokeStyle = "#fff"; g.lineWidth = 2 / cam.k; g.beginPath(); g.arc(nd.px, nd.py, (nd.r * zs) + 4, 0, 6.2832); g.stroke(); }
            var hubk = k === "project" || k === "folder";
            if (!off && (near[nd.id] || hubk || (cam.k > 1.1 && (k === "note" || k === "task")) || cam.k > 2))
              labs.push({ nd: nd, pr: (nd.id === hot ? 1e7 : near[nd.id] ? 1e6 : 0) + (hubk ? 1000 + nd.deg : k === "note" ? nd.deg + 1 : 0), bold: hubk || nd.id === hot });
          }
          g.globalAlpha = 1;
          if (live) {
            var ks = [];
            for (i = 0; i < S.sparks.length; i++) {
              var sp = S.sparks[i], u = (now - sp.t) / sp.d;
              if (u >= 1) { sp.b.glow = now; continue; }
              if (!S.byId[sp.a.id] || !S.byId[sp.b.id]) continue;
              ks.push(sp);
              if (dim(sp.a) || dim(sp.b)) continue;
              var ez = u * u * (3 - 2 * u), sx = sp.a.px + (sp.b.px - sp.a.px) * ez, sy = sp.a.py + (sp.b.py - sp.a.py) * ez;
              var sc = sp.a.d.k === "note" || sp.a.d.k === "file" || sp.a.d.k === "pnote" || sp.a.d.k === "pfile" ? p.color(sp.a.d.who) : "#cfe6f2";
              g.fillStyle = sc; g.globalAlpha = 0.9 * Math.sin(u * 3.1416); g.shadowColor = sc; g.shadowBlur = 10;
              g.beginPath(); g.arc(sx, sy, 2.1 / Math.sqrt(cam.k), 0, 6.2832); g.fill();
            }
            g.shadowBlur = 0; g.globalAlpha = 1; S.sparks = ks;
            for (i = 0; i < S.nodes.length; i++) {            // a note brightens for a moment when a signal reaches it
              nd = S.nodes[i]; if (!nd.glow) continue;
              var gl = (now - nd.glow) / 700; if (gl >= 1) { nd.glow = 0; continue; }
              if (dim(nd)) continue;
              g.strokeStyle = "#ffffff"; g.globalAlpha = 0.55 * (1 - gl); g.lineWidth = 1.5 / cam.k;
              g.beginPath(); g.arc(nd.px, nd.py, (nd.r * zs) + 2 + gl * 6, 0, 6.2832); g.stroke();
            }
            g.globalAlpha = 1;
          }
          var keep = [];
          for (i = 0; i < S.pulses.length; i++) {
            var pu = S.pulses[i], age = (now - pu.t) / 2600; nd = S.byId[pu.id]; if (!nd || age > 1) continue; keep.push(pu);
            var a2 = still ? 0.5 : age; g.strokeStyle = pu.color; g.globalAlpha = still ? 0.9 : 1 - age; g.lineWidth = 2.5 / cam.k;
            g.beginPath(); g.arc(nd.px, nd.py, (nd.r * zs) + 4 + a2 * 34, 0, 6.2832); g.stroke();
            g.beginPath(); g.arc(nd.px, nd.py, (nd.r * zs) + 4 + ((a2 + 0.5) % 1) * 34, 0, 6.2832); g.stroke();
          }
          g.globalAlpha = 1; S.pulses = keep;
          // Names last, straight on the screen: the most connected first, and a name is left out
          // when it would sit on top of one already drawn. Zooming in makes room for more.
          g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textAlign = "center"; g.textBaseline = "top"; g.lineJoin = "round";
          labs.sort(function (x, y) { return y.pr - x.pr; });
          var boxes = [], shown = 0;
          for (i = 0; i < labs.length && shown < 160; i++) {
            var L = labs[i]; nd = L.nd;
            var sx = (nd.px - cam.x) * cam.k + S.w / 2, sy = (nd.py - cam.y) * cam.k + S.h / 2 + nd.r * zs * cam.k + 4;
            if (sx < -80 || sx > S.w + 80 || sy < -20 || sy > S.h + 10) continue;
            var t = nd.d.label.length > 34 ? nd.d.label.slice(0, 33) + "…" : nd.d.label;
            g.font = (L.bold ? "600 " : "") + "12px system-ui, sans-serif";
            var tw = g.measureText(t).width / 2 + 5, clash = false, bx;
            if (L.pr < 1e6) for (var bi = 0; bi < boxes.length; bi++) { bx = boxes[bi]; if (Math.abs(bx[0] - sx) < bx[2] + tw && Math.abs(bx[1] - sy) < 15) { clash = true; break; } }
            if (clash) continue;
            boxes.push([sx, sy, tw]); shown++;
            g.strokeStyle = "rgba(7,17,28,.9)"; g.lineWidth = 3.5; g.strokeText(t, sx, sy); g.fillStyle = L.pr >= 1e6 ? "#ffffff" : "#e3eef6"; g.fillText(t, sx, sy);
          }
          g.textBaseline = "alphabetic";
          if (S.alpha > 0 || keep.length || live) wake();
        }
        function at(ev) {
          var r = c.getBoundingClientRect(), x = (ev.clientX - r.left - S.w / 2) / S.cam.k + S.cam.x, y = (ev.clientY - r.top - S.h / 2) / S.cam.k + S.cam.y, best = null, bd = 1e9;
          for (var i = 0; i < S.nodes.length; i++) { var nd = S.nodes[i], dx = (nd.px === undefined ? nd.x : nd.px) - x, dy = (nd.py === undefined ? nd.y : nd.py) - y, d = dx * dx + dy * dy, rr = nd.r * (S.cam.k < 1 ? 1 / Math.sqrt(S.cam.k) : 1) + 6 / S.cam.k; if (d < rr * rr && d < bd) { bd = d; best = nd; } }
          return { x: x, y: y, node: best };
        }
        function down(ev) { S.touched = true; var p = at(ev); S.drag = { node: p.node, sx: ev.clientX, sy: ev.clientY, cx: S.cam.x, cy: S.cam.y, moved: false }; try { c.setPointerCapture(ev.pointerId); } catch (e) {} }
        function move(ev) {
          var p = at(ev);
          if (S.drag) {
            var dx = ev.clientX - S.drag.sx, dy = ev.clientY - S.drag.sy; if (Math.abs(dx) + Math.abs(dy) > 4) S.drag.moved = true;
            if (S.drag.node) { S.drag.node.x = p.x; S.drag.node.y = p.y; if (S.alpha < 0.15) S.alpha = 0.15; }
            else { S.cam.x = S.drag.cx - dx / S.cam.k; S.cam.y = S.drag.cy - dy / S.cam.k; }
            wake(); return;
          }
          if ((S.hover && S.hover.id) !== (p.node && p.node.id)) { S.hover = p.node; c.style.cursor = p.node ? "pointer" : "grab"; pr.current.onHover(p.node ? p.node.d : null); wake(); }
        }
        function up(ev) { var dr = S.drag; S.drag = null; if (dr && !dr.moved) pr.current.onPick(dr.node ? dr.node.id : null); wake(); }
        function wheel(ev) { S.touched = true; ev.preventDefault(); var k = Math.max(0.06, Math.min(5, S.cam.k * Math.exp(-ev.deltaY * 0.0015))); S.cam.k = k; wake(); }
        try { var sv = parseFloat(localStorage.getItem("sb-spread")); if (sv >= 0.6 && sv <= 3.2) S.spread = sv; } catch (e) {}
        // More or less room between the notes. Everything moves out from the middle, then settles.
        S.space = function (f) {
          var nv = Math.max(0.6, Math.min(3.2, S.spread * f)); f = nv / S.spread; if (Math.abs(f - 1) < 0.01) return;
          S.spread = nv; try { localStorage.setItem("sb-spread", String(nv)); } catch (e) {}
          for (var i = 0; i < S.nodes.length; i++) { S.nodes[i].x *= f; S.nodes[i].y *= f; }
          S.alpha = Math.max(S.alpha, 0.25); S.touched = false; S.fitNext = true; fit(); wake();
        };
        S.zoom = function (f) { S.touched = true; S.cam.k = Math.max(0.06, Math.min(5, S.cam.k * f)); wake(); };
        // Two fingers: pinch to zoom, the way a map works on a phone.
        var pts = {}, pinch = null;
        function two() { var k = Object.keys(pts); return k.length === 2 ? [pts[k[0]], pts[k[1]]] : null; }
        function gap(t) { var dx = t[0].x - t[1].x, dy = t[0].y - t[1].y; return Math.sqrt(dx * dx + dy * dy) || 1; }
        function pdown(ev) {
          pts[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
          var t = two(); if (t) { pinch = { d: gap(t), k: S.cam.k }; S.drag = null; S.touched = true; return; }
          down(ev);
        }
        function pmove(ev) {
          if (pts[ev.pointerId]) pts[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
          var t = two(); if (pinch && t) { S.cam.k = Math.max(0.06, Math.min(5, pinch.k * gap(t) / pinch.d)); wake(); return; }
          move(ev);
        }
        function pup(ev) { var was = pinch; delete pts[ev.pointerId]; if (was) { if (!Object.keys(pts).length) pinch = null; S.drag = null; return; } up(ev); }
        c.addEventListener("pointerdown", pdown); c.addEventListener("pointermove", pmove); c.addEventListener("pointerup", pup);
        c.addEventListener("pointercancel", function (ev) { delete pts[ev.pointerId]; pinch = null; S.drag = null; });
        var ro = null; try { ro = new ResizeObserver(function () { size(); }); ro.observe(c); } catch (e) {}
        S.refit = function () { S.touched = false; size(); fit(); wake(); };
        c.addEventListener("pointerleave", function () { if (S.hover) { S.hover = null; pr.current.onHover(null); wake(); } });
        c.addEventListener("wheel", wheel, { passive: false }); window.addEventListener("resize", size); size();
        props.handle.current = S;
        return function () { cancelAnimationFrame(S.raf); window.removeEventListener("resize", size); if (ro) ro.disconnect(); };
      }, []);
      useEffect(function () { if (st.current) st.current.wake(); });
      return h("canvas", { ref: cv, className: "sb-canvas", role: "img", "aria-label": "Map of the team's notes. The same notes are listed under Recent notes." });
    }

    // A note's text, with [[links]] you can press.
    function Body(props) {
      var parts = String(props.text || "").split(/(\[\[[^\[\]\n]{1,160}\]\])/g);
      return h("div", { className: "sb-body" }, parts.map(function (p, i) {
        var m = /^\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]$/.exec(p);
        if (!m) return p;
        return h("button", { key: i, type: "button", className: "sb-wl", onClick: function () { props.onLink(m[1].trim()); } }, (m[2] || m[1]).trim());
      }));
    }

    function props_agents(data) { return (data.agents || []).filter(function (a) { return a !== "You"; }); }

    function Brain() {
      var s;
      s = useState(null);  var data = s[0], setData = s[1];
      s = useState(null);  var err = s[0], setErr = s[1];
      s = useState(null);  var learn = s[0], setLearn = s[1];
      function learnStat(now, before, label, tip, lowerIsBetter) {
        var d = (now || 0) - (before || 0), good = lowerIsBetter ? d < 0 : d > 0;
        return h("div", { className: "sb-learn-s", key: label, title: tip },
          h("span", { className: "sb-learn-n" }, String(now || 0)), h("span", { className: "sb-learn-t" }, label),
          h("span", { className: "sb-learn-d" + (d === 0 ? "" : good ? " sb-learn-up" : " sb-learn-dn") }, d === 0 ? "same as the week before" : (d > 0 ? d + " more" : (-d) + " fewer") + " than the week before"));
      }
      s = useState(null);  var sel = s[0], setSel = s[1];
      s = useState(null);  var item = s[0], setItem = s[1];
      s = useState(null);  var hover = s[0], setHover = s[1];
      s = useState("");    var who = s[0], setWho = s[1];
      s = useState({});    var kinds = s[0], setKinds = s[1];
      s = useState("");    var q = s[0], setQ = s[1];
      s = useState(null);  var hits = s[0], setHits = s[1];
      s = useState([]);    var feed = s[0], setFeed = s[1];
      s = useState(null);  var edit = s[0], setEdit = s[1];          // {id|null, title, body, tags, private}
      s = useState(null);  var msg = s[0], setMsg = s[1];
      s = useState(null);  var removed = s[0], setRemoved = s[1];
      s = useState(function () { try { return localStorage.getItem("sb-calm") === "1"; } catch (e) { return false; } }); var calm = s[0], setCalm = s[1];
      s = useState(false); var full = s[0], setFull = s[1];
      s = useState(null);  var imp = s[0], setImp = s[1];            // {file, author, other, private, preview, busy, done}
      var G = useRef(null), last = useRef(0), dataRef = useRef(null); dataRef.current = data;
      function color(name) {
        if (!name || name === "You") return "#ffffff";
        var i = data ? data.agents.indexOf(name) : -1; return PALETTE[(i < 0 ? 0 : i) % PALETTE.length];
      }
      function load(first) {
        api("/brain/learning").then(setLearn).catch(function () {});
        return api("/brain/graph").then(function (d) {
          setData(d); setErr(null); if (first) last.current = d.last_event;
          if (G.current) G.current.load(d);
        }).catch(function (e) { setErr(String(e.message || e)); });
      }
      useEffect(function () { load(true); }, []);
      useEffect(function () { if (data && G.current && !G.current.nodes.length) G.current.load(data); }, [data]);
      // Live: what agents are doing with the Brain right now.
      useEffect(function () {
        var t = setInterval(function () {
          if (document.hidden) return;
          api("/brain/activity?since=" + last.current).then(function (j) {
            var ev = j.events || []; if (!ev.length) return;
            last.current = ev[ev.length - 1].id;
            var need = false, d = dataRef.current, ids = {}; (d ? d.nodes : []).forEach(function (n) { ids[n.id] = 1; });
            ev.forEach(function (e) {
              if (e.node && !ids[e.node]) need = true;
              if (e.action === "write" || e.action === "link") need = true;
            });
            var go = function () { ev.forEach(function (e, i) { if (e.node && G.current) setTimeout(function () { G.current.pulse(e.node, color(e.who)); }, i * 180); }); };
            if (need) load().then(go); else go();
            setFeed(function (f) { return ev.filter(function (e) { return e.action !== "found"; }).reverse().concat(f).slice(0, 6); });
          }).catch(function () {});
        }, 4000);
        return function () { clearInterval(t); };
      }, [data && data.agents.join("|")]);
      function open(id) {
        setSel(id); setEdit(null); setMsg(null);
        if (!id) { setItem(null); return; }
        var n = (data.nodes.filter(function (x) { return x.id === id; })[0]) || {};
        if (n.k === "project" || n.k === "folder" || n.k === "task" || n.k === "ghost") { setItem({ kind: n.k, title: n.label }); return; }
        setItem({ loading: true, title: n.label });
        api("/brain/item?ref=" + encodeURIComponent(id)).then(setItem).catch(function (e) { setItem({ error: String(e.message || e), title: n.label }); });
      }
      function byTitle(t) {
        var key = t.toLowerCase(), n = data.nodes.filter(function (x) { return (x.k === "note" || x.k === "ghost") && x.label.toLowerCase() === key; })[0];
        if (n) { open(n.id); if (G.current) G.current.focus(n.id); }
      }
      function search(v) {
        setQ(v); var t = v.trim().toLowerCase();
        if (t.length < 2) { setHits(null); return; }
        var local = {}; data.nodes.forEach(function (n) { if (n.label.toLowerCase().indexOf(t) >= 0) local[n.id] = 1; });
        setHits(local);
        api("/brain/search?q=" + encodeURIComponent(t)).then(function (j) { var m = Object.assign({}, local); (j.hits || []).forEach(function (id) { m[id] = 1; }); setHits(m); }).catch(function () {});
      }
      function save() {
        var body = JSON.stringify({ title: edit.title, body: edit.body, tags: edit.tags, private: !!edit.private });
        var call = edit.id ? api("/brain/notes/" + edit.id, { method: "PUT", body: body }) : api("/brain/notes", { method: "POST", body: body });
        call.then(function (j) { var ref = edit.id ? "n:" + edit.id : j.ref; setEdit(null); return load().then(function () { setSel(ref); return api("/brain/item?ref=" + ref).then(setItem); }); })
          .catch(function (e) { setMsg(String(e.message || e)); });
      }
      function flag(n, k) {
        var b = {}; b[k] = !n[k];
        api("/brain/notes/" + n.id, { method: "PUT", body: JSON.stringify(b) }).then(function () { return load(); }).then(function () { open("n:" + n.id); }).catch(function (e) { setMsg(String(e.message || e)); });
      }
      // A zipped vault goes up as the request body. First pass only reports; second pass writes.
      function impSend(go) {
        var who = imp.author === "__other" ? (imp.other || "").trim() : imp.author;
        if (!imp.file) { setMsg("Choose the zip of the vault first."); return; }
        if (!who) { setMsg("Say whose notes these are."); return; }
        setMsg(null); setImp(Object.assign({}, imp, { busy: true }));
        fetch("/api/connectors/brain/import?author=" + encodeURIComponent(who) + "&go=" + (go ? 1 : 0) + "&private=" + (imp.private ? 1 : 0),
          { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/zip" }, body: imp.file })
          .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {} if (!r.ok) throw new Error(j.error || j.detail || (r.status === 413 ? "That zip is too big (the limit is 24 MB). Zip the vault without its pictures and attachments." : "That did not work. Try again in a moment.")); return j; }); })
          .then(function (j) {
            if (go) { setImp(Object.assign({}, imp, { busy: false, preview: null, done: j })); load(); }
            else setImp(Object.assign({}, imp, { busy: false, preview: j }));
          })
          .catch(function (e) { setImp(Object.assign({}, imp, { busy: false })); setMsg(String(e.message || e)); });
      }
      function impLine(c) {
        var b = [];
        if (c["new"]) b.push(c["new"] + " new");
        if (c.updated) b.push(c.updated + " changed since last time");
        if (c.renamed) b.push(c.renamed + " kept beside a note that already has that name");
        if (c.same) b.push(c.same + " already here and unchanged");
        return b.join(", ") || "nothing new";
      }
      function remove(n) { api("/brain/notes/" + n.id, { method: "DELETE" }).then(function (j) { setSel(null); setItem(null); setMsg(j.message); load(); }).catch(function (e) { setMsg(String(e.message || e)); }); }
      function restore(id, version) {
        api("/brain/notes/" + id + "/restore" + (version ? "?version=" + version : ""), { method: "POST" })
          .then(function () { setRemoved(null); return load(); }).then(function () { open("n:" + id); }).catch(function (e) { setMsg(String(e.message || e)); });
      }
      // Full screen: the map covers the whole window; the page behind it does not scroll.
      useEffect(function () {
        if (!full) return;
        var was = document.body.style.overflow; document.body.style.overflow = "hidden";
        function key(e) { if (e.key === "Escape") setFull(false); }
        window.addEventListener("keydown", key);
        return function () { document.body.style.overflow = was; window.removeEventListener("keydown", key); };
      }, [full]);
      useEffect(function () { var t = setTimeout(function () { if (G.current && G.current.refit) G.current.refit(); }, 60); return function () { clearTimeout(t); }; }, [full]);
      if (err && !data) return h("div", { className: "sb-wrap" }, h("div", { className: "sb-title" }, "Brain"), h("div", { className: "sb-empty" }, err));
      if (!data) return h("div", { className: "sb-wrap" }, h("div", { className: "sb-title" }, "Brain"), h("div", { className: "sb-empty" }, "Loading…"));
      var notes = data.nodes.filter(function (n) { return n.k === "note"; });
      var recent = notes.slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 12);
      var n = item && item.note;
      function chip(k, label) {
        var on = kinds[k] !== false;
        return h("button", { type: "button", className: "sb-chip" + (on ? " sb-chip-on" : ""), "aria-pressed": on, onClick: function () { var m = Object.assign({}, kinds); m[k] = !on; if (k === "file") m.pfile = !on; setKinds(m); } }, label);
      }
      var sheet = full && !!(edit || removed || imp || item), pcls = "sb-panel" + (sheet ? " sb-sheet" : "");
      var panel = edit ? h("div", { className: pcls },
          h("div", { className: "sb-ph" }, edit.id ? "Change this note" : "New note"),
          h("label", { className: "sb-f" }, h("span", null, "Title"), h("input", { className: "sb-in", value: edit.title, onChange: function (e) { setEdit(Object.assign({}, edit, { title: e.target.value })); } })),
          h("label", { className: "sb-f" }, h("span", null, "Text. Link to another note by writing [[its title]]."),
            h("textarea", { className: "sb-in sb-ta", rows: 12, value: edit.body, onChange: function (e) { setEdit(Object.assign({}, edit, { body: e.target.value })); } })),
          h("label", { className: "sb-f" }, h("span", null, "Tags (optional)"), h("input", { className: "sb-in", value: edit.tags, onChange: function (e) { setEdit(Object.assign({}, edit, { tags: e.target.value })); } })),
          h("label", { className: "sb-check" }, h("input", { type: "checkbox", checked: !!edit.private, onChange: function (e) { setEdit(Object.assign({}, edit, { private: e.target.checked })); } }),
            h("span", null, "Only I can see this. My agents cannot read or find it.")),
          msg ? h("div", { className: "sb-msg sb-err" }, msg) : null,
          h("div", { className: "sb-row" }, h("button", { type: "button", className: "sb-btn sb-ghost", onClick: function () { setEdit(null); setMsg(null); } }, "Cancel"),
            h("button", { type: "button", className: "sb-btn", onClick: save }, "Save note")))
        : imp ? h("div", { className: pcls },
          h("div", { className: "sb-ph" }, "Bring in a vault", h("button", { type: "button", className: "sb-x", "aria-label": "Close", onClick: function () { setImp(null); setMsg(null); } }, "✕")),
          imp.done ? h("div", null,
              h("div", { className: "sb-msg sb-ok" }, "Done. " + imp.done.author + "'s notes: " + impLine(imp.done.counts) + "."),
              h("div", { className: "sb-row", style: { marginTop: 10 } }, h("button", { type: "button", className: "sb-btn", onClick: function () { setImp(null); setWho(imp.done.author); } }, "Show them on the map")))
          : h("div", { className: "sb-imp" },
              h("div", { className: "sb-empty" }, "Zip the vault folder (an Obsidian vault, or any folder of .md notes) and choose the zip. Only the notes come in; pictures and attachments are left out. Anything that looks like a password or key is removed on the way in."),
              h("label", { className: "sb-f" }, h("span", null, "The zip"),
                h("input", { className: "sb-in", type: "file", accept: ".zip,application/zip", onChange: function (e) { setImp(Object.assign({}, imp, { file: e.target.files[0] || null, preview: null })); } })),
              h("label", { className: "sb-f" }, h("span", null, "Whose notes are these? They show in that colour on the map."),
                h("select", { className: "sb-in", value: imp.author, onChange: function (e) { setImp(Object.assign({}, imp, { author: e.target.value, preview: null })); } },
                  h("option", { value: "" }, "Choose…"), h("option", { value: "You" }, "Mine"),
                  (props_agents(data)).map(function (a) { return h("option", { key: a, value: a }, a); }),
                  h("option", { value: "__other" }, "Someone else…"))),
              imp.author === "__other" ? h("label", { className: "sb-f" }, h("span", null, "Their name"), h("input", { className: "sb-in", value: imp.other || "", onChange: function (e) { setImp(Object.assign({}, imp, { other: e.target.value, preview: null })); } })) : null,
              h("label", { className: "sb-check" }, h("input", { type: "checkbox", checked: !!imp.private, onChange: function (e) { setImp(Object.assign({}, imp, { private: e.target.checked })); } }),
                h("span", null, "Keep these only for me. My agents cannot read or find them.")),
              imp.preview ? h("div", { className: "sb-msg sb-info" },
                h("div", null, h("b", null, "This would bring in: "), impLine(imp.preview.counts) + "."),
                imp.preview.counts.cleaned ? h("div", null, (imp.preview.counts.cleaned === 1 ? "1 note holds" : imp.preview.counts.cleaned + " notes hold") + " something that looks like a password or key. It will be removed on the way in.") : null,
                imp.preview.counts.empty + imp.preview.counts.long ? h("div", null, "Empty or over-long files skipped or cut short: " + (imp.preview.counts.empty + imp.preview.counts.long) + ".") : null,
                imp.preview.counts.other_files ? h("div", null, "Other files left out (pictures, settings): " + imp.preview.counts.other_files + ".") : null,
                imp.preview.sample.length ? h("div", { className: "sb-meta" }, "For example: " + imp.preview.sample.join(", ")) : null) : null,
              msg ? h("div", { className: "sb-msg sb-err" }, msg) : null,
              h("div", { className: "sb-row" },
                h("button", { type: "button", className: "sb-btn sb-ghost", disabled: imp.busy, onClick: function () { impSend(false); } }, imp.busy && !imp.preview ? "Checking…" : "Check the zip"),
                imp.preview && (imp.preview.counts["new"] + imp.preview.counts.updated + imp.preview.counts.renamed) ? h("button", { type: "button", className: "sb-btn", disabled: imp.busy, onClick: function () { impSend(true); } },
                  imp.busy ? "Bringing them in…" : "Bring in " + (imp.preview.counts["new"] + imp.preview.counts.updated + imp.preview.counts.renamed) + " notes") : null)))
        : removed ? h("div", { className: pcls },
          h("div", { className: "sb-ph" }, "Removed notes", h("button", { type: "button", className: "sb-x", "aria-label": "Close", onClick: function () { setRemoved(null); } }, "✕")),
          removed.length ? removed.map(function (r) {
            return h("div", { className: "sb-li", key: r.id }, h("div", null, h("div", { className: "sb-li-t" }, r.title), h("div", { className: "sb-meta" }, "By " + (r.who || "you") + " · removed " + when(r.at))),
              h("button", { type: "button", className: "sb-btn sb-ghost", onClick: function () { restore(r.id); } }, "Bring back"));
          }) : h("div", { className: "sb-empty" }, "Nothing has been removed in the last 30 days."))
        : item ? h("div", { className: pcls },
          h("div", { className: "sb-ph" }, h("span", { className: "sb-kind" }, n ? "Note" : KIND[item.kind] || (item.kind === "file" ? "File" : item.kind === "project" ? "Project note or file" : "")),
            h("button", { type: "button", className: "sb-x", "aria-label": "Close", onClick: function () { open(null); } }, "✕")),
          h("div", { className: "sb-pt" }, n ? n.title : item.title),
          item.loading ? h("div", { className: "sb-empty" }, "Loading…") : item.error ? h("div", { className: "sb-msg sb-err" }, item.error)
          : n ? h("div", null,
              h("div", { className: "sb-meta" }, h("span", { className: "sb-dot", style: { background: color(n.author) } }), (n.author || "You") + " · updated " + when(n.updated_at),
                n.task_key ? " · task " + n.task_key : "", n.project ? " · project " + n.project : ""),
              h("div", { className: "sb-badges" }, n.private ? h("span", { className: "sb-badge" }, "Only you can see this") : null,
                n.outside ? h("span", { className: "sb-badge sb-badge-warn" }, "Includes text from outside the business") : null,
                n.pinned ? h("span", { className: "sb-badge" }, "Pinned") : null, n.tags ? n.tags.split(" ").map(function (t) { return h("span", { className: "sb-tag", key: t }, "#" + t); }) : null),
              h(Body, { text: n.body, onLink: byTitle }),
              item.linked_from && item.linked_from.length ? h("div", { className: "sb-sec" }, h("div", { className: "sb-sech" }, "Linked from"),
                item.linked_from.map(function (l) { return h("button", { type: "button", className: "sb-wl sb-wl-row", key: l.ref, onClick: function () { open(l.ref); if (G.current) G.current.focus(l.ref); } }, l.title); })) : null,
              msg ? h("div", { className: "sb-msg sb-err" }, msg) : null,
              h("div", { className: "sb-row sb-row-wrap" },
                h("button", { type: "button", className: "sb-btn", onClick: function () { setMsg(null); setEdit({ id: n.id, title: n.title, body: n.body, tags: n.tags, private: !!n.private }); } }, "Change"),
                h("button", { type: "button", className: "sb-btn sb-ghost", onClick: function () { flag(n, "private"); } }, n.private ? "Let agents see it" : "Make it only mine"),
                h("button", { type: "button", className: "sb-btn sb-ghost", onClick: function () { flag(n, "pinned"); } }, n.pinned ? "Unpin" : "Pin"),
                h("button", { type: "button", className: "sb-btn sb-ghost sb-danger", onClick: function () { remove(n); } }, "Remove")),
              item.versions && item.versions.length ? h("div", { className: "sb-sec" }, h("div", { className: "sb-sech" }, "Earlier versions"),
                item.versions.slice(0, 8).map(function (v) {
                  return h("div", { className: "sb-li", key: v.id }, h("div", { className: "sb-meta" }, "Before " + (v.by || "someone") + " changed it, " + when(v.at)),
                    h("button", { type: "button", className: "sb-btn sb-ghost", onClick: function () { restore(n.id, v.id); } }, "Put this back"));
                })) : null)
          : item.text ? h("div", null,
              h("div", { className: "sb-meta" }, h("span", { className: "sb-dot", style: { background: color(item.who) } }), (item.who || "Someone") + " · " + when(item.at) + " · " + item.where),
              h("div", { className: "sb-body" }, item.text),
              h("a", { className: "sb-btn sb-ghost sb-a", href: item.open }, item.kind === "file" ? "Open the Files page" : "Open the Projects page"))
          : h("div", { className: "sb-empty" }, item.kind === "ghost" ? "A note links to this title, but nobody has written it yet. The notes that mention it are the lit dots."
              : item.kind === "task" ? "A task. The lit dots are the notes and files that came from it." : item.kind === "folder" ? "A folder from a vault that was brought in. The lit dots are the notes that sat in it." : "A project. The lit dots are its notes and files."))
        : h("div", { className: pcls },
          h("div", { className: "sb-ph" }, "Recent notes"),
          recent.length ? recent.map(function (r) {
            return h("button", { type: "button", className: "sb-li sb-li-btn", key: r.id, onClick: function () { open(r.id); if (G.current) G.current.focus(r.id); } },
              h("span", { className: "sb-dot", style: { background: color(r.who) } }), h("span", { className: "sb-li-t" }, r.label), h("span", { className: "sb-meta" }, r.who + " · " + when(r.at)));
          }) : h("div", { className: "sb-empty" }, "No notes yet. Your agents add a note when they learn something worth keeping, and you can write one with New note. The dots you see now are the files and project notes the team already has."),
          msg ? h("div", { className: "sb-msg sb-ok" }, msg) : null,
          data.removed ? h("button", { type: "button", className: "sb-link", onClick: function () { api("/brain/removed").then(function (j) { setRemoved(j.notes || []); }).catch(function (e) { setMsg("Could not load the removed notes: " + String(e.message || e)); }); } }, "Removed notes (" + data.removed + ")") : null);

      return h("div", { className: "sb-wrap" },
        h("div", { className: "sb-head" },
          h("div", null, h("div", { className: "sb-title" }, "Brain"),
            h("div", { className: "sb-sub" }, "What your team knows, and how it connects. Each dot is a note or a file, coloured by who wrote it. A dot pulses when an agent reads it or adds to it.")),
          h("div", { className: "sb-head-r" },
            h("input", { className: "sb-in sb-search", type: "search", placeholder: "Search the Brain", "aria-label": "Search the Brain", value: q, onChange: function (e) { search(e.target.value); } }),
            h("button", { type: "button", className: "sb-btn", onClick: function () { setRemoved(null); setImp(null); setMsg(null); setEdit({ id: null, title: "", body: "", tags: "", private: false }); } }, "New note"),
            h("button", { type: "button", className: "sb-btn sb-ghost", onClick: function () { setRemoved(null); setEdit(null); setMsg(null); setImp({ author: "", private: false }); } }, "Bring in a vault"),
            h("a", { className: "sb-btn sb-ghost", href: "/api/connectors/brain/export", download: "brain-vault.zip", title: "A copy of every note as a folder you can open in Obsidian" }, "Download for Obsidian"))),
        learn && learn.this ? h("div", { className: "sb-learn", role: "group", "aria-label": "What the team learned this week" },
          h("div", { className: "sb-learn-h" }, "LEARNING, LAST 7 DAYS"),
          h("div", { className: "sb-learn-row" },
            learnStat(learn.this.lessons, learn.last.lessons, "lessons saved", "Something an agent learned while finishing a task, or a proposal you said no to. " + (learn.lessons_total || 0) + " in all."),
            learnStat(learn.this.recalls, learn.last.recalls, "tasks started with notes", "New tasks that were handed related notes from the Brain before the agent began."),
            learnStat(learn.this.agents, learn.last.agents, "agents used the Brain", "Agents that searched, read or added to the Brain themselves."),
            learn.this.asks === undefined ? null : learnStat(learn.this.asks, learn.last.asks, "questions reached you", "Fewer is better: it means the team needed you less.", true)),
          (learn.recent || []).length ? h("div", { className: "sb-learn-new" }, h("span", { className: "sb-learn-l" }, "Latest: "),
            learn.recent.slice(0, 3).map(function (r, i) { return h("button", { type: "button", key: r.ref, className: "sb-link sb-learn-a", onClick: function () { open(r.ref); if (G.current) G.current.focus(r.ref); } },
              (i ? " · " : "") + r.title.replace(/^(Lesson|Owner said no) - /, "")); }))
            : h("div", { className: "sb-learn-new" }, "No lessons yet. They appear here as agents finish tasks and as you decline proposals."),
          learn.review ? h("div", { className: "sb-learn-new" },
            h("span", { className: "sb-learn-l" }, "Daily tidy-up: "),
            learn.review.enabled ? (learn.review.lead ? learn.review.lead + " merges duplicate lessons and retires wrong ones once a day, when at least " + learn.review.min + " new ones have come in. "
                : "on, but there is no lead agent (the CEO role) to do it yet. ") : "off. Lessons are kept as agents write them. ",
            h("button", { type: "button", className: "sb-link sb-learn-a", "aria-pressed": !!learn.review.enabled, onClick: function () {
              api("/brain/learning/review", { method: "PUT", body: JSON.stringify({ enabled: !learn.review.enabled }) }).then(setLearn).catch(function (e) { setMsg(String(e.message || e)); }); } },
              learn.review.enabled ? "Turn off" : "Turn on")) : null) : null,
        h("div", { className: "sb-bar" },
          h("button", { type: "button", className: "sb-chip" + (!who ? " sb-chip-on" : ""), "aria-pressed": !who, onClick: function () { setWho(""); } }, "Everyone"),
          data.agents.map(function (a) {
            return h("button", { type: "button", key: a, className: "sb-chip" + (who === a ? " sb-chip-on" : ""), "aria-pressed": who === a, onClick: function () { setWho(who === a ? "" : a); } },
              h("span", { className: "sb-dot", style: { background: color(a) } }), a);
          }),
          h("span", { className: "sb-gap" }), chip("note", "Notes"), chip("pnote", "Project notes"), chip("file", "Files")),
        h("div", { className: "sb-main" },
          h("div", { className: "sb-stage" + (full ? " sb-stage-full" : "") },
            h(Graph, { handle: G, color: color, selected: sel, who: who, kinds: kinds, hits: hits, calm: calm, onPick: open, onHover: setHover }),
            h("div", { className: "sb-zoom" }, h("button", { type: "button", "aria-label": "Zoom in", onClick: function () { G.current.zoom(1.3); } }, "+"), h("button", { type: "button", "aria-label": "Zoom out", onClick: function () { G.current.zoom(1 / 1.3); } }, "−"),
              h("button", { type: "button", className: "sb-space", title: "Spread the notes out", "aria-label": "Spread the notes out", onClick: function () { G.current.space(1.3); } },
                h("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M3 12h7M21 12h-7M6 9l-3 3 3 3M18 9l3 3-3 3" }))),
              h("button", { type: "button", className: "sb-space sb-space-in", title: "Bring the notes closer", "aria-label": "Bring the notes closer", onClick: function () { G.current.space(1 / 1.3); } },
                h("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" }, h("path", { d: "M2 12h8M22 12h-8M7 9l3 3-3 3M17 9l-3 3 3 3" }))),
              h("button", { type: "button", className: "sb-full", "aria-pressed": full, title: full ? "Leave full screen" : "Full screen", "aria-label": full ? "Leave full screen" : "Show the map full screen",
                onClick: function () { setFull(!full); } },
                h("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" },
                  full ? h("path", { d: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" }) : h("path", { d: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" }))),
              h("button", { type: "button", className: "sb-calm", "aria-pressed": calm, title: calm ? "Let the map move" : "Hold the map still", "aria-label": calm ? "Let the map move" : "Hold the map still",
                onClick: function () { var v = !calm; setCalm(v); try { localStorage.setItem("sb-calm", v ? "1" : "0"); } catch (e) {} } }, calm ? "▶" : "❚❚")),
            full ? h("div", { className: "sb-fullbar" },
              h("input", { className: "sb-in", type: "search", placeholder: "Search the Brain", "aria-label": "Search the Brain", value: q, onChange: function (e) { search(e.target.value); } }),
              h("select", { className: "sb-in", "aria-label": "Whose notes to show", value: who, onChange: function (e) { setWho(e.target.value); } },
                h("option", { value: "" }, "Everyone"), data.agents.map(function (a) { return h("option", { key: a, value: a }, a); }))) : null,
            hover ? h("div", { className: "sb-tip" }, h("b", null, hover.label), h("span", null, " · " + (KIND[hover.k] || "") + (hover.who ? " · " + hover.who : ""))) : null,
            h("div", { className: "sb-key" }, "● note   ■ file   ◇ project or folder   ○ task   ┄ only you / not written yet"),
            feed.length ? h("div", { className: "sb-feed", role: "log", "aria-live": "polite" }, feed.map(function (e) {
              return h("div", { key: e.id }, h("span", { className: "sb-dot", style: { background: color(e.who) } }), (e.who || "Someone") + " " + (DID[e.action] || e.action) + (e.detail ? " “" + e.detail + "”" : " a note") + " · " + when(e.at));
            })) : null),
          full ? null : panel),
        sheet ? h("div", { className: "sb-sheetwrap" }, panel) : null);
    }

    try { PLUGINS.register("suburban-brain", Brain); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, e); } catch (e2) {} }
  });
})();
