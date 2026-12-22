// The popup: link the browser, send the page on screen, and choose which sites agents may use.
const $ = (id) => document.getElementById(id);
let tab = null, cfg = null, sentFor = "";

function say(text, bad) { const m = $("msg"); m.textContent = text || ""; m.hidden = !text; m.className = bad ? "bad" : ""; }
function clock(ms) { return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
async function changed() { try { await chrome.runtime.sendMessage({ type: "changed" }); } catch (e) {} }
function el(tag, props, kids) { const e = Object.assign(document.createElement(tag), props || {}); (kids || []).forEach((k) => e.append(k)); return e; }

async function refresh() {
  cfg = await AOS.cfg();
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  tab = tabs[0] || null;
  $("pair").hidden = !!cfg.token; $("main").hidden = !cfg.token;
  if (!cfg.token) { $("who").textContent = "Not linked"; if (cfg.lastError) say(cfg.lastError, true); return; }
  $("who").textContent = "Linked as " + (cfg.name || "this browser");
  const drive = cfg.mode === "drive";
  const mb = $("modebox");
  mb.className = "box" + (drive ? (cfg.paused ? " warn" : " on") : "");
  mb.textContent = drive
    ? (cfg.paused ? "Paused. Agents cannot use this browser until you resume." : "Agents you chose may use this browser, in their own window, on the sites you share below.")
    : "Agents cannot use this browser. You send pages yourself. To let agents use it, change this browser to \"Agents use it\" on the Connections page.";
  $("pausebox").hidden = !drive;
  $("pause").textContent = cfg.paused ? "Resume agents" : "Pause agents now";
  $("pause").className = cfg.paused ? "primary" : "danger";
  $("drive").hidden = !drive;
  if (cfg.lastError) say(cfg.lastError, true);
  if (drive) drawSites();
}

function drawSites() {
  const host = tab ? AOS.hostOf(tab.url || "") : "";
  const box = $("site"), btns = $("sitebtns");
  btns.textContent = "";
  const off = host && ((cfg.offLimits || []).includes(host) || host === AOS.hostOf(cfg.base));
  if (!host) box.textContent = "Open a website to share it.";
  else if (off) box.textContent = host + " is Agent OS itself. It is never shared with agents.";
  else {
    const lvl = AOS.level(cfg.sites, host), s = (cfg.sites || []).find((x) => x.host === host);
    box.textContent = host + ": " + (lvl === 2 ? "agents may look, click and type until " + clock(s.until) + "." : lvl === 1 ? "agents may look, not click or type." : "not shared.");
    if (!lvl) btns.append(el("button", { textContent: "Let agents look", onclick: () => share(host, "view", 0) }));
    btns.append(el("button", { textContent: "Look and click for 1 hour", onclick: () => share(host, "act", Date.now() + 3600e3) }));
    const mid = new Date(); mid.setHours(23, 59, 0, 0);
    btns.append(el("button", { textContent: "Look and click until tonight", onclick: () => share(host, "act", mid.getTime()) }));
    if (lvl === 2) btns.append(el("button", { textContent: "Look only", onclick: () => share(host, "view", 0) }));
  }
  const list = $("sites"); list.textContent = "";
  if (!(cfg.sites || []).length) list.append(el("div", { className: "dim", textContent: "None yet. Agents cannot open anything." }));
  (cfg.sites || []).forEach((s) => {
    const lvl = AOS.level(cfg.sites, s.host);
    list.append(el("div", { className: "row" }, [
      el("div", {}, [el("b", { textContent: s.host }), el("span", { textContent: lvl === 2 ? "Look, click and type until " + clock(s.until) : "Look only" })]),
      el("button", { textContent: "Stop sharing", onclick: () => unshare(s.host) })]));
  });
}

async function share(host, level, until) {
  say("");
  let ok = false, why = "";
  try { ok = await chrome.permissions.request({ origins: AOS.origins(host) }); } catch (e) { ok = false; why = String((e && e.message) || e); }
  if (!ok) { say(why ? "Chrome refused to share " + host + " (" + why + "). It is not shared." : "You did not allow " + host + " in Chrome's prompt, so it is not shared.", true); return; }
  const sites = (cfg.sites || []).filter((s) => s.host !== host).concat([{ host, level, until }]).sort((a, b) => a.host.localeCompare(b.host));
  await chrome.storage.local.set({ sites });
  await changed(); await refresh();
}

async function unshare(host) {
  await chrome.storage.local.set({ sites: (cfg.sites || []).filter((s) => s.host !== host) });
  if (host !== AOS.hostOf(cfg.base)) { try { await chrome.permissions.remove({ origins: AOS.origins(host) }); } catch (e) {} }
  await changed(); await refresh();
}

$("pause").onclick = async () => { await chrome.storage.local.set({ paused: !cfg.paused }); await changed(); await refresh(); };

$("link").onclick = async () => {
  say("");
  let base = $("base").value.trim().replace(/\/+$/, "");
  if (base && !/^https?:\/\//i.test(base)) base = "https://" + base;
  let u; try { u = new URL(base); } catch (e) { u = null; }
  if (!u || !AOS.hostOf(base)) { say("Type your Agent OS address, such as https://agent-os.example.com.", true); return; }
  const code = $("code").value.trim();
  if (code.replace(/[^A-Za-z0-9]/g, "").length < 8) { say("Type the 8-character code from the Connections page.", true); return; }
  let ok = false;
  try { ok = await chrome.permissions.request({ origins: [u.origin + "/*"] }); } catch (e) { ok = false; }
  if (!ok) { say("Chrome needs your permission to reach that address.", true); return; }
  $("link").disabled = true;
  try {
    const j = await AOS.call("pair", { code, name: $("pname").value.trim(), address: u.origin, version: chrome.runtime.getManifest().version }, { base: u.origin, token: "" });
    await chrome.storage.local.set({ base: u.origin, token: j.token, name: j.name, mode: j.mode || "send", paused: false, sites: [], offLimits: j.off_limits || [], lastError: "" });
    await changed(); await refresh();
    say("Linked. This browser starts on \"Send this page\". Agents cannot use it unless you change that on the Connections page.");
  } catch (e) { say(e.message, true); }
  $("link").disabled = false;
};

async function loadTasks() {
  try {
    const j = await AOS.call("tasks", {});
    const sel = $("task"), keep = sel.value || sentFor;
    while (sel.options.length > 1) sel.remove(1);
    (j.tasks || []).forEach((t) => sel.add(new Option(t.key + (t.agent ? " · " + t.agent : "") + ": " + t.question, t.key)));
    if (keep) sel.value = keep;
  } catch (e) { if (e.unlinked) { await chrome.storage.local.set({ token: "", lastError: e.message }); await refresh(); } }
}

$("send").onclick = async () => {
  say("");
  if (!tab || !AOS.hostOf(tab.url || "")) { say("Open the web page you want to send, then press the extension again.", true); return; }
  $("send").disabled = true;
  try {
    let page = { title: tab.title || "", text: "" };
    try {
      const r = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ title: document.title, text: (document.body ? document.body.innerText : "").replace(/\n{3,}/g, "\n\n").slice(0, 40000) }) });
      if (r && r[0] && r[0].result) page = r[0].result;
    } catch (e) {}
    let shot = "", why = "";
    try { shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 60 }); } catch (e) { why = String((e && e.message) || e); }
    if (why) console.warn("no picture:", why);
    if (!page.text && !shot) throw new Error("Chrome does not let extensions read this page.");
    const j = await AOS.call("page", { url: tab.url, title: page.title, text: page.text, shot, task: $("task").value });
    sentFor = j.task || "";
    $("sent").hidden = !sentFor;
    $("sentline").textContent = sentFor ? j.count + (j.count === 1 ? " page" : " pages") + " sent for " + sentFor + "." : "";
    say(sentFor ? "Sent" + (j.picture ? "" : " (text only, no picture)") + ". Open the next page and send it too, or tell the agent you are done." : "Sent" + (j.picture ? "" : " (text only, no picture)") + ". Your agents can read it.");
  } catch (e) { say(e.message, true); }
  $("send").disabled = false;
};

$("done").onclick = async () => {
  $("done").disabled = true;
  try { const j = await AOS.call("pages-done", { task: sentFor }); say(j.message); $("sent").hidden = true; sentFor = ""; await loadTasks(); }
  catch (e) { say(e.message, true); }
  $("done").disabled = false;
};

$("open").onclick = (e) => { e.preventDefault(); chrome.tabs.create({ url: cfg.base + "/connections" }); };
$("unlink").onclick = async () => {
  if (!confirm("Unlink this browser from Agent OS? Shared sites are forgotten. To remove it fully, also press Remove on the Connections page.")) return;
  for (const s of cfg.sites || []) { try { await chrome.permissions.remove({ origins: AOS.origins(s.host) }); } catch (e) {} }
  await chrome.storage.local.set({ token: "", sites: [], paused: false, lastError: "" });
  await changed(); await refresh(); say("Unlinked.");
};

(async () => { await refresh(); if (cfg.token) { await changed(); await loadTasks(); setTimeout(refresh, 1200); } })();
