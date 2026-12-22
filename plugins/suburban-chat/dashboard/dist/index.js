(function () {
  "use strict";
  var TAG = "[suburban-chat]";

  function whenReady(cb, tries) {
    tries = tries || 0;
    var P = window.__HERMES_PLUGINS__, S = window.__HERMES_PLUGIN_SDK__;
    if (P && S && S.React) { cb(P, S); return; }
    if (tries > 200) { try { console.warn(TAG, "SDK not ready"); } catch (e) {} return; }
    setTimeout(function () { whenReady(cb, tries + 1); }, 50);
  }

  whenReady(function (PLUGINS, SDK) {
    var h = SDK.React.createElement;
    var useState = SDK.hooks.useState, useEffect = SDK.hooks.useEffect, useRef = SDK.hooks.useRef;
    var api = SDK.api;

    function arr(x) { return Array.isArray(x) ? x : ((x && (x.sessions || x.messages || x.items || x.data || x.profiles)) || []); }
    function extractText(c) {
      if (c == null) return "";
      if (typeof c === "string") return c;
      if (Array.isArray(c)) return c.map(function (p) { return typeof p === "string" ? p : ((p && (p.text || p.content)) || ""); }).join("");
      if (typeof c === "object") return c.text || c.content || "";
      return String(c);
    }
    function ts(s) { return new Date(s.last_activity_at || s.started_at || s.created_at || 0).getTime() || 0; }
    function when(t) { try { if (t == null) return ""; return typeof t === "number" ? SDK.utils.timeAgo(t) : SDK.utils.isoTimeAgo(t); } catch (e) { return ""; } }
    // A conversation that stopped on an unanswered step long ago is not "working".
    function msgFresh(m) {
      var t = m && m.timestamp;
      if (t == null || t === "") return true;
      var ms = typeof t === "number" ? (t < 1e12 ? t * 1000 : t) : new Date(t).getTime();
      return !ms || (Date.now() - ms) < 15 * 60 * 1000;
    }
    function wsProto() { return location.protocol === "https:" ? "wss" : "ws"; }
    function sessTitle(s) { return (s.title && s.title.trim()) || (s.last_activity_description && s.last_activity_description.trim()) || "New conversation"; }

    // Escapes quotes too: without &quot;/&#39; a markdown link could close the
    // href attribute and inject event handlers (onfocus/onmouseover) that run in
    // the dashboard origin — reachable via prompt injection.
    function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
    // Turning an answer into HTML is the costly part of drawing a chat, and the page
    // redraws on every keystroke and every check for new messages. Each answer is
    // converted once and remembered.
    var mdCache = {}, mdCount = 0;
    function mdToHtml(src) {
      if (!src) return "";
      var k = String(src);
      if (Object.prototype.hasOwnProperty.call(mdCache, k)) return mdCache[k];
      if (mdCount > 400) { mdCache = {}; mdCount = 0; }
      mdCount++;
      return (mdCache[k] = mdRender(k));
    }
    var FILE_PATH = "/api/connectors/chat/files/";
    // A picture in an answer, with what the owner can do with it underneath.
    function picHtml(url, alt, join) {
      join = join || "?";
      return '<div class="scc-picwrap"><a class="scc-piclink" href="' + url + '" target="_blank" rel="noopener" title="Open full size"><img class="scc-pic" loading="lazy" alt="' + alt + '" src="' + url + '"></a>'
        + '<div class="scc-picacts"><a class="scc-picbtn" href="' + url + join + 'download=1" download>Download</a>'
        + '<button type="button" class="scc-picbtn" data-scc-say="Please make a different version of that image.">Try another version</button>'
        + '<button type="button" class="scc-picbtn" data-scc-fill="Change that image: ">Change something</button></div></div>';
    }
    function vidHtml(url, name) {
      return '<div class="scc-picwrap"><video class="scc-pic scc-vid" controls preload="metadata" playsinline src="' + url + '" aria-label="' + name + '"></video>'
        + '<div class="scc-picacts"><a class="scc-picbtn" href="' + url + '?download=1" download>Download</a>'
        + '<button type="button" class="scc-picbtn" data-scc-say="Please make a different version of that video.">Try another version</button>'
        + '<button type="button" class="scc-picbtn" data-scc-fill="Change that video: ">Change something</button></div></div>';
    }
    // ---- The voice orb: a drawn light that moves with real sound. While the owner talks it follows
    // the microphone; while the agent talks it follows the loudness of the reply being played; while
    // the agent thinks it turns slowly. props.level() returns 0..1 for the current moment.
    var ORB_HUE = { listen: [37, 201, 238], speak: [140, 236, 255], think: [255, 196, 110] };
    function Orb(props) {
      var cv = useRef(null), pr = useRef(props); pr.current = props;
      useEffect(function () {
        var c = cv.current; if (!c || !c.getContext) return;
        var g = c.getContext("2d"), raf = 0, lvl = 0, col = ORB_HUE.think.slice(), t0 = performance.now(), spin = 0, last = t0;
        var still = false; try { still = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
        var dots = []; for (var i = 0; i < 44; i++) dots.push({ a: Math.random() * 6.283, r: 1.35 + Math.random() * 0.95, s: (Math.random() - 0.5) * 0.5, z: 0.5 + Math.random() });
        function rgba(a) { return "rgba(" + (col[0] | 0) + "," + (col[1] | 0) + "," + (col[2] | 0) + "," + Math.max(0, Math.min(1, a)).toFixed(3) + ")"; }
        function frame(now) {
          var p = pr.current, mode = p.mode || "think", w = c.clientWidth, hgt = c.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
          if (c.width !== Math.round(w * dpr) || c.height !== Math.round(hgt * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(hgt * dpr); }
          var t = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
          var want = 0; try { want = Math.max(0, Math.min(1, +p.level() || 0)); } catch (e) {}
          if (still) { want = mode === "think" ? 0.15 : 0.4; t = 0; }
          lvl += (want - lvl) * (want > lvl ? 0.45 : 0.12);
          var hue = ORB_HUE[mode] || ORB_HUE.think; for (var k = 0; k < 3; k++) col[k] += (hue[k] - col[k]) * 0.08;
          spin += dt * (mode === "think" ? 1.5 : 0.35 + lvl * 0.9);
          g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hgt);
          var cx = w / 2, cy = hgt / 2, R = Math.min(w, hgt) * 0.2, breathe = still ? 0 : Math.sin(t * 1.6) * 0.03, core = R * (0.86 + breathe + lvl * 0.34), a, j, r, x, y;
          var halo = g.createRadialGradient(cx, cy, core * 0.4, cx, cy, R * 2.45);
          halo.addColorStop(0, rgba(0.30 + lvl * 0.35)); halo.addColorStop(0.45, rgba(0.10 + lvl * 0.14)); halo.addColorStop(1, rgba(0));
          g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 2.45, 0, 6.2832); g.fill();
          g.lineCap = "round";
          for (j = 0; j < 3; j++) {                                    // rings that ripple with the sound
            g.beginPath();
            for (a = 0; a <= 96; a++) {
              var th = a / 96 * 6.2832;
              r = R * (1.22 + j * 0.2) + Math.sin(th * (3 + j) + t * (0.9 + j * 0.35)) * R * 0.03 * (1 + lvl * 5)
                + Math.sin(th * (8 + j * 3) - t * 2.3) * R * 0.11 * lvl;
              x = cx + Math.cos(th + spin * (j % 2 ? -0.4 : 0.3)) * r; y = cy + Math.sin(th + spin * (j % 2 ? -0.4 : 0.3)) * r;
              if (a) g.lineTo(x, y); else g.moveTo(x, y);
            }
            g.closePath(); g.strokeStyle = rgba(0.62 - j * 0.17 + lvl * 0.2); g.lineWidth = 1.6 - j * 0.3; g.stroke();
          }
          for (j = 0; j < 2; j++) {                                    // two arcs that turn; faster while thinking
            r = R * (1.95 + j * 0.22); a = spin * (j ? -1 : 1.3) + j * 2;
            g.beginPath(); g.arc(cx, cy, r, a, a + 1.1 + j * 0.5); g.strokeStyle = rgba(0.5 - j * 0.15); g.lineWidth = 2; g.stroke();
            g.beginPath(); g.arc(cx, cy, r, a + 3.3, a + 3.9); g.strokeStyle = rgba(0.28); g.lineWidth = 2; g.stroke();
          }
          for (j = 0; j < dots.length; j++) {                          // motes drifting round it
            var d = dots[j]; a = d.a + (still ? 0 : t * d.s); r = R * (d.r + lvl * 0.3 * d.z);
            g.fillStyle = rgba(0.20 + 0.5 * d.z * (0.35 + lvl)); g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.8 + d.z * 0.9, 0, 6.2832); g.fill();
          }
          var body = g.createRadialGradient(cx - core * 0.25, cy - core * 0.3, core * 0.05, cx, cy, core);
          body.addColorStop(0, "rgba(255,255,255," + (0.92).toFixed(2) + ")"); body.addColorStop(0.35, rgba(0.95)); body.addColorStop(1, "rgba(10,40,70,0.92)");
          g.shadowColor = rgba(0.9); g.shadowBlur = 18 + lvl * 46;
          g.fillStyle = body; g.beginPath(); g.arc(cx, cy, core, 0, 6.2832); g.fill(); g.shadowBlur = 0;
          if (!still) raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);
        var iv = still ? setInterval(function () { frame(performance.now()); }, 500) : 0;
        return function () { cancelAnimationFrame(raf); if (iv) clearInterval(iv); };
      }, []);
      return h("canvas", { ref: cv, className: "scc-orb", "aria-hidden": "true" });
    }
    // How loud a clip is, moment by moment (25 values a second, 0..1), so the orb can move with it
    // without the sound itself being routed anywhere new.
    function loudness(blob, done) {
      try {
        var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC || !blob.arrayBuffer) return;
        blob.arrayBuffer().then(function (ab) {
          new OC(1, 1, 44100).decodeAudioData(ab, function (buf) {
            var d = buf.getChannelData(0), step = Math.max(1, Math.round(buf.sampleRate / 25)), env = [], top = 0, i, j, sum;
            for (i = 0; i < d.length; i += step) { sum = 0; for (j = i; j < i + step && j < d.length; j += 4) sum += d[j] * d[j]; var v = Math.sqrt(sum / (step / 4)); env.push(v); if (v > top) top = v; }
            if (top > 0) for (i = 0; i < env.length; i++) env[i] = Math.min(1, env[i] / (top * 0.7));
            done(env);
          }, function () {});
        }).catch(function () {});
      } catch (e) {}
    }
    // ---- Voice settings: a panel inside Chat. Listening and the built-in voice are free and local;
    // the paid voice needs the owner's own ElevenLabs key, pasted here and never shown again.
    function VoicePanel(props) {
      var s;
      s = useState(null);  var d = s[0], setD = s[1];
      s = useState("");    var key = s[0], setKey = s[1];
      s = useState("");    var busy = s[0], setBusy = s[1];
      s = useState("");    var msg = s[0], setMsg = s[1];
      s = useState(false); var sure = s[0], setSure = s[1];
      function call(method, path, body) {
        return fetch("/api/connectors/chat/voice/" + path, { method: method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined })
          .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {} if (!r.ok) throw new Error(j.detail || j.error || "That did not save. Try again."); return j; }); });
      }
      useEffect(function () { call("GET", "settings").then(setD).catch(function (e) { setMsg(String(e.message || e)); }); }, []);
      useEffect(function () { function esc(e) { if (e.key === "Escape") props.onClose(); } document.addEventListener("keydown", esc); return function () { document.removeEventListener("keydown", esc); }; }, []);
      function save(patch, tag) {
        setBusy(tag || "save"); setMsg("");
        return call("POST", "settings", patch).then(function (x) { setBusy(""); setD(x); setKey(""); return x; }).catch(function (e) { setBusy(""); setMsg(String(e.message || e)); });
      }
      function removeKey() {
        if (!sure) { setSure(true); setTimeout(function () { setSure(false); }, 6000); return; }
        setBusy("rm"); call("DELETE", "settings/key").then(function (x) { setBusy(""); setSure(false); call("GET", "settings").then(setD); }).catch(function (e) { setBusy(""); setMsg(String(e.message || e)); });
      }
      function row(label, control, hint) { return h("label", { className: "scc-vrow" }, h("span", { className: "scc-vlabel" }, label), control, hint ? h("span", { className: "scc-vhint" }, hint) : null); }
      var paid = d ? d.paid : null;
      return h("div", { className: "scc-vback", onClick: function (e) { if (e.target === e.currentTarget) props.onClose(); } },
        h("div", { className: "scc-vpanel", role: "dialog", "aria-modal": "true", "aria-label": "Voice settings" },
          h("div", { className: "scc-vhead" }, h("div", { className: "scc-vtitle" }, "Voice settings"),
            h("button", { type: "button", className: "scc-chip-x", "aria-label": "Close", onClick: props.onClose }, "✕")),
          !d ? h("div", { className: "scc-vhint" }, msg || "Loading…") : h("div", { className: "scc-vbody" },
            row("Voice", h("select", { className: "scc-vin", value: d.on ? "on" : "off", onChange: function (e) { save({ on: e.target.value === "on" }); } },
              h("option", { value: "on" }, "On"), h("option", { value: "off" }, "Off")), "Turns the microphone button and spoken replies on or off."),
            !d.local_ready && !d.local_voices.length ? h("div", { className: "scc-vnote" }, "The built-in voice service is not running on this install. It is started when the install is updated.") : null,
            row("Listening", h("select", { className: "scc-vin", value: d.stt, onChange: function (e) { save({ stt: e.target.value }); } },
              h("option", { value: "local" }, "Built in (free, stays on this server)"), h("option", { value: "api", disabled: !paid.has_key }, "ElevenLabs (paid, needs your key)")),
              "How your recording is turned into text."),
            row("Speaking", h("select", { className: "scc-vin", value: d.tts, onChange: function (e) { save({ tts: e.target.value }); } },
              h("option", { value: "local" }, "Built in (free)"), h("option", { value: "elevenlabs", disabled: !paid.has_key }, "ElevenLabs (paid, most lifelike)")),
              d.tts === "elevenlabs" ? "If ElevenLabs cannot answer, the built-in voice speaks instead." : "Add an ElevenLabs key below for a more lifelike voice."),
            d.local_voices.length ? row("Built-in voice", h("select", { className: "scc-vin", value: d.local_voice || d.local_voices[0], onChange: function (e) { save({ local_voice: e.target.value }); } },
              d.local_voices.map(function (v) { return h("option", { key: v, value: v }, v.replace(/^[a-z]{2}_[A-Z]{2}-/, "").replace(/-(low|medium|high)$/, "").replace(/^./, function (c) { return c.toUpperCase(); })); }))) : null,
            h("div", { className: "scc-vsec" }, "ElevenLabs (optional, paid)"),
            paid.has_key ? h("div", { className: "scc-vbody" },
              paid.note ? h("div", { className: "scc-vnote" }, paid.note) : null,
              (paid.voices || []).length ? row("ElevenLabs voice", h("select", { className: "scc-vin", value: paid.voice || paid.voices[0].id, onChange: function (e) { save({ paid_voice: e.target.value }); } },
                paid.voices.map(function (v) { return h("option", { key: v.id, value: v.id }, v.name); })), "The voices in your ElevenLabs account. Add more there and they appear here.") : null,
              row("Style", h("select", { className: "scc-vin", value: paid.model, onChange: function (e) { save({ paid_model: e.target.value }); } },
                paid.models.map(function (m) { return h("option", { key: m.id, value: m.id }, m.name); })), "At most " + Math.round(paid.per_day / 1000) + ",000 characters a day go to the paid voice; after that the built-in voice speaks."),
              h("div", { className: "scc-vacts" }, h("span", { className: "scc-vhint" }, "A key is saved."),
                h("button", { type: "button", className: "scc-hbtn", disabled: busy === "rm", onClick: removeKey }, sure ? "Press again to remove" : "Remove key")))
            : h("div", { className: "scc-vbody" },
              row("ElevenLabs API key", h("input", { className: "scc-vin", type: "password", autoComplete: "off", value: key, onChange: function (e) { setKey(e.target.value); } }),
                "Create it in your ElevenLabs account. It is checked, stored encrypted and never shown again. Each reply costs about a cent or two, billed by ElevenLabs."),
              h("div", { className: "scc-vacts" },
                h("button", { type: "button", className: "scc-send", disabled: !key.trim() || busy === "key", onClick: function () { save({ key: key.trim(), tts: "elevenlabs" }, "key"); } }, busy === "key" ? "Checking…" : "Save and use this voice"))),
            msg ? h("div", { className: "scc-vnote scc-vbad", role: "alert" }, msg) : null)));
    }

    function mdRender(src) {
      var text = String(src), blocks = [], pics = [];
      text = text.replace(/```[a-zA-Z0-9]*\n?([\s\S]*?)```/g, function (_, code) { blocks.push(code.replace(/\n$/, "")); return "\u0000C" + (blocks.length - 1) + "\u0000"; });
      text = esc(text);
      // The same for a file kept in the chat-files folder.
      text = text.replace(/(?:(?:Image|Picture)?\s*saved (?:at|to):?\s*)?`?\/opt\/data\/chat-files\/(\d{1,12})-[A-Za-z0-9._-]+\.(?:png|jpe?g|webp|gif)`?/gi, function (_, id) {
        pics.push(picHtml(FILE_PATH + id, "Image"));
        return "\n\u0000P" + (pics.length - 1) + "\u0000\n";
      });
      // A picture the assistant made or edited and saved in its own files: it reports
      // a path on the server, which the owner cannot open. Show the picture in its
      // place. The server only ever returns real image files for these.
      text = text.replace(/(?:(?:Image|Picture|File)?\s*saved (?:at|to|as):?\s*)?(?:MEDIA:)?`?(\/opt\/data\/[A-Za-z0-9][A-Za-z0-9._\/-]{0,300}\.(?:png|jpe?g|webp|gif))`?/gi, function (_, path) {
        pics.push(picHtml("/api/connectors/chat/image?path=" + encodeURIComponent(path), "Image", "&amp;"));
        return "\n\u0000P" + (pics.length - 1) + "\u0000\n";
      });
      // Pictures the assistant made or was given. Only this install's own chat-file
      // address is ever drawn as an image; any host written in front of it is dropped.
      text = text.replace(/!?\[([^\]]*)\]\((?:https?:\/\/[^\s)\/]+)?\/api\/connectors\/chat\/files\/(\d{1,12})(?:\?[^\s)]*)?\)/g, function (_, alt, id) {
        pics.push(/\.mp4$/i.test(alt) ? vidHtml(FILE_PATH + id, alt) : picHtml(FILE_PATH + id, alt));
        return "\n\u0000P" + (pics.length - 1) + "\u0000\n";
      });
      text = text.replace(/`([^`\n]+)`/g, function (_, c) { return "<code>" + c + "</code>"; });
      text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
      // Validate each link's URL instead of trusting the captured text: parse it,
      // allow only http/https, and re-escape the normalized href. A URL that is
      // invalid or uses any other scheme renders as plain label text.
      text = text.replace(/\[([^\]]+)\]\(([^\s)]+)\)/g, function (_, label, raw) {
        var url = raw.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
        try {
          var u = new URL(url);
          if (u.protocol !== "http:" && u.protocol !== "https:") return label;
          return '<a href="' + esc(u.href) + '" target="_blank" rel="noopener noreferrer">' + label + "</a>";
        } catch (e) { return label; }
      });
      // Tables: a header row, a |---| row, then rows. Built from text that is already
      // escaped, and swapped back in after line breaks are added.
      var tables = [];
      text = text.replace(/(^|\n)((?:[ \t]*\|[^\n]*\|[ \t]*(?:\n|$)){2,})/g, function (m, lead, block) {
        var lines = block.replace(/\n$/, "").split("\n");
        if (!/^[ \t]*\|[\s:|-]+\|[ \t]*$/.test(lines[1]) || lines[1].indexOf("-") < 0) return m;
        function cells(l) { return l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); }); }
        var head = cells(lines[0]), rows = lines.slice(2).map(cells);
        var html = '<div class="scc-tablewrap"><table class="scc-table"><thead><tr>' + head.map(function (c) { return "<th>" + c + "</th>"; }).join("") + "</tr></thead><tbody>"
          + rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + c + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
        tables.push(html);
        return lead + "\u0000T" + (tables.length - 1) + "\u0000\n";
      });
      // Blocks: headings, bullet and numbered lists, quotes, rules and paragraphs, so an
      // answer reads like a short note instead of a wall of text.
      var lines = text.split("\n"), out = [], para = [], list = null, m;
      function flushPara() { if (para.length) { out.push("<p>" + para.join("<br>") + "</p>"); para = []; } }
      function flushList() {
        if (list) { out.push("<" + list.tag + ' class="scc-list">' + list.items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</" + list.tag + ">"); list = null; }
      }
      function flush() { flushPara(); flushList(); }
      function item(tag, body) { flushPara(); if (!list || list.tag !== tag) { flushList(); list = { tag: tag, items: [] }; } list.items.push(body); }
      for (var li = 0; li < lines.length; li++) {
        var line = lines[li], t = line.trim();
        if (!t) { flush(); continue; }
        if (/^\u0000[TCP]\d+\u0000$/.test(t)) { flush(); out.push(t); continue; }
        if ((m = /^(#{1,6})\s+(.+)$/.exec(t))) { flush(); out.push('<div class="scc-h scc-h' + Math.min(m[1].length, 3) + '">' + m[2].replace(/\s*#+\s*$/, "") + "</div>"); continue; }
        if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flush(); out.push('<hr class="scc-hr">'); continue; }
        if ((m = /^[-*\u2022]\s+(.+)$/.exec(t))) { item("ul", m[1]); continue; }
        if ((m = /^\d{1,3}[.)]\s+(.+)$/.exec(t))) { item("ol", m[1]); continue; }
        if ((m = /^&gt;\s?(.*)$/.exec(t))) { flush(); out.push('<blockquote class="scc-quote">' + m[1] + "</blockquote>"); continue; }
        if (list && /^\s{2,}\S/.test(line)) { list.items[list.items.length - 1] += " " + t; continue; }   // wrapped list item
        flushList(); para.push(t);
      }
      flush();
      text = out.join("");
      text = text.replace(/\u0000T(\d+)\u0000/g, function (_, i) { return tables[+i]; });
      text = text.replace(/\u0000P(\d+)\u0000/g, function (_, i) { return pics[+i]; });
      text = text.replace(/\u0000C(\d+)\u0000/g, function (_, i) { return '<pre class="scc-code">' + esc(blocks[+i]) + "</pre>"; });
      return text;
    }

    function ChatPage() {
      var m0 = useState([]), messages = m0[0], setMessages = m0[1];
      var se0 = useState([]), sessions = se0[0], setSessions = se0[1];
      // The team's agents open a working conversation for every task. Those are listed apart
      // from the owner's own chats, and are opened to read, not to type into.
      var te0 = useState({ list: [], total: 0 }), team = te0[0], setTeam = te0[1];
      var te1 = useState(function () { try { return localStorage.getItem("scc-rail") === "team" ? "team" : "mine"; } catch (e) { return "mine"; } }), railTab = te1[0], setRailTab = te1[1];
      var te2 = useState(false), viewOnly = te2[0], setViewOnly = te2[1];
      function isTeam(x) { return !!x && (x.source === "api_server" || x.source === "cron" || String(x.id || "").indexOf("paperclip:") === 0); }
      function loadLists() {
        return fetch("/api/connectors/chat/sessions", { credentials: "same-origin" })
          .then(function (r) { if (!r.ok) throw new Error("x"); return r.json(); })
          .then(function (j) { if (!j || !Array.isArray(j.mine)) throw new Error("x"); return { mine: j.mine, team: arr(j.team), teamTotal: j.team_total || arr(j.team).length }; })
          .catch(function () {
            return Promise.resolve(api.getSessions()).then(function (ss) {
              var all = arr(ss); var t = all.filter(isTeam);
              return { mine: all.filter(function (x) { return !isTeam(x); }), team: t, teamTotal: t.length };
            });
          });
      }
      // Updates from the team: a task asked for in a chat reports back in that chat when it is
      // finished, needs the owner or is stopped. Agent OS writes these; the assistant does not.
      var up0 = useState({ unread: 0, updates: [], waiting: [] }), ups = up0[0], setUps = up0[1];
      function takeUps(j) { if (j && Array.isArray(j.updates)) { setUps({ unread: j.unread || 0, updates: j.updates, waiting: arr(j.waiting) }); try { window.dispatchEvent(new CustomEvent("sct-chat-unread", { detail: j.unread || 0 })); } catch (e) {} } }
      function loadUps() {
        return fetch("/api/connectors/chat/updates", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(takeUps).catch(function () {});
      }
      useEffect(function () {
        var t = null, alive = true;
        function go() { loadUps().then(function () { if (alive) t = setTimeout(go, document.hidden ? 30000 : 8000); }); }
        go();
        function vis() { if (!document.hidden) { clearTimeout(t); go(); } }
        document.addEventListener("visibilitychange", vis);
        return function () { alive = false; clearTimeout(t); document.removeEventListener("visibilitychange", vis); };
      }, []);
      // Arriving from the "New in Chat" notice on another page: open the chat it is about.
      useEffect(function () {
        var want = ""; try { want = sessionStorage.getItem("sct-chat-open") || ""; } catch (e) {}
        if (!want) return;
        var hit = (sessions || []).filter(function (x) { return x.id === want; })[0];
        if (!hit) return;
        try { sessionStorage.removeItem("sct-chat-open"); } catch (e) {}
        pickRail("mine"); openSession(hit);
      }, [sessions]);
            function pickRail(tab) { setRailTab(tab); try { localStorage.setItem("scc-rail", tab); } catch (e) {} }
      // On a phone there is room for the list of chats or the conversation, not both.
      var sm0 = useState("chat"), phoneView = sm0[0], setPhoneView = sm0[1];
      var a0 = useState(null), activeSid = a0[0], setActiveSid = a0[1];
      var st0 = useState("idle"), status = st0[0], setStatus = st0[1];
      var i0 = useState(""), input = i0[0], setInput = i0[1];
      // A page such as Projects can hand over the start of a question.
      useEffect(function () {
        try {
          var pre = window.sessionStorage.getItem("sct-chat-prefill");
          if (pre) { window.sessionStorage.removeItem("sct-chat-prefill"); setInput(String(pre).slice(0, 400)); }
        } catch (e) {}
      }, []);
      var p0 = useState([]), pending = p0[0], setPending = p0[1];
      var an0 = useState("Agent"), agentName = an0[0], setAgentName = an0[1];
      var mc0 = useState("idle"), mic = mc0[0], setMic = mc0[1];             // idle | asking | rec | working
      var mc1 = useState(""), micErr = mc1[0], setMicErr = mc1[1];
      var mc2 = useState(0), micSecs = mc2[0], setMicSecs = mc2[1];
      var mc3 = useState(false), canListen = mc3[0], setCanListen = mc3[1];
      var recRef = useRef(null), spokenRef = useRef(false);
      var cv0 = useState(""), conv = cv0[0], setConv = cv0[1];               // "" | "listen" | "busy"
      var convRef = useRef(null), sendRef = useRef(null);
      var vc0 = useState(false), canSpeak = vc0[0], setCanSpeak = vc0[1];
      var vc1 = useState(function () { try { return localStorage.getItem("scc-speak") !== "off"; } catch (e) { return true; } }), speakOn = vc1[0], setSpeakOn = vc1[1];
      var vc2 = useState(""), saying = vc2[0], setSaying = vc2[1];           // "" | "loading" | "playing"
      var vc3 = useState(""), sayNote = vc3[0], setSayNote = vc3[1];
      var vc4 = useState(false), showVoice = vc4[0], setShowVoice = vc4[1];
      var markRef = useRef("[spoken message: reply in two or three short plain sentences, to be read aloud]");
      var audioRef = useRef(null), armRef = useRef(null), sayAbortRef = useRef(null), saidRef = useRef({});
      var envRef = useRef(null), micBufRef = useRef(null);
      var ob0 = useState(function () { try { return localStorage.getItem("scc-orb") !== "small"; } catch (e) { return true; } }), orbBig = ob0[0], setOrbBig = ob0[1];
      var ob1 = useState(""), heard = ob1[0], setHeard = ob1[1];
      var ob2 = useState(""), spoken = ob2[0], setSpoken = ob2[1];
      function orbSize(big) { setOrbBig(big); try { localStorage.setItem("scc-orb", big ? "big" : "small"); } catch (e) {} }
      // 0..1 for this instant: the microphone while listening, the reply's own loudness while it plays.
      function orbLevel() {
        var c = convRef.current, a = audioRef.current, env = envRef.current, t = Date.now() / 1000;
        if (a && !a.paused && a.currentTime > 0 && a.duration > 0.3) {
          if (env && env.length) return env[Math.min(env.length - 1, Math.floor(a.currentTime * 25))] || 0;
          return 0.35 + 0.25 * Math.sin(t * 9) * Math.sin(t * 2.3);
        }
        if (c && c.an && c.rec && c.rec.state === "recording") {
          var b = micBufRef.current; if (!b || b.length !== c.an.fftSize) b = micBufRef.current = new Float32Array(c.an.fftSize);
          try { c.an.getFloatTimeDomainData(b); } catch (e) { return 0; }
          for (var i = 0, sum = 0; i < b.length; i += 2) sum += b[i] * b[i];
          return Math.min(1, Math.sqrt(sum / (b.length / 2)) * 9);
        }
        return 0.14 + 0.08 * Math.sin(t * 2);
      }
      function voiceStatus() {
        fetch("/api/connectors/chat/voice/status", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) { if (!j) return; setCanListen(!!j.listen); setCanSpeak(!!j.speak); if (j.mark) markRef.current = j.mark; }).catch(function () {});
      }
      function sayStop() {
        try { if (sayAbortRef.current) sayAbortRef.current.abort(); } catch (e) {}
        try { var a = audioRef.current; if (a) { a.pause(); a.removeAttribute("src"); a.load(); } } catch (e) {}
        setSaying("");
      }
      // Phones only let a page play sound that a tap started. A tap on Send starts a moment of
      // silence on the same player the answer will use, so the answer can be played when it arrives.
      function sayUnlock() {
        try {
          var a = audioRef.current || (audioRef.current = new Audio());
          a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
          var pr = a.play(); if (pr && pr.catch) pr.catch(function () {});
        } catch (e) {}
      }
      function say(text) {
        sayStop(); setSayNote(""); setSaying("loading");
        var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null; sayAbortRef.current = ctl;
        fetch("/api/connectors/chat/voice/speak", { method: "POST", credentials: "same-origin", signal: ctl ? ctl.signal : undefined,
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text }) })
          .then(function (r) {
            if (!r.ok) return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {} throw new Error(j.detail || j.error || "The reply could not be read aloud."); });
            var note = r.headers.get("X-Voice-Note") || "";
            return r.blob().then(function (b) { return { blob: b, note: note }; });
          })
          .then(function (x) {
            if (ctl && ctl.signal.aborted) return;
            var a = audioRef.current || (audioRef.current = new Audio()), url = URL.createObjectURL(x.blob);
            a.onended = a.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) {} setSaying(""); };
            envRef.current = null; loudness(x.blob, function (env) { if (a.src === url) envRef.current = env; });
            a.src = url; setSayNote(x.note); setSaying("playing"); setSpoken(text);
            var pr = a.play();
            if (pr && pr.catch) pr.catch(function () { setSaying(""); setSayNote("Your browser blocked the sound. Press Listen on the reply to hear it."); });
          })
          .catch(function (e) { if (e && e.name === "AbortError") return; setSaying(""); setSayNote(String(e.message || e)); });
      }
      function toggleSpeak() {
        var on = !speakOn; setSpeakOn(on); if (!on) sayStop();
        try { localStorage.setItem("scc-speak", on ? "on" : "off"); } catch (e) {}
      }
      useEffect(function () {
        voiceStatus();
        return function () { sayStop(); convEnd(); try { var r = recRef.current; if (r && r.rec.state !== "inactive") { r.rec.onstop = null; r.rec.stop(); r.rec.stream.getTracks().forEach(function (t) { t.stop(); }); } } catch (e) {} };
      }, []);
      var ed0 = useState(null), editingId = ed0[0], setEditingId = ed0[1];
      var et0 = useState(""), editTitle = et0[0], setEditTitle = et0[1];
      var cf0 = useState(null), confirmId = cf0[0], setConfirmId = cf0[1];
      var cp0 = useState(null), copiedKey = cp0[0], setCopiedKey = cp0[1];
      var ab0 = useState(true), atBottom = ab0[0], setAtBottom = ab0[1];
      var wsRef = useRef(null), activeRef = useRef(null), baseRef = useRef(null), scrollRef = useRef(null), atBottomRef = useRef(true);
      var resyncRef = useRef(false);                                 // set when a rename or delete failed: the next list read replaces what is shown
      var le = useState(""), listErr = le[0], setListErr = le[1];
      var waitingRef = useRef(false), pollNowRef = useRef(null), fileRef = useRef(null), sinceRef = useRef(0);
      var at0 = useState([]), atts = at0[0], setAtts = at0[1];          // files being attached to the next message
      var dr0 = useState(false), dragging = dr0[0], setDragging = dr0[1];
      var tk0 = useState(0), tick = tk0[0], setTick = tk0[1];
      var er0 = useState(""), attErr = er0[0], setAttErr = er0[1];
      var st0 = useState({}), shownSteps = st0[0], setShownSteps = st0[1];
      function operatorOn() { try { return window.localStorage.getItem("sct-operator") === "1"; } catch (e) { return false; } }

      useEffect(function () {
        var hidden = [];
        function hideTitle() {
          try {
            var all = document.querySelectorAll("header h1, header h2, main h1, main h2, h1, h2");
            for (var i = 0; i < all.length; i++) {
              var el = all[i];
              if (el.childElementCount > 0) continue;
              if ((el.textContent || "").trim().toLowerCase() !== "chat") continue;
              if (el.closest && (el.closest(".scc-wrap") || el.closest("aside") || el.closest("nav") || el.closest("a"))) continue;
              var r = el.getBoundingClientRect();
              if (r.top < 140 && r.left >= 250 && r.left < 640 && el.style.display !== "none") { el.style.display = "none"; hidden.push(el); }
            }
          } catch (e) {}
        }
        // A few tries while the page settles, then stop: this used to scan the whole
        // page every 400 ms for as long as Chat was open.
        var tries = 0;
        hideTitle(); var t = setInterval(function () { hideTitle(); if (++tries > 12 || hidden.length) clearInterval(t); }, 400);
        return function () { clearInterval(t); hidden.forEach(function (el) { try { el.style.display = ""; } catch (e) {} }); };
      }, []);

      useEffect(function () {
        Promise.resolve(api.getProfiles ? api.getProfiles() : null).then(function (p) {
          var a = arr(p); var def = a.find(function (x) { return x.is_default; }) || a[0];
          if (def) setAgentName(function (cur) { return cur !== "Agent" ? cur : (def.display_name || def.name || "Agent"); });
        }).catch(function () {});
        // The owner's name for their main assistant (set when the first agent is
        // created, or on the Account page) replaces the profile's technical name.
        fetch("/api/connectors/account/me", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (m) { if (m && m.main_agent) setAgentName(m.main_agent); }).catch(function () {});
      }, []);

      function openPty(resumeId) {
        try { if (wsRef.current) wsRef.current.close(); } catch (e) {}
        setStatus("connecting");
        Promise.resolve(SDK.buildWsAuthParam()).then(function (pair) {
          var url = wsProto() + "://" + location.host + "/api/pty?" + encodeURIComponent(pair[0]) + "=" + encodeURIComponent(pair[1]);
          if (resumeId) url += "&resume=" + encodeURIComponent(resumeId);
          var ws = new WebSocket(url); ws.binaryType = "arraybuffer"; wsRef.current = ws;
          ws.onopen = function () { setStatus("ready"); };
          ws.onclose = function () { setStatus("closed"); };
          ws.onerror = function () { setStatus("error"); };
        }).catch(function () { setStatus("error"); });
      }
      function newChat() {
        setPhoneView("chat");
        setMessages([]); setPending([]); setActiveSid(null); activeRef.current = null; setConfirmId(null); setEditingId(null);
        setViewOnly(false); pickRail("mine");
        loadLists().then(function (l) { baseRef.current = {}; l.mine.forEach(function (s) { baseRef.current[s.id] = 1; }); })
          .catch(function () { baseRef.current = {}; }).then(function () { openPty(null); });
      }
      function openSession(s) {
        setPhoneView("chat");
        if (activeRef.current === s.id) return;
        setMessages([]); setPending([]); baseRef.current = null; setConfirmId(null); setEditingId(null);
        setActiveSid(s.id); activeRef.current = s.id; atBottomRef.current = true; setAtBottom(true);
        if (isTeam(s)) {            // an agent's working session: read it, do not type into it
          setViewOnly(true); convEnd();
          try { if (wsRef.current) wsRef.current.close(); } catch (e) {}
          wsRef.current = null; setStatus("ready");
          if (pollNowRef.current) setTimeout(pollNowRef.current, 50);
          return;
        }
        setViewOnly(false);
        openPty(s.id);
      }

      useEffect(function () { newChat(); return function () { try { wsRef.current && wsRef.current.close(); } catch (e) {} }; }, []);
      // A message that was never confirmed as received (the page was left, or it did not go
      // through) is put back in the box once, so it is not lost.
      useEffect(function () {
        try {
          var kept = JSON.parse(localStorage.getItem("scc-unsent") || "null");
          localStorage.removeItem("scc-unsent");
          if (kept && kept.text && Date.now() - kept.at < 12 * 3600 * 1000 && Date.now() - kept.at > 4000) {
            setInput(String(kept.text));
            setAttErr("Your last message was not confirmed as received, so it is back in the box. Check it and press Send.");
          }
        } catch (e) {}
      }, []);

      // Checking for new messages. Quick while an answer is on its way, relaxed when
      // nothing is happening, and nearly idle when the tab is in the background. The
      // page is only redrawn when something actually changed.
      useEffect(function () {
        var alive = true, timer = null, n = 0, sessSig = "", msgSig = "", teamSig = "";
        function sig(mm) {
          var last = mm.length ? mm[mm.length - 1] : null;
          return activeRef.current + ":" + mm.length + ":" + (last ? (last.role + ":" + extractText(last.content || last.api_content).length + ":" + (last.timestamp || "")) : "");
        }
        function getMessages() {
          if (!activeRef.current) return null;
          var sid = activeRef.current;
          return Promise.resolve(api.getSessionMessages(sid)).then(function (mm) {
            if (!alive || activeRef.current !== sid) return;
            var list = arr(mm), g = sig(list);
            if (g !== msgSig) { msgSig = g; setMessages(list); }
          });
        }
        function getSessions() {
          return loadLists().then(function (l) {
            if (!alive) return;
            var list = l.mine.slice().sort(function (a, b) { return ts(b) - ts(a); });
            var tl = l.team.slice().sort(function (a, b) { return ts(b) - ts(a); });
            var tg = l.teamTotal + ":" + tl.slice(0, 80).map(function (x) { return x.id + "|" + (x.title || "") + "|" + (x.message_count || 0); }).join(";");
            if (tg !== teamSig) { teamSig = tg; setTeam({ list: tl, total: l.teamTotal }); }
            var g = list.slice(0, 80).map(function (x) { return x.id + "|" + (x.title || "") + "|" + (x.message_count || 0) + "|" + (x.last_activity_description || ""); }).join(";");
            if (g !== sessSig || resyncRef.current) { resyncRef.current = false; sessSig = g; setSessions(list); }
            if (!activeRef.current) {
              var base = baseRef.current || {};
              var fresh = list.filter(function (x) { return !base[x.id]; });
              if (fresh.length) { activeRef.current = fresh[0].id; setActiveSid(fresh[0].id); }
            }
          });
        }
        function poll() {
          var busy = waitingRef.current, hidden = false;
          try { hidden = document.hidden; } catch (e) {}
          // The list of chats changes rarely: look at it when a new chat is waiting
          // for its id, and otherwise only now and then.
          var needList = !activeRef.current || n % (busy ? 8 : 3) === 0;
          n++;
          var p = needList ? getSessions().then(getMessages) : Promise.resolve(getMessages());
          p.catch(function () {}).then(function () {
            if (!alive) return;
            timer = setTimeout(poll, hidden ? 6000 : (waitingRef.current ? 700 : 2500));
          });
        }
        function wake() { try { if (!document.hidden) { clearTimeout(timer); poll(); } } catch (e) {} }
        pollNowRef.current = function () { clearTimeout(timer); n = 0; poll(); };
        poll();
        document.addEventListener("visibilitychange", wake);
        return function () { alive = false; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
      }, []);

      useEffect(function () { try { var el = scrollRef.current; if (el && atBottomRef.current) el.scrollTop = el.scrollHeight; } catch (e) {} });
      // A once-a-second tick, only while an answer is on its way, for the elapsed time.
      useEffect(function () {
        var t = setInterval(function () { if (waitingRef.current) setTick(function (x) { return x + 1; }); }, 1000);
        return function () { clearInterval(t); };
      }, []);
      function onScroll(e) { try { var el = e.target; var b = (el.scrollHeight - el.scrollTop - el.clientHeight) < 60; atBottomRef.current = b; setAtBottom(b); } catch (x) {} }
      function toBottom() { try { var el = scrollRef.current; if (el) { el.scrollTop = el.scrollHeight; atBottomRef.current = true; setAtBottom(true); } } catch (e) {} }

      // ---- attachments -------------------------------------------------------------
      var MAX_ATT = 6, MAX_BYTES = 20 * 1024 * 1024;
      function patchAtt(key, change) { setAtts(function (list) { return list.map(function (x) { return x.key === key ? Object.assign({}, x, change) : x; }); }); }
      function attach(fileList) {
        var files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return;
        setAttErr("");
        var room = MAX_ATT - atts.length;
        if (files.length > room) { setAttErr("Up to " + MAX_ATT + " files a message."); files = files.slice(0, Math.max(0, room)); }
        files.forEach(function (file, i) {
          var name = file.name || ("pasted-" + Date.now() + ".png");
          if (file.size > MAX_BYTES) { setAttErr(name + " is bigger than 20 MB."); return; }
          var key = Date.now() + "-" + i + "-" + Math.random().toString(36).slice(2, 7);
          setAtts(function (list) { return list.concat([{ key: key, name: name, state: "up" }]); });
          fetch(FILE_PATH.replace(/\/$/, "") + "?name=" + encodeURIComponent(name), { method: "POST", credentials: "same-origin", body: file,
            headers: { "Content-Type": file.type || "application/octet-stream" } })
            .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {} if (!r.ok) throw new Error(j.error || j.detail || (r.status === 413 ? "That file is too big (20 MB limit)." : r.status === 401 ? "Your sign-in has expired. Reload the page and try again." : "Could not attach that file (error " + r.status + ").")); return j; }); })
            .then(function (j) { patchAtt(key, { state: "ok", id: j.id, image: !!j.image, path: j.path, name: j.name || name }); })
            .catch(function (e) { setAtts(function (list) { return list.filter(function (x) { return x.key !== key; }); }); setAttErr(name + ": " + String(e.message || e)); });
        });
      }
      // ---- Voice: tap the microphone, speak, tap again. The words land in the message box so a
      // mishear can be fixed before it is sent. Nothing is sent by voice alone.
      var MAX_REC_MS = 120000;
      function micStop() {
        var r = recRef.current; if (!r) return;
        try { if (r.rec.state !== "inactive") r.rec.stop(); } catch (e) {}
      }
      function micFail(msg) { setMic("idle"); setMicErr(msg); }
      function micStart() {
        setMicErr("");
        if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          micFail(window.isSecureContext ? "This browser cannot record sound." : "The microphone only works on a secure (https) address. Open the dashboard with its https address."); return;
        }
        if (typeof MediaRecorder === "undefined") { micFail("This browser cannot record sound. Try Chrome, Edge or Safari."); return; }
        setMic("asking");
        navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
          var type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].filter(function (t) {
            try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } })[0];
          var rec, chunks = [], t0 = Date.now();
          try { rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream); }
          catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); micFail("This browser could not start recording."); return; }
          var tick = setInterval(function () { setMicSecs(Math.floor((Date.now() - t0) / 1000)); if (Date.now() - t0 >= MAX_REC_MS) micStop(); }, 250);
          rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          rec.onerror = function () { clearInterval(tick); stream.getTracks().forEach(function (t) { t.stop(); }); recRef.current = null; micFail("Recording stopped unexpectedly. Try again."); };
          rec.onstop = function () {
            clearInterval(tick); stream.getTracks().forEach(function (t) { t.stop(); }); recRef.current = null;
            var took = Date.now() - t0, blob = new Blob(chunks, { type: (rec.mimeType || type || "audio/webm").split(";")[0] });
            if (took < 600 || blob.size < 1200) { micFail("That was too short to hear. Tap the microphone, speak, then tap it again."); return; }
            setMic("working");
            fetch("/api/connectors/chat/voice/transcribe", { method: "POST", credentials: "same-origin", body: blob, headers: { "Content-Type": blob.type || "application/octet-stream" } })
              .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {}
                if (!r.ok) throw new Error(j.detail || j.error || (r.status === 401 ? "Your sign-in has expired. Reload the page and sign in again." : "Your recording could not be turned into text. Try again."));
                return j; }); })
              .then(function (j) {
                setMic("idle"); spokenRef.current = true;
                setInput(function (cur) { cur = (cur || "").replace(/\s+$/, ""); return (cur ? cur + " " : "") + j.text; });
                try { var box = document.querySelector(".scc-input"); if (box) box.focus(); } catch (x) {}
              })
              .catch(function (e) { micFail(String(e.message || e)); });
          };
          recRef.current = { rec: rec }; setMicSecs(0); setMic("rec");
          try { rec.start(); } catch (e) { rec.onerror(); }
        }).catch(function (e) {
          var n = (e && e.name) || "";
          micFail(n === "NotAllowedError" || n === "SecurityError" ? "The microphone is blocked for this site. Allow it in your browser's site settings (the padlock by the address), then tap the microphone again."
            : n === "NotFoundError" || n === "OverconstrainedError" ? "No microphone was found on this device."
            : n === "NotReadableError" ? "The microphone is in use by another app. Close that app and try again."
            : "The microphone could not be started. Try again.");
        });
      }
      function micTap() { if (mic === "rec") micStop(); else if (mic === "idle") micStart(); }

      // ---- Conversation: hands-free, back and forth. The microphone stays open; when you stop
      // talking your words are sent, the answer is spoken, and it listens again. It ends when you
      // tap the button, say "stop listening", or say nothing for a while. Your words are sent as
      // heard, without the check-and-fix step, which is why this is a separate button.
      var CONV_END = /^\W*(stop listening|stop the conversation|end (the )?conversation|good ?bye|that'?s all|that is all|we'?re done)\W*$/i;
      function convEnd(note) {
        var c = convRef.current; convRef.current = null;
        if (c) {
          try { clearInterval(c.timer); } catch (e) {}
          try { if (c.rec && c.rec.state !== "inactive") { c.rec.onstop = null; c.rec.stop(); } } catch (e) {}
          try { c.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
          try { c.ctx.close(); } catch (e) {}
        }
        setConv(""); if (typeof note === "string" && note) setMicErr(note);
      }
      function convListen() {
        var c = convRef.current; if (!c || (c.rec && c.rec.state !== "inactive")) return;
        var type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].filter(function (t) {
          try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } })[0];
        var rec, chunks = [], t0 = Date.now(), buf = new Float32Array(c.an.fftSize);
        var floor = 0, nFloor = 0, heard = 0, lastVoice = 0, started = false;
        try { rec = type ? new MediaRecorder(c.stream, { mimeType: type }) : new MediaRecorder(c.stream); }
        catch (e) { convEnd("This browser could not start recording."); return; }
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onerror = function () { convEnd("Recording stopped unexpectedly. Tap Conversation to start again."); };
        rec.onstop = function () {
          clearInterval(c.timer);
          if (convRef.current !== c) return;
          if (!started) { convEnd("I stopped listening because it was quiet. Tap Conversation to start again."); return; }
          var blob = new Blob(chunks, { type: (rec.mimeType || type || "audio/webm").split(";")[0] });
          setConv("busy"); c.sending = true;
          fetch("/api/connectors/chat/voice/transcribe", { method: "POST", credentials: "same-origin", body: blob, headers: { "Content-Type": blob.type || "application/octet-stream" } })
            .then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {}
              if (!r.ok) { var er = new Error(j.detail || j.error || "Your words could not be turned into text."); er.quiet = r.status === 422; throw er; }
              return j; }); })
            .then(function (j) {
              c.sending = false; if (convRef.current !== c) return;
              if (CONV_END.test(j.text)) { convEnd(); return; }
              c.misses = 0; setHeard(j.text); setSpoken(""); sendRef.current(j.text, true);
            })
            .catch(function (e) {
              c.sending = false; if (convRef.current !== c) return;
              c.misses = (c.misses || 0) + 1;
              if (!e.quiet || c.misses >= 3) convEnd(String(e.message || e) + " The conversation was ended."); else convListen();
            });
        };
        c.rec = rec;
        try { rec.start(); } catch (e) { convEnd("This browser could not start recording."); return; }
        setConv("listen");
        c.timer = setInterval(function () {
          var now = Date.now(), el = now - t0, sum = 0, i;
          try { c.an.getFloatTimeDomainData(buf); } catch (e) { return; }
          for (i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
          var rms = Math.sqrt(sum / buf.length);
          if (el < 400) { floor += rms; nFloor++; return; }             // learn the room's background level first
          var thr = Math.min(0.06, Math.max(0.012, (nFloor ? floor / nFloor : 0) * 3));
          if (rms > thr) { heard += 80; lastVoice = now; if (heard >= 240) started = true; }
          if ((started && now - lastVoice > 1300) || (!started && el > 20000) || el > 90000) { try { rec.stop(); } catch (e) {} }
        }, 80);
      }
      function convStart() {
        setMicErr("");
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          micFail(window.isSecureContext ? "This browser cannot record sound." : "The microphone only works on a secure (https) address. Open the dashboard with its https address."); return;
        }
        if (typeof MediaRecorder === "undefined" || !AC) { micFail("This browser cannot hold a spoken conversation. Try Chrome, Edge or Safari."); return; }
        if (!speakOn) toggleSpeak();
        sayStop(); sayUnlock(); setConv("busy"); setHeard(""); setSpoken("");
        navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (stream) {
          var ctx = new AC(), an = ctx.createAnalyser(); an.fftSize = 1024;
          ctx.createMediaStreamSource(stream).connect(an);
          try { if (ctx.state === "suspended") ctx.resume(); } catch (e) {}
          convRef.current = { stream: stream, ctx: ctx, an: an, misses: 0, sending: false };
          convListen();
        }).catch(function (e) {
          var n = (e && e.name) || ""; setConv("");
          micFail(n === "NotAllowedError" || n === "SecurityError" ? "The microphone is blocked for this site. Allow it in your browser's site settings (the padlock by the address), then try again."
            : n === "NotFoundError" || n === "OverconstrainedError" ? "No microphone was found on this device."
            : n === "NotReadableError" ? "The microphone is in use by another app. Close that app and try again."
            : "The microphone could not be started. Try again.");
        });
      }

      function dropAtt(key) { setAtts(function (list) { return list.filter(function (x) { return x.key !== key; }); }); }
      function onPaste(e) {
        try { var f = e.clipboardData && e.clipboardData.files; if (f && f.length) { e.preventDefault(); attach(f); } } catch (x) {}
      }
      function marker(a) {
        return "[attached " + (a.image ? "image" : "file") + " #" + a.id + ' "' + String(a.name).replace(/["\[\]\r\n]/g, "'") + '" saved at ' + a.path + "]";
      }
      var uploading = atts.some(function (x) { return x.state === "up"; });
      var ready = atts.filter(function (x) { return x.state === "ok"; });

      // The assistant runs in a terminal session, so a message is typed into it. A message with
      // line breaks typed as plain keys looks like many Enter presses: the assistant's terminal
      // then treats the final Enter as one more line break and never sends it. Such a message goes
      // in as one paste (the terminal's own paste markers), and Enter follows as a separate key.
      function typeInto(ws, text) {
        var clean = String(text).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
        if (clean.indexOf("\n") === -1 && clean.length <= 400) { ws.send(clean + "\r"); return; }
        ws.send("\u001b[200~" + clean + "\u001b[201~");
        setTimeout(function () { try { if (ws.readyState === 1) ws.send("\r"); } catch (e) {} }, 500);
      }
      function remember(text) { try { localStorage.setItem("scc-unsent", JSON.stringify({ text: text, at: Date.now(), n: (messages || []).length })); } catch (e) {} }

      function send(say, aloud) {
        if (uploading) return;
        var own = typeof say === "string";
        var text = (own ? say : (input || "")).trim();
        if (!text && !ready.length) return;
        if (!text) text = ready.some(function (x) { return x.image; }) ? "Please look at this." : "Please read this.";
        if (ready.length) text += " " + ready.map(marker).join(" ");
        // A message that was spoken is answered aloud, in a few short sentences.
        var spoken = (aloud === true || (!own && spokenRef.current)) && canSpeak && speakOn;
        spokenRef.current = false; sayStop(); setSayNote("");
        if (spoken) { text += " " + markRef.current; sayUnlock(); armRef.current = { n: (messages || []).length, at: Date.now() }; }
        else armRef.current = null;
        var ws = wsRef.current;
        remember(text);
        if (ws && ws.readyState === 1) { try { typeInto(ws, text); } catch (e) {} }
        else { openPty(activeRef.current); setTimeout(function () { try { wsRef.current && wsRef.current.readyState === 1 && typeInto(wsRef.current, text); } catch (e) {} }, 900); }
        setPending(function (p) { return p.concat([text]); }); if (!own) setInput(""); setAtts([]); setAttErr(""); atBottomRef.current = true; setAtBottom(true);
        sinceRef.current = Date.now(); waitingRef.current = true;
        if (pollNowRef.current) setTimeout(pollNowRef.current, 250);
      }
      sendRef.current = send;
      // Buttons drawn inside an answer (under a picture).
      function onAnswerClick(e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        var say = t.getAttribute("data-scc-say"), fill = t.getAttribute("data-scc-fill");
        if (say) { e.preventDefault(); send(say); }
        else if (fill) {
          e.preventDefault(); setInput(fill);
          try { var box = document.querySelector(".scc-input"); if (box) { box.focus(); } } catch (x) {}
        }
      }
      function stop() { try { var ws = wsRef.current; if (ws && ws.readyState === 1) ws.send("\x03"); } catch (e) {} }
      function onKey(e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }

      function doRename(id) {
        var title = (editTitle || "").trim(); setEditingId(null);
        if (!title) return;
        setSessions(function (list) { return list.map(function (s) { return s.id === id ? Object.assign({}, s, { title: title }) : s; }); });
        setListErr("");
        Promise.resolve(api.renameSession(id, title)).catch(function () { resyncRef.current = true; setListErr("The new name was not saved. The list will go back to what is stored."); });
      }
      function doDelete(id) {
        setConfirmId(null);
        setSessions(function (list) { return list.filter(function (s) { return s.id !== id; }); });
        setListErr("");
        Promise.resolve(api.deleteSession(id)).catch(function () { resyncRef.current = true; setListErr("That chat was not deleted. It will come back in the list."); });
        if (activeRef.current === id) newChat();
      }
      function copyMsg(key, text) {
        try { navigator.clipboard.writeText(text); setCopiedKey(key); setTimeout(function () { setCopiedKey(null); }, 1200); } catch (e) {}
      }

      function avatar(role) {
        if (role === "user") return h("div", { className: "scc-av scc-av-user" }, "You");
        return h("div", { className: "scc-av scc-av-agent" }, (agentName || "A").slice(0, 1).toUpperCase());
      }
      function msgRow(key, role, text, time, pend) {
        var body;
        if (role === "assistant" && !pend) {
          body = h("div", { className: "scc-bubble scc-md", dangerouslySetInnerHTML: { __html: mdToHtml(text) } });
        } else {
          // What was attached is shown as pictures and file chips, not as the note the
          // assistant reads.
          var files = [], shown = String(text).replace(/\s*\[attached (image|file) #(\d{1,12}) "([^"\]]*)" saved at [^\]]*\]/g, function (_, kind, id, name) {
            files.push({ id: id, name: name, image: kind === "image" }); return "";
          }).trim();
          var wasSpoken = /\[spoken message[^\]]*\]/.test(shown);
          shown = shown.replace(/\s*\[spoken message[^\]]*\]/g, "").trim();
          body = h("div", { className: "scc-bubble" + (pend ? " scc-pending" : "") },
            shown, wasSpoken ? h("span", { className: "scc-spoken", title: "You said this out loud" }, "Spoken") : null,
            files.length ? h("div", { className: "scc-atts" }, files.map(function (f) {
              return f.image
                ? h("a", { key: f.id, className: "scc-att scc-att-img", href: FILE_PATH + f.id, target: "_blank", rel: "noopener", title: f.name },
                    h("img", { src: FILE_PATH + f.id, alt: f.name, loading: "lazy" }))
                : h("a", { key: f.id, className: "scc-att", href: FILE_PATH + f.id + "?download=1", title: "Download" }, h("span", { className: "scc-att-ic" }, "FILE"), h("span", { className: "scc-att-n" }, f.name));
            })) : null);
          text = shown || text;
        }
        return h("div", { className: "scc-msg scc-" + role, key: key },
          avatar(role),
          h("div", { className: "scc-col" },
            h("div", { className: "scc-meta" },
              h("span", { className: "scc-who" }, role === "user" ? "You" : agentName),
              time ? h("span", { className: "scc-time" }, time) : null,
              pend ? null : h("button", { className: "scc-copy", onClick: function () { copyMsg(key, text); } }, copiedKey === key ? "Copied" : "Copy"),
              !pend && role === "assistant" && canSpeak ? h("button", { className: "scc-copy", onClick: function () { say(text); } }, "Listen") : null),
            body));
      }

      // One answer per question. Between the owner's message and the final answer the
      // assistant often writes short notes to itself ("Let me check...") while it
      // uses its tools. Those are its working, not the answer, so only the last thing
      // it said in each turn is shown. Operators can open the rest.
      function textOf(m) { return extractText(m.content || m.api_content) || ""; }
      function callsTools(m) { return !!(m && ((m.tool_calls && m.tool_calls.length) || m.function_call)); }
      var all = messages || [], turns = [], cur = null;
      all.forEach(function (msg, i) {
        if (msg.role === "user") { cur = { user: msg, ui: i, said: [] }; turns.push(cur); return; }
        if (!cur) { cur = { user: null, ui: -1, said: [] }; turns.push(cur); }
        if (msg.role === "assistant" && textOf(msg).trim()) cur.said.push({ m: msg, i: i });
      });
      var serverUser = all.filter(function (x) { return x.role === "user"; }).map(function (x) { return extractText(x.content).trim(); });
      var unsent = (pending || []).some(function (t) { return serverUser.indexOf(t.trim()) === -1; });
      try {
        var kept = JSON.parse(localStorage.getItem("scc-unsent") || "null");
        // Received: the conversation shows it, or has moved on since it was sent.
        if (kept && (serverUser.indexOf(String(kept.text).trim()) !== -1 || all.length > (kept.n || 0))) localStorage.removeItem("scc-unsent");
      } catch (e) {}
      // The newest turn is finished when the last thing in the conversation is the
      // assistant speaking without asking for another tool.
      var lastMsg = all.length ? all[all.length - 1] : null;
      var lastDone = !!(lastMsg && lastMsg.role === "assistant" && textOf(lastMsg).trim() && !callsTools(lastMsg));
      var waiting = unsent || !!(lastMsg && !lastDone && msgFresh(lastMsg));
      var rows = [];
      function msOf(t) { if (t == null || t === "") return 0; return typeof t === "number" ? (t < 1e12 ? t * 1000 : t) : (new Date(t).getTime() || 0); }
      var myUps = (ups.updates || []).filter(function (u) { return activeSid && u.session_id === activeSid; });
      var myWait = (ups.waiting || []).filter(function (w) { return activeSid && w.session_id === activeSid; });
      var upAt = 0;
      function updRow(u) {
        return h("div", { className: "scc-upd scc-upd-" + u.kind + (u.read ? "" : " scc-upd-new"), key: "u" + u.id, role: "status" },
          h("div", { className: "scc-upd-h" },
            h("span", { className: "scc-upd-tag" }, u.kind === "done" ? "Finished" : u.kind === "needs_you" ? "Needs you" : "Stopped"),
            h("span", { className: "scc-upd-key" }, u.task), u.title ? h("span", { className: "scc-upd-title" }, u.title) : null,
            u.read ? null : h("span", { className: "scc-upd-dot", title: "New" }, "New")),
          u.text ? h("div", { className: "scc-upd-t" }, u.text) : null,
          h("div", { className: "scc-upd-f" },
            h("span", null, (u.agent ? u.agent + " · " : "") + (when(u.at) || "")),
            h("a", { href: u.kind === "needs_you" ? "/" : "/tasks" }, u.kind === "needs_you" ? "Answer on Overview" : "Open Tasks")));
      }
      function flushUps(before) {
        while (upAt < myUps.length && (before == null || (myUps[upAt].at_ms || 0) < before)) rows.push(updRow(myUps[upAt++]));
      }
      turns.forEach(function (t, ti) {
        if (t.user) { var tm = msOf(t.user.timestamp); if (tm) flushUps(tm); }
        if (t.user) { var ut = textOf(t.user); if (ut.trim()) rows.push(msgRow("m" + t.ui, "user", ut, when(t.user.timestamp), false)); }
        var open = ti === turns.length - 1 && waiting && !unsent;
        if (open || !t.said.length) return;
        var fin = t.said[t.said.length - 1], rest = t.said.slice(0, -1);
        if (rest.length && operatorOn() && shownSteps[fin.i]) rest.forEach(function (x) {
          rows.push(h("div", { className: "scc-step", key: "s" + x.i }, textOf(x.m)));
        });
        rows.push(msgRow("m" + fin.i, "assistant", textOf(fin.m), when(fin.m.timestamp), false));
        if (rest.length && operatorOn()) rows.push(h("button", { type: "button", className: "scc-steps-btn", key: "sb" + fin.i,
          onClick: function () { setShownSteps(function (o) { var n = Object.assign({}, o); n[fin.i] = !n[fin.i]; return n; }); } },
          shownSteps[fin.i] ? "Hide working" : "Show working (" + rest.length + ")"));
      });
      flushUps(null);
      (pending || []).forEach(function (t, i) { if (serverUser.indexOf(t.trim()) !== -1) return; rows.push(msgRow("p" + i, "user", t, "", true)); });
      var lastTurn = turns.length ? turns[turns.length - 1] : null;
      var finLast = lastTurn && lastTurn.said.length ? lastTurn.said[lastTurn.said.length - 1] : null;
      var finKey = (!waiting && lastDone && finLast && lastTurn.user && /\[spoken message/.test(textOf(lastTurn.user))) ? (activeSid || "") + ":" + finLast.i : "";
      useEffect(function () {
        var arm = armRef.current;
        if (!finKey || !arm || saidRef.current[finKey]) return;
        if (finLast.i < arm.n) return;                      // an older answer, not the one just asked for
        saidRef.current[finKey] = 1; armRef.current = null;
        if (speakOn && canSpeak) say(textOf(finLast.m));
      }, [finKey]);
      // In a conversation: once the answer has been given (and spoken), listen again.
      useEffect(function () {
        if (conv !== "busy" || waiting || saying) return;
        var t = setTimeout(function () { var c = convRef.current; if (c && !c.sending && !waitingRef.current) convListen(); }, 1200);
        return function () { clearTimeout(t); };
      }, [conv, waiting, saying]);
      waitingRef.current = !!waiting;
      var unreadBy = {};
      (ups.updates || []).forEach(function (u) { if (!u.read) unreadBy[u.session_id] = (unreadBy[u.session_id] || 0) + 1; });
      var myNew = activeSid ? (unreadBy[activeSid] || 0) : 0;
      // Seen: the chat is open, on screen, and the tab is in front. A short pause so the "New" mark is noticed first.
      useEffect(function () {
        if (!myNew || !activeSid || (phoneView !== "chat" && window.matchMedia && window.matchMedia("(max-width: 760px)").matches)) return;
        var sid = activeSid, t = setTimeout(function () {
          if (document.hidden || activeRef.current !== sid) return;
          fetch("/api/connectors/chat/updates/read", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: sid }) })
            .then(function (r) { return r.ok ? r.json() : null; }).then(takeUps).catch(function () {});
        }, 2500);
        return function () { clearTimeout(t); };
      }, [activeSid, myNew, phoneView]);
      if (waiting && !sinceRef.current) sinceRef.current = Date.now();
      if (!waiting) sinceRef.current = 0;
      var secs = waiting ? Math.max(0, Math.round((Date.now() - sinceRef.current) / 1000)) : 0;
      if (waiting) rows.push(h("div", { className: "scc-msg scc-assistant", key: "typing" }, avatar("assistant"),
        h("div", { className: "scc-col" }, h("div", { className: "scc-bubble scc-typing" },
          h("span", { className: "scc-dots" }, "• • •"),
          secs >= 4 ? h("span", { className: "scc-working" }, "Working on it · " + (secs < 60 ? secs + "s" : Math.floor(secs / 60) + "m " + (secs % 60) + "s")) : null))));

      var connLabel = status === "ready" ? "Connected" : status === "connecting" ? "Connecting…" : status === "closed" ? "Reconnect" : status === "error" ? "Offline" : "Ready";

      var railSrc = railTab === "team" ? team.list : (sessions || []);
      var railItems = railSrc.filter(function (s) { return (s.message_count || 0) > 0 || s.id === activeSid; }).slice(0, 80).map(function (s) {
        if (railTab === "team") {
          return h("div", { key: s.id, className: "scc-sess" + (s.id === activeSid ? " scc-sess-active" : "") },
            h("button", { className: "scc-sess-open", onClick: function () { openSession(s); } },
              h("div", { className: "scc-sess-t" }, sessTitle(s)),
              h("div", { className: "scc-sess-m" }, (s.message_count || 0) + " msgs · " + (when(s.last_activity_at) || ""))));
        }
        if (editingId === s.id) {
          return h("div", { key: s.id, className: "scc-sess scc-sess-edit" },
            h("input", { className: "scc-renameinput", autoFocus: true, value: editTitle,
              onChange: function (e) { setEditTitle(e.target.value); },
              onKeyDown: function (e) { if (e.key === "Enter") doRename(s.id); if (e.key === "Escape") setEditingId(null); },
              onBlur: function () { doRename(s.id); } }));
        }
        if (confirmId === s.id) {
          return h("div", { key: s.id, className: "scc-sess scc-sess-confirm" },
            h("span", { className: "scc-confirm-t" }, "Delete this chat?"),
            h("div", { className: "scc-confirm-b" },
              h("button", { className: "scc-mini scc-mini-danger", onClick: function () { doDelete(s.id); } }, "Delete"),
              h("button", { className: "scc-mini", onClick: function () { setConfirmId(null); } }, "Cancel")));
        }
        return h("div", { key: s.id, className: "scc-sess" + (s.id === activeSid ? " scc-sess-active" : "") + (unreadBy[s.id] ? " scc-sess-new" : "") },
          h("button", { className: "scc-sess-open", onClick: function () { openSession(s); } },
            h("div", { className: "scc-sess-t" }, unreadBy[s.id] ? h("span", { className: "scc-badge", title: unreadBy[s.id] + " new from your team" }, unreadBy[s.id]) : null, sessTitle(s)),
            h("div", { className: "scc-sess-m" }, unreadBy[s.id] ? "New update from your team" : (s.message_count || 0) + " msgs · " + (when(s.last_activity_at) || ""))),
          h("div", { className: "scc-sess-actions" },
            h("button", { title: "Rename", className: "scc-ic", onClick: function () { setEditTitle(sessTitle(s)); setEditingId(s.id); } }, "✎"),
            h("button", { title: "Delete", className: "scc-ic", onClick: function () { setConfirmId(s.id); } }, "✕")));
      });

      return h("div", { className: "scc-wrap scc-phone-" + phoneView },
        h("div", { className: "scc-rail" },
          h("button", { className: "scc-newbtn", onClick: newChat }, "+  New chat"),
          listErr ? h("div", { style: { fontSize: 12, color: "#f2c66d", padding: "6px 10px" } }, listErr) : null,
          h("div", { className: "scc-railtabs", role: "tablist", "aria-label": "Which conversations to show" },
            h("button", { type: "button", role: "tab", "aria-selected": railTab === "mine", className: "scc-railtab" + (railTab === "mine" ? " scc-railtab-on" : ""), onClick: function () { pickRail("mine"); } }, ups.unread ? h("span", { className: "scc-badge" }, ups.unread) : null, "My chats"),
            h("button", { type: "button", role: "tab", "aria-selected": railTab === "team", className: "scc-railtab" + (railTab === "team" ? " scc-railtab-on" : ""), onClick: function () { pickRail("team"); },
              title: "Working conversations your agents opened while doing their tasks" }, "Team's work" + (team.total ? " (" + team.total + ")" : ""))),
          h("div", { className: "scc-sesslist" }, railItems.length ? railItems
            : h("div", { className: "scc-railempty" }, railTab === "team" ? "Your agents have not opened any working conversations yet." : "No conversations yet. Press New chat to start one."),
            railTab === "team" && team.total > railItems.length ? h("div", { className: "scc-railempty" }, "Showing the newest " + railItems.length + " of " + team.total + ".") : null)),
        h("div", { className: "scc-main" + (dragging ? " scc-dragging" : ""),
            onDragOver: function (e) { try { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") !== -1) { e.preventDefault(); setDragging(true); } } catch (x) {} },
            onDragLeave: function (e) { if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget)) setDragging(false); },
            onDrop: function (e) { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); setDragging(false); attach(e.dataTransfer.files); } } },
          dragging ? h("div", { className: "scc-dropnote" }, "Drop to attach") : null,
          h("div", { className: "scc-head" },
            h("button", { type: "button", className: "scc-back", onClick: function () { setPhoneView("list"); }, "aria-label": "All chats" }, "‹ Chats"),
            h("div", { className: "scc-agentchip" },
              h("span", { className: "scc-av scc-av-agent scc-av-sm" }, (agentName || "A").slice(0, 1).toUpperCase()),
              h("span", { className: "scc-agentname" }, agentName)),
            h("span", { className: "scc-headright" },
              canSpeak ? h("button", { type: "button", className: "scc-hbtn" + (speakOn ? " scc-hbtn-on" : ""), "aria-pressed": speakOn, onClick: toggleSpeak,
                title: speakOn ? "Spoken replies are on. Tap to turn them off." : "Spoken replies are off. Tap to turn them on." },
                h("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
                  [h("path", { key: 1, d: "M4 9v6h4l5 4V5L8 9H4z" })].concat(speakOn ? [h("path", { key: 2, d: "M16.5 8.5a5 5 0 0 1 0 7" }), h("path", { key: 3, d: "M19 6a8.5 8.5 0 0 1 0 12" })] : [h("path", { key: 4, d: "M17 9l5 6M22 9l-5 6" })])),
                h("span", null, speakOn ? "Voice on" : "Voice off")) : null,
              h("button", { type: "button", className: "scc-hbtn scc-hbtn-keep", disabled: waiting, onClick: function () { send("Brief me", true); },
                title: "What matters most today, what needs you, what failed and what the team finished" }, "Brief me"),
              h("button", { type: "button", className: "scc-hbtn", onClick: function () { setShowVoice(true); }, title: "Voice settings" },
                h("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" },
                  h("path", { d: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" }), h("circle", { cx: 16, cy: 6, r: 2 }), h("circle", { cx: 10, cy: 12, r: 2 }), h("circle", { cx: 18, cy: 18, r: 2 })),
                h("span", null, "Voice settings")),
              h("span", { className: "scc-conn scc-" + status }, connLabel))),
          showVoice ? h(VoicePanel, { onClose: function () { setShowVoice(false); voiceStatus(); } }) : null,
          h("div", { className: "scc-scrollwrap" },
            h("div", { className: "scc-scroll", ref: scrollRef, onScroll: onScroll, onClick: onAnswerClick },
              h("div", { className: "scc-inner" },
                rows.length === 0
                  ? h("div", { className: "scc-empty" },
                      h("div", { className: "scc-empty-av" }, (agentName || "A").slice(0, 1).toUpperCase()),
                      h("div", { className: "scc-empty-t" }, "Chat with " + agentName),
                      h("div", { className: "scc-empty-s" }, "Ask a question or pick a past conversation on the left."))
                  : rows)),
            atBottom ? null : h("button", { className: "scc-jump", onClick: toBottom }, "↓ Latest")),
          myWait.length && !viewOnly ? h("div", { className: "scc-waitbar", role: "status" },
            h("span", { className: "scc-waitdot" }),
            h("span", { className: "scc-wait-t" }, (myWait.length === 1 ? ("Working on " + myWait[0].task + (myWait[0].title ? " · " + myWait[0].title : "") + (myWait[0].agent ? " (" + myWait[0].agent + ")" : ""))
              : "Working on " + myWait.length + " tasks from this chat: " + myWait.map(function (w) { return w.task; }).join(", ")) + ". You get an update here, and a notification, when " + (myWait.length === 1 ? "it is" : "each is") + " ready.")) : null,
          viewOnly ? h("div", { className: "scc-inputbar" },
            h("div", { className: "scc-micbar" },
              h("span", null, "This is a working conversation one of your agents opened for a task. You can read it here. To ask about it, start a chat of your own."),
              h("button", { type: "button", className: "scc-saystop", onClick: newChat }, "New chat")))
          : h("div", { className: "scc-inputbar" },
            conv || saying ? (function () {
              var mode = saying === "playing" ? "speak" : conv === "listen" ? "listen" : "think", big = !!conv && orbBig;
              var line = saying === "playing" ? agentName + " is speaking…" : saying === "loading" ? "Getting the voice ready…"
                : conv === "listen" ? "Listening… just talk, and pause when you are done." : waiting ? agentName + " is thinking…" : "One moment…";
              return h("div", { className: "scc-orbstage" + (big ? " scc-orbstage-big" : "") + " scc-orb-" + mode },
                h(Orb, { mode: mode, level: orbLevel }),
                h("div", { className: "scc-orbside" },
                  h("div", { className: "scc-orbname" }, agentName),
                  h("div", { className: "scc-orbline", role: "status" }, line),
                  big && heard ? h("div", { className: "scc-orbcap scc-orbcap-you" }, h("b", null, "You: "), heard) : null,
                  big && spoken ? h("div", { className: "scc-orbcap" }, spoken) : null,
                  h("div", { className: "scc-orbbtns" },
                    saying ? h("button", { type: "button", className: "scc-saystop", onClick: sayStop }, conv ? "Skip" : "Stop") : null,
                    conv ? h("button", { type: "button", className: "scc-orbghost", onClick: function () { orbSize(!orbBig); } }, orbBig ? "Show the chat" : "Full view") : null,
                    conv ? h("button", { type: "button", className: "scc-saystop", onClick: function () { sayStop(); convEnd(); } }, "End conversation") : null)));
            })() : null,
            mic !== "idle" || micErr ? h("div", { className: "scc-micbar" + (micErr ? " scc-micbar-err" : ""), role: micErr ? "alert" : "status" },
              micErr ? micErr
                : mic === "asking" ? "Waiting for permission to use the microphone…"
                : mic === "rec" ? h("span", null, h("span", { className: "scc-recdot", "aria-hidden": "true" }), "Listening… " + Math.floor(micSecs / 60) + ":" + ("0" + (micSecs % 60)).slice(-2) + "  Tap the microphone again when you are done.")
                : "Turning that into text…",
              micErr ? h("button", { type: "button", className: "scc-chip-x", "aria-label": "Dismiss", onClick: function () { setMicErr(""); } }, "✕") : null) : null,
            sayNote ? h("div", { className: "scc-micbar" + (!saying ? " scc-micbar-err" : ""), role: "status" },
              h("span", null, sayNote),
              h("button", { type: "button", className: "scc-chip-x", "aria-label": "Dismiss", onClick: function () { setSayNote(""); } }, "✕")) : null,
            atts.length || attErr ? h("div", { className: "scc-attbar" },
              atts.map(function (a) {
                return h("div", { key: a.key, className: "scc-chip" + (a.state === "up" ? " scc-chip-up" : "") },
                  a.state === "ok" && a.image ? h("img", { className: "scc-chip-img", src: FILE_PATH + a.id, alt: "" }) : null,
                  h("span", { className: "scc-chip-n" }, a.state === "up" ? "Attaching " + a.name + "…" : a.name),
                  h("button", { type: "button", className: "scc-chip-x", "aria-label": "Remove " + a.name, onClick: function () { dropAtt(a.key); } }, "✕"));
              }),
              attErr ? h("div", { className: "scc-atterr", role: "alert" }, attErr) : null) : null,
            h("div", { className: "scc-inputinner" },
              h("input", { type: "file", multiple: true, ref: fileRef, style: { display: "none" },
                onChange: function (e) { attach(e.target.files); e.target.value = ""; } }),
              h("button", { type: "button", className: "scc-attach", title: "Attach photos or files", "aria-label": "Attach photos or files",
                onClick: function () { if (fileRef.current) fileRef.current.click(); } }, "+"),
              canListen && canSpeak ? h("button", { type: "button", className: "scc-mic scc-convbtn" + (conv ? " scc-mic-on" : ""), disabled: mic !== "idle" || uploading,
                title: conv ? "End the conversation" : "Have a spoken conversation, hands-free", "aria-label": conv ? "End the conversation" : "Start a spoken conversation", "aria-pressed": !!conv,
                onClick: function () { if (conv) { sayStop(); convEnd(); } else convStart(); } },
                h("svg", { viewBox: "0 0 24 24", width: 18, height: 18, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" },
                  conv ? h("rect", { x: 7, y: 7, width: 10, height: 10, rx: 2, fill: "currentColor" })
                    : h("path", { d: "M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4" }))) : null,
              canListen ? h("button", { type: "button", className: "scc-mic" + (mic === "rec" ? " scc-mic-on" : ""), disabled: mic === "asking" || mic === "working" || !!conv,
                title: mic === "rec" ? "Stop and turn into text" : "Speak your message", "aria-label": mic === "rec" ? "Stop recording" : "Speak your message", "aria-pressed": mic === "rec",
                onClick: micTap },
                h("svg", { viewBox: "0 0 24 24", width: 18, height: 18, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
                  mic === "rec" ? h("rect", { x: 7, y: 7, width: 10, height: 10, rx: 2, fill: "currentColor" })
                    : [h("rect", { key: 1, x: 9, y: 3, width: 6, height: 11, rx: 3 }), h("path", { key: 2, d: "M5 11a7 7 0 0 0 14 0" }), h("path", { key: 3, d: "M12 18v3" })])) : null,
              h("textarea", { className: "scc-input", value: input, placeholder: "Message " + agentName + "…", rows: 1,
                onChange: function (e) { setInput(e.target.value); }, onKeyDown: onKey, onPaste: onPaste }),
              waiting ? h("button", { className: "scc-stop", onClick: stop, title: "Stop the answer" }, "Stop") : null,
              !waiting || input.trim() || ready.length
                ? h("button", { className: "scc-send", onClick: send, disabled: uploading || (!input.trim() && !ready.length) }, uploading ? "Attaching…" : "Send") : null))));
    }

    try { PLUGINS.register("suburban-chat", ChatPage); console.info(TAG, "registered"); }
    catch (e) { try { console.error(TAG, "register failed", e); } catch (e2) {} }
  });
})();
