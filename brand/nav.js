/* Agent OS sidebar: one fixed, grouped order for every page.
 *
 * Hermes renders its built-in tabs and its plugin tabs as two separate lists, and
 * our plugins used to each inject their own copy of a link whenever they happened
 * to load, so the order changed from page to page and every click reloaded the
 * app. This script is now the only thing that arranges the sidebar:
 *   - it never moves or clones Hermes' own links (so clicks stay in-app and the
 *     active highlight keeps working); it only sets CSS `order` on them;
 *   - items are grouped by what the owner is doing: the everyday pages on top, then
 *     work, the team, their systems, connections and settings. Hermes' technical
 *     pages sit in a collapsible "Operator tools" group that only appears when the
 *     owner turns it on (Account page); a few Hermes pages that duplicate ours or
 *     do nothing for an owner are not listed at all. This tidies the menu; it is
 *     not access control.
 * Loaded on every page by the proxy (templates/nginx.conf). Safe to fail: if it
 * throws, sct.css reveals the stock sidebar after a short delay.
 */
(function () {
  "use strict";
  if (window.__SCT_NAV__) return;
  window.__SCT_NAV__ = true;

  // path -> [group, position]. Anything not listed lands at the end of Advanced.
  var GROUPS = [
    { id: "main", label: "", items: ["/chat", "/live", "/tasks", "/social"] },                                                 // Overview is added in front of Chat
    { id: "work", label: "Work", items: ["/projects", "/plan", "/team-files", "/brain"] },
    { id: "team", label: "Your team", items: ["/team", "/automations", "/usage", "/orchestration"] },
    { id: "sys", label: "Your systems", items: ["/devices", "/backups"] },
    { id: "conn", label: "Connections", items: ["/connections", "/mailboxes", "/bookings", "/website", "/channels", "/pairing"] },
    { id: "set", label: "Settings", items: ["/security", "/ai-models", "/env", "/skills", "/sessions", "/help"] },
    { id: "adv", label: "Operator tools", items: ["/models", "/profiles", "/mcp", "/plugins", "/cron", "/files", "/webhooks",
        "/config", "/system", "/logs"] }
  ];
  // Pages left out of the menu: Hermes' own task board (Tasks replaces it), usage badges
  // and its own manual, and the Memory page, which Brain replaces. Memory still opens at
  // /memory for anyone who runs the long-term memory service.
  var GONE = { "/kanban": 1, "/achievements": 1, "/docs": 1, "/memory": 1 };
  // Plain names for Hermes pages an owner uses.
  var RENAME = { "/channels": "Messaging", "/pairing": "Messaging access", "/models": "Advanced models", "/env": "Keys", "/sessions": "Chat history" };
  var OPKEY = "sct-operator";
  function operatorOn() { return store(OPKEY) === "1"; }
  function relabel(a, text) {
    try {
      var w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null), t;
      while ((t = w.nextNode())) {
        if (!(t.nodeValue || "").trim()) continue;
        if (t.nodeValue.trim() !== text) t.nodeValue = text;
        return;
      }
    } catch (e) {}
  }
  var CLONES = { "sc-overview-nav": 1, "so-nav": 1, "st-nav": 1, "sa-nav": 1, "sm-nav": 1, "sb-nav": 1 };
  var KEY = "sct-nav-advanced";
  var pos = {}, n = 0;
  GROUPS.forEach(function (g, gi) {
    g.base = (gi + 1) * 1000;
    g.items.forEach(function (p, i) { pos[p] = { g: g, order: g.base + 10 + i }; });
  });
  var ADV = GROUPS[GROUPS.length - 1];

  function store(k, v) {
    try { if (v === undefined) return window.localStorage.getItem(k); window.localStorage.setItem(k, v); } catch (e) {}
    return null;
  }
  function pathOf(a) {
    var h = (a.getAttribute("href") || "").split("?")[0].split("#")[0];
    return h.length > 1 ? h.replace(/\/+$/, "") : h;
  }
  function nativeLink(li) {
    var as = li.querySelectorAll("a[href]");
    for (var i = 0; i < as.length; i++) if (!CLONES[as[i].id]) return as[i];
    return null;
  }
  function header(nav, g) {
    var id = "sct-navh-" + g.id, el = document.getElementById(id);
    if (el && el.parentElement === nav) return el;
    if (el) el.remove();
    el = document.createElement(g.id === "adv" ? "button" : "div");
    el.id = id;
    el.className = "sct-navh" + (g.id === "adv" ? " sct-navh-btn" : "");
    el.style.order = String(g.base);
    if (g.id === "adv") {
      el.type = "button";
      el.addEventListener("click", function () {
        var open = !nav.classList.contains("sct-adv-open");
        nav.classList.toggle("sct-adv-open", open);
        el.setAttribute("aria-expanded", open ? "true" : "false");
        store(KEY, open ? "1" : "0");
      });
    }
    el.textContent = g.label;
    nav.appendChild(el);
    return el;
  }

  function arrange() {
    var side = document.getElementById("app-sidebar");
    var nav = side && side.querySelector("nav");
    if (!nav) return;
    var lis = nav.querySelectorAll("li");
    if (!lis.length) return;

    // Flatten: every wrapper between <nav> and the <li>s stops making its own box,
    // so all items become siblings in one flex column and `order` works across
    // Hermes' two lists. Anything else in there (dividers, list titles) is hidden.
    var extra = ADV.base + 500, cur = location.pathname.replace(/\/+$/, "") || "/", curInAdv = false, seen = {};
    for (var i = 0; i < lis.length; i++) {
      var li = lis[i], a = nativeLink(li);
      for (var p = li.parentElement; p && p !== nav; p = p.parentElement) p.classList.add("sct-flat");
      if (!a) { li.classList.add("sct-hide"); continue; }
      var path = pathOf(a), slot = pos[path];
      if (seen[path] || GONE[path]) { li.classList.add("sct-hide"); continue; }   // a duplicate, or a page we leave out
      seen[path] = 1;
      if (RENAME[path]) relabel(a, RENAME[path]);
      li.classList.remove("sct-hide");
      var isAdv = !slot || slot.g === ADV;
      li.style.order = String(slot ? slot.order : extra++);
      li.classList.toggle("sct-adv", isAdv);
      if (isAdv && (cur === path || cur.indexOf(path + "/") === 0)) curInAdv = true;
    }
    // Hide what is left between the items: dividers and Hermes' own list titles
    // (for example the "Plugins" heading), at the top level and inside wrappers.
    var rest = nav.querySelectorAll(":scope > *, .sct-flat > *");
    for (var r = 0; r < rest.length; r++) {
      var c = rest[r];
      if (c.tagName === "LI" || /^sct-navh-/.test(c.id || "")) continue;
      if (!c.querySelector("li")) c.classList.add("sct-hide");
    }
    for (var gi = 1; gi < GROUPS.length; gi++) header(nav, GROUPS[gi]);
    // Operator tools only show when switched on, or when you are on one of those pages.
    nav.classList.toggle("sct-op", operatorOn() || curInAdv);

    if (!nav.classList.contains("sct-nav")) {
      nav.classList.add("sct-nav");
      // First arrangement on this page load: restore the remembered state.
      var open = store(KEY) === "1" || curInAdv;
      nav.classList.toggle("sct-adv-open", open);
      var b = document.getElementById("sct-navh-adv");
      if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
    } else if (curInAdv && !nav.classList.contains("sct-adv-open")) {
      nav.classList.add("sct-adv-open");   // never hide the page you are on
    }
  }

  // The Overview link is our own (Hermes has no tab for "/"). Navigate in-app
  // instead of reloading: push the URL and let the router pick it up.
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("#sc-overview-nav") : null;
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (location.pathname === "/") { e.preventDefault(); return; }
    try {
      var href = "/" + (location.search || "");
      e.preventDefault();
      window.history.pushState(null, "", href);
      window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    } catch (err) { window.location.assign("/" + (location.search || "")); }
  }, true);

  // Owners stay with the main assistant, which hands work to the others, so the
  // "switch profile" box at the top of the menu is hidden for everyone, Operator tools on or
  // off (it used to return with Operator tools, and owners who maintain their own server kept
  // seeing it). sct.css hides it by id; this also catches it if Hermes renames the element.
  // No page reload here. Hermes puts "?profile=<name>" back on the address by itself
  // on every load, so removing it and reloading (0.55.0) reloaded the page forever.
  function oneProfile() {
    var sw = document.getElementById("hermes-profile-switcher");
    if (!sw) {
      var side = document.querySelector("aside") || document.querySelector("nav");
      var cands = side ? side.querySelectorAll('select, [role="combobox"], button[aria-haspopup]') : [];
      for (var i = 0; i < cands.length; i++) {
        var t = (cands[i].textContent || cands[i].value || "").trim();
        if (/^(this dashboard\b|default$|.*\(default\)$)/i.test(t) && cands[i].getBoundingClientRect().top < 220) { sw = cands[i]; break; }
      }
    }
    if (sw) {
      var box = sw.closest("div[title]") || sw.parentElement;
      if (box && box.style.display !== "none") box.style.display = "none";
    }
  }

  var pending = null;
  function schedule() {
    if (pending) return;
    pending = setTimeout(function () { pending = null; try { pageTag(); } catch (e) {} try { oneProfile(); } catch (e) {} try { arrange(); } catch (e) {} }, 60);
  }
  // Which page is showing, for page-specific styles in sct.css (html[data-sct-page="/channels"]).
  function pageTag() {
    var p = "/" + ((location.pathname || "/").split("/")[1] || "");
    if (document.documentElement.getAttribute("data-sct-page") !== p) document.documentElement.setAttribute("data-sct-page", p);
  }
  function start() {
    try { pageTag(); } catch (e) {}
    try { oneProfile(); } catch (e) {}
    try { arrange(); } catch (e) {}
    try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    window.addEventListener("popstate", schedule);
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  // Two-step sign-in: if this browser's code has expired while the dashboard is open,
  // go to the code page instead of leaving every button failing quietly.
  function codeCheck() {
    try {
      fetch("/api/connectors/mfa/status", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (s) { if (s && s.required && !s.ok) window.location.assign("/sct-brand/mfa.html"); }).catch(function () {});
    } catch (e) {}
  }
  window.addEventListener("sct-operator", schedule);

  // Account: a new install's first sign-in goes to the welcome screen. On every install,
  // the sign-in name at the bottom of the sidebar shows the owner's name and opens Account.
  var acct = null;
  function nameTag() {
    if (!acct) return;
    try {
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), t;
      while ((t = w.nextNode())) {
        var v = (t.nodeValue || "").trim();
        if (v !== acct.username && v !== acct.name) continue;
        var el = t.parentElement, box = el && el.parentElement;
        if (!el || !box || el.closest("a,main,[role=main]") || !/\bvia\s/i.test(box.textContent || "")) continue;
        if (acct.name && v === acct.username) t.nodeValue = t.nodeValue.replace(acct.username, acct.name);
        if (!box.getAttribute("data-sc-acct")) {
          box.setAttribute("data-sc-acct", "1"); box.style.cursor = "pointer"; box.title = "Your account";
          box.addEventListener("click", function (e) {
            if (e.target.closest && e.target.closest("button,a")) return;      // leave sign out alone
            var link = document.querySelector('nav a[href="/security"], a[href="/security"]');
            if (link) link.click(); else window.location.assign("/security");
          });
        }
        return;
      }
    } catch (e) {}
  }
  try {
    fetch("/api/connectors/account/me", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (a) {
        if (!a) return;
        if (a.setup_needed) { window.location.assign("/sct-brand/welcome.html"); return; }
        acct = a; nameTag();
        if ((a.operator_tools ? "1" : "0") !== (store(OPKEY) || "0")) { store(OPKEY, a.operator_tools ? "1" : "0"); schedule(); }
        try { new MutationObserver(function () { clearTimeout(nameTag._t); nameTag._t = setTimeout(nameTag, 150); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
      }).catch(function () {});
  } catch (e) {}

  window.addEventListener("focus", codeCheck);
  setInterval(codeCheck, 5 * 60 * 1000);

  // New in Chat: a task the owner asked for in a chat has reported back. A count sits on
  // Chat in the menu and in the browser tab's title, and a small notice appears once on
  // whatever page the owner is on. It clears when the chat is opened.
  var unread = { n: 0, seen: null, title: null };
  function chatBadge() {
    try {
      var side = document.getElementById("app-sidebar"), a = side && side.querySelector('nav a[href="/chat"], nav a[href$="/chat"]');
      if (a) {
        var b = a.querySelector(".sct-unread");
        if (unread.n && !b) { b = document.createElement("span"); b.className = "sct-unread"; a.appendChild(b); }
        if (b) { if (unread.n) { b.textContent = unread.n > 9 ? "9+" : String(unread.n); b.title = unread.n + " new in Chat"; } else b.remove(); }
      }
      var t = document.title.replace(/^\(\d+\+?\)\s+/, "");
      var want = unread.n ? "(" + (unread.n > 9 ? "9+" : unread.n) + ") " + t : t;
      if (document.title !== want) document.title = want;
    } catch (e) {}
  }
  function chatNotice(u) {
    try {
      if (/^\/chat(\/|$)/.test(location.pathname)) return;      // Chat shows it itself
      var old = document.getElementById("sct-chat-notice"); if (old) old.remove();
      var box = document.createElement("div"); box.id = "sct-chat-notice"; box.setAttribute("role", "status");
      var open = document.createElement("a"); open.href = "/chat";
      var hd = document.createElement("strong"); hd.textContent = u.headline || "New in Chat";
      var tx = document.createElement("span"); tx.textContent = u.title || "";
      var go = document.createElement("em"); go.textContent = "Open Chat";
      open.appendChild(hd); open.appendChild(tx); open.appendChild(go);
      open.addEventListener("click", function () { try { sessionStorage.setItem("sct-chat-open", u.session_id || ""); } catch (e) {} });
      var x = document.createElement("button"); x.type = "button"; x.setAttribute("aria-label", "Dismiss"); x.textContent = "\u00d7";
      x.addEventListener("click", function () { box.remove(); });
      box.appendChild(open); box.appendChild(x); document.body.appendChild(box);
      setTimeout(function () { try { box.remove(); } catch (e) {} }, 20000);
    } catch (e) {}
  }
  function chatCheck() {
    if (document.hidden) return;
    fetch("/api/connectors/chat/updates", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !Array.isArray(j.updates)) return;
        var fresh = j.updates.filter(function (u) { return !u.read; }), top = fresh.length ? fresh[fresh.length - 1] : null;
        var last = 0; try { last = parseInt(localStorage.getItem("sct-chat-noticed") || "0", 10) || 0; } catch (e) {}
        unread.n = j.unread || 0; chatBadge();
        if (top && top.id > last) { try { localStorage.setItem("sct-chat-noticed", String(top.id)); } catch (e) {} chatNotice(top); }
      }).catch(function () {});
  }
  window.addEventListener("sct-chat-unread", function (e) { unread.n = e.detail || 0; chatBadge(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) chatCheck(); });
  setTimeout(chatCheck, 1500);
  setInterval(chatCheck, 20000);
  setInterval(chatBadge, 2000);       // the menu and the title are redrawn by the app when pages change
})();
