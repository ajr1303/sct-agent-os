// Used by the background worker and the popup. No page ever loads this file.
const AOS = {
  DEFAULTS: { base: "", token: "", name: "", mode: "send", paused: false, sites: [], offLimits: [], lastOk: 0, lastError: "" },
  async cfg() { return await chrome.storage.local.get(AOS.DEFAULTS); },
  hostOf(url) {
    try { const u = new URL(url); return (u.protocol === "https:" || u.protocol === "http:") ? u.hostname.toLowerCase() : ""; }
    catch (e) { return ""; }
  },
  // The owner's choice for a site: 0 not shared, 1 look, 2 look and click (until its time runs out).
  level(sites, host) {
    let best = 0;
    for (const s of sites || []) {
      if (!s || s.host !== host) continue;
      let l = s.level === "act" ? 2 : 1;
      if (l === 2 && !(Number(s.until) > Date.now())) l = 1;
      best = Math.max(best, l);
    }
    return best;
  },
  // One pattern per scheme. Chrome only grants a pattern that fits inside a single entry of the
  // manifest's optional_host_permissions ("https://*/*", "http://*/*"); "*://host/*" fits neither
  // and is refused outright, before any prompt.
  origins(host) { return ["https://" + host + "/*", "http://" + host + "/*"]; },
  async call(path, body, c, signal) {
    c = c || await AOS.cfg();
    let r;
    try {
      r = await fetch(c.base + "/api/connectors/browser/ext/" + path, {
        method: "POST", credentials: "include",
        headers: Object.assign({ "Content-Type": "application/json" }, c.token ? { Authorization: "Bearer " + c.token } : {}),
        body: JSON.stringify(body || {}), signal
      });
    } catch (e) {
      if (e && e.name === "AbortError") { const stop = new Error("stopped"); stop.aborted = true; throw stop; }
      const err = new Error("Agent OS could not be reached. Check the address and that you are online."); err.status = 0; throw err;
    }
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) {
      const said = j && (j.error || j.detail);
      const err = new Error((typeof said === "string" && said) || (r.status === 401 || r.status === 403 || r.redirected ? "Sign in to your Agent OS dashboard in this browser, then try again." : "Agent OS answered with an error (" + r.status + ")."));
      err.status = r.status; err.unlinked = r.status === 401 && typeof said === "string" && !!said;
      throw err;
    }
    return j;
  }
};
