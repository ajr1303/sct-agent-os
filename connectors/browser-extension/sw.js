// Agent OS Browser: the background worker. It checks in with Agent OS, and in "agents use it"
// mode carries out one step at a time, only on sites the owner has shared in the popup.
importScripts("shared.js");
const VERSION = chrome.runtime.getManifest().version;
const MAX_TEXT = 40000, MAX_TABS = 6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function badge(c) {
  const on = c.token && c.mode === "drive" && !c.paused;
  chrome.action.setBadgeText({ text: !c.token ? "" : on ? "ON" : c.paused && c.mode === "drive" ? "II" : "" });
  chrome.action.setBadgeBackgroundColor({ color: on ? "#1f9d55" : "#8a6d00" });
}

async function agent() { return await chrome.storage.session.get({ win: null, tabs: [] }); }

async function closeAgentWindow() {
  const st = await agent();
  if (st.win != null) { try { await chrome.windows.remove(st.win); } catch (e) {} }
  await chrome.storage.session.set({ win: null, tabs: [] });
}

async function loaded(tabId, ms) {
  const end = Date.now() + (ms || 15000);
  while (Date.now() < end) {
    let t; try { t = await chrome.tabs.get(tabId); } catch (e) { return null; }
    if (t.status === "complete") return t;
    await sleep(250);
  }
  try { return await chrome.tabs.get(tabId); } catch (e) { return null; }
}

// What an agent may do on the site a tab is showing right now.
async function allowed(url, c, need) {
  const host = AOS.hostOf(url || "");
  if (!host) return { error: "This tab is on a page the owner has not shared with agents. Close it, or open a shared site." };
  if ((c.offLimits || []).includes(host) || host === AOS.hostOf(c.base)) return { error: "Agent OS's own pages are closed to agents in the owner's browser." };
  const lvl = AOS.level(c.sites, host);
  let has = false; try { has = await chrome.permissions.contains({ origins: AOS.origins(host) }); } catch (e) {}
  if (!lvl || !has) return { error: "The owner has not shared " + host + " with agents. Ask them to share it in the Agent OS extension." };
  if (lvl < need) return { error: "The owner lets agents look at " + host + " but not click or type there. Ask them to allow it in the Agent OS extension, saying what you need to do." };
  return { host };
}

async function agentTab(p, c, need) {
  const st = await agent();
  const id = Number(p.tab);
  if (!st.tabs.includes(id)) throw new Error("That is not one of your tabs. Call action tabs, or open the site first.");
  let t; try { t = await chrome.tabs.get(id); } catch (e) { t = null; }
  if (!t) { await chrome.storage.session.set({ win: st.win, tabs: st.tabs.filter((x) => x !== id) }); throw new Error("That tab has been closed."); }
  const a = await allowed(t.url, c, need);
  if (a.error) throw new Error(a.error);
  return t;
}

// ---- What runs inside the page. Each is self-contained: Chrome sends the function's text. ----
function pageRead(max) {
  const seen = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const secret = (el) => (el.getAttribute("type") || "").toLowerCase() === "password" || /cc-|password|one-time-code/.test(el.getAttribute("autocomplete") || "");
  const tidy = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 100);
  document.querySelectorAll("[data-aos-ref]").forEach((e) => e.removeAttribute("data-aos-ref"));
  const out = []; let n = 0;
  const q = "a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[contenteditable=true]";
  for (const el of document.querySelectorAll(q)) {
    if (n >= 200) break;
    const tag = el.tagName.toLowerCase(), type = (el.getAttribute("type") || "").toLowerCase(), role = el.getAttribute("role") || "";
    if ((tag === "input" && type === "hidden") || el.disabled || !seen(el)) continue;
    const sec = secret(el);
    let kind = tag === "a" || role === "link" ? "link" : tag === "select" ? "choice" : tag === "textarea" || el.isContentEditable ? "text box"
      : tag === "input" ? (type === "checkbox" ? "tick box" : type === "radio" ? "option" : /^(submit|button|reset|image)$/.test(type) ? "button" : type === "file" ? "file picker (owner only)" : sec ? "secret box (owner only)" : "text box")
      : role === "checkbox" || role === "switch" ? "tick box" : role === "tab" ? "tab" : "button";
    let label = "";
    if (el.labels && el.labels[0]) label = tidy(el.labels[0].innerText);
    label = label || tidy(el.getAttribute("aria-label")) || tidy(tag === "input" && kind === "button" ? el.value : el.innerText) || tidy(el.getAttribute("placeholder")) || tidy(el.getAttribute("title")) || tidy(el.getAttribute("name")) || tidy(el.getAttribute("alt"));
    let value = "";
    if (!sec) {
      if (kind === "tick box" || kind === "option") value = (el.checked || el.getAttribute("aria-checked") === "true") ? "ticked" : "not ticked";
      else if (tag === "select") value = tidy(el.selectedOptions && el.selectedOptions[0] ? el.selectedOptions[0].text : "");
      else if (kind === "text box" && tag !== "div") value = tidy(el.value);
    }
    if (!label && !value && kind === "link") continue;
    n += 1; el.setAttribute("data-aos-ref", "e" + n);
    out.push({ ref: "e" + n, kind, label, value });
  }
  const text = (document.body ? document.body.innerText : "").replace(/\n{3,}/g, "\n\n");
  return { url: location.href, title: document.title, text: text.slice(0, max), more: text.length > max, elements: out };
}

function pageClick(ref) {
  const el = document.querySelector('[data-aos-ref="' + ref + '"]');
  if (!el) return { error: "That id is not on the page any more. Read the page again." };
  if ((el.getAttribute("type") || "").toLowerCase() === "file") return { error: "Choosing a file is the owner's to do." };
  el.scrollIntoView({ block: "center" });
  el.click();
  return { note: "Clicked " + (String(el.getAttribute("aria-label") || el.innerText || el.value || el.tagName).replace(/\s+/g, " ").trim().slice(0, 60)) + "." };
}

function pageType(ref, text, enter) {
  const el = document.querySelector('[data-aos-ref="' + ref + '"]');
  if (!el) return { error: "That id is not on the page any more. Read the page again." };
  const tag = el.tagName.toLowerCase(), type = (el.getAttribute("type") || "").toLowerCase();
  if (type === "password" || /cc-|password|one-time-code/.test(el.getAttribute("autocomplete") || "")) return { error: "Passwords, sign-in codes and card numbers are the owner's to enter. Stop and ask them." };
  if (type === "file" || type === "checkbox" || type === "radio") return { error: "Use click for that one." };
  el.scrollIntoView({ block: "center" }); el.focus();
  if (tag === "select") {
    const want = String(text).trim().toLowerCase();
    const opt = Array.from(el.options).find((o) => o.text.trim().toLowerCase() === want || o.value.toLowerCase() === want);
    if (!opt) return { error: "No such choice. The choices are: " + Array.from(el.options).map((o) => o.text.trim()).slice(0, 30).join(", ") };
    el.value = opt.value;
  } else if (tag === "input" || tag === "textarea") {
    const proto = tag === "textarea" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
  } else if (el.isContentEditable) {
    el.textContent = text;
  } else return { error: "That is not something you can type into." };
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  if (enter) {
    for (const k of ["keydown", "keypress", "keyup"]) el.dispatchEvent(new KeyboardEvent(k, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    if (el.form) { if (el.form.requestSubmit) el.form.requestSubmit(); else el.form.submit(); }
  }
  return { note: "Typed." + (enter ? " Pressed Enter." : "") };
}

function pageScroll(to) {
  const step = Math.round(window.innerHeight * 0.85);
  if (to === "top") window.scrollTo(0, 0); else if (to === "bottom") window.scrollTo(0, document.documentElement.scrollHeight);
  else window.scrollBy(0, to === "up" ? -step : step);
  return { note: "Scrolled " + to + "." };
}

async function inPage(tabId, func, args) {
  let res;
  try { res = await chrome.scripting.executeScript({ target: { tabId }, func, args: args || [] }); }
  catch (e) { throw new Error("The page could not be reached (it may still be loading, or Chrome does not allow extensions on it)."); }
  const v = res && res[0] ? res[0].result : null;
  if (!v) throw new Error("The page gave no answer. Read it again.");
  if (v.error) throw new Error(v.error);
  return v;
}

async function describe(tabId, extra) {
  let t = null; try { t = await chrome.tabs.get(tabId); } catch (e) {}
  return Object.assign({ tab: tabId, url: (t && t.url) || "", title: (t && t.title) || "" }, extra || {});
}

async function run(cmd, c) {
  const p = cmd.params || {};
  if (c.mode !== "drive") throw new Error("This browser is set to Send this page. Agents cannot use it.");
  if (c.paused) throw new Error("The owner has paused agents in this browser.");
  if (cmd.action === "open") {
    const a = await allowed(p.url, c, 1);
    if (a.error) throw new Error(a.error);
    let st = await agent(), win = null, tab;
    if (st.win != null) { try { win = await chrome.windows.get(st.win); } catch (e) { win = null; } }
    if (!win) {
      win = await chrome.windows.create({ url: p.url, focused: false, width: 1280, height: 900 });
      tab = win.tabs[0]; st = { win: win.id, tabs: [tab.id] };
    } else {
      const live = []; for (const id of st.tabs) { try { await chrome.tabs.get(id); live.push(id); } catch (e) {} }
      if (live.length >= MAX_TABS) throw new Error("You already have " + MAX_TABS + " tabs open. Close one first.");
      tab = await chrome.tabs.create({ windowId: win.id, url: p.url, active: true });
      st = { win: win.id, tabs: live.concat([tab.id]) };
    }
    await chrome.storage.session.set(st);
    await loaded(tab.id);
    return await describe(tab.id);
  }
  if (cmd.action === "tabs") {
    const st = await agent(), out = [];
    for (const id of st.tabs) { try { const t = await chrome.tabs.get(id); out.push({ tab: id, url: t.url || "(a page the owner has not shared)", title: t.title || "" }); } catch (e) {} }
    return { tabs: out };
  }
  if (cmd.action === "close") {
    const st = await agent(), id = Number(p.tab);
    if (!st.tabs.includes(id)) throw new Error("That is not one of your tabs.");
    try { await chrome.tabs.remove(id); } catch (e) {}
    await chrome.storage.session.set({ win: st.win, tabs: st.tabs.filter((x) => x !== id) });
    return { tab: id };
  }
  const need = (cmd.action === "click" || cmd.action === "type") ? 2 : 1;
  const t = await agentTab(p, c, need);
  if (cmd.action === "read") return Object.assign({ tab: t.id }, await inPage(t.id, pageRead, [MAX_TEXT]));
  if (cmd.action === "scroll") return await describe(t.id, await inPage(t.id, pageScroll, [p.to || "down"]));
  const res = cmd.action === "click" ? await inPage(t.id, pageClick, [p.ref]) : await inPage(t.id, pageType, [p.ref, String(p.text == null ? "" : p.text), !!p.enter]);
  await sleep(900); await loaded(t.id, 10000);
  const now = await describe(t.id, res);
  const a = await allowed(now.url, c, 1);
  if (a.error) now.note = (now.note || "") + " The tab is now on a page the owner has not shared, so you cannot read it.";
  return now;
}

// A link an agent's tab opens in a new tab belongs to the agent's window too.
chrome.tabs.onCreated.addListener(async (tab) => {
  const st = await agent();
  if (st.win != null && tab.windowId === st.win && !st.tabs.includes(tab.id)) await chrome.storage.session.set({ win: st.win, tabs: st.tabs.concat([tab.id]) });
});
chrome.windows.onRemoved.addListener(async (id) => { const st = await agent(); if (st.win === id) await chrome.storage.session.set({ win: null, tabs: [] }); });

let running = false, waiting = null;
async function loop() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const c = await AOS.cfg();
      badge(c);
      if (!c.token) break;
      const sites = (c.sites || []).map((s) => ({ host: s.host, level: s.level, until: s.until || 0 }));
      const hold = c.mode === "drive" && !c.paused;
      let j;
      waiting = new AbortController();
      try { j = await AOS.call("poll", { sites, paused: !!c.paused, version: VERSION, wait: hold, seq: Date.now() }, c, waiting.signal); }
      catch (e) {
        if (e.aborted) continue;                 // the owner changed something in the popup: check in again with it now
        if (e.unlinked) { await chrome.storage.local.set({ token: "", lastError: e.message }); await closeAgentWindow(); break; }
        await chrome.storage.local.set({ lastError: e.message });
        break;                                   // the alarm tries again in half a minute
      }
      await chrome.storage.local.set({ mode: j.mode, name: j.name, offLimits: j.off_limits || [], lastOk: Date.now(), lastError: "" });
      if (j.mode !== "drive") await closeAgentWindow();
      if (j.cmd) {
        const now = await AOS.cfg();
        let out;
        try { out = { ok: true, data: await run(j.cmd, now) }; } catch (e) { out = { ok: false, error: String((e && e.message) || e) }; }
        try { await AOS.call("result", Object.assign({ id: j.cmd.id }, out), now); } catch (e) {}
        continue;
      }
      if (!(j.mode === "drive" && !c.paused)) break;
    }
  } finally { running = false; }
}

chrome.alarms.create("check-in", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => { loop(); });
chrome.runtime.onStartup.addListener(() => { loop(); });
chrome.runtime.onInstalled.addListener(() => { loop(); });
chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m && m.type === "changed") { (async () => { const c = await AOS.cfg(); badge(c); if (c.paused || c.mode !== "drive" || !c.token) await closeAgentWindow(); if (waiting) { try { waiting.abort(); } catch (e) {} } loop(); reply({ ok: true }); })(); return true; }
});
loop();
