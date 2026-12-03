"""Turns one self-contained animated web page into an MP4.

The page is loaded in a headless browser with the clock taken over, stepped one frame at a
time, photographed, and the frames are encoded. Nothing here can reach the network: the
container sits on a network with no way out, and the browser is told to refuse every
request that is not already inside the page.
"""
import os
import subprocess
import tempfile
import threading

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from playwright.sync_api import sync_playwright

MAX_SECONDS = 20
FPS = 30
MAX_HTML = 12 * 1024 * 1024
_SIZES = {"tall": (540, 960), "wide": (960, 540), "square": (540, 540)}     # drawn at 2x: 1080 wide for tall
_lock = threading.Lock()
PAGE_URL = "http://video.invalid/"       # never fetched: the page is handed to the browser directly

# Replaces the page's clock. Timers, animation frames, CSS animations and transitions all move
# only when __tick(ms) is called, so every frame is exact however slow the machine is.
CLOCK = r"""(() => {
  let now = 0, prev = 0, seq = 1, rafs = [];
  const t0 = 1767225600000, timers = new Map(), born = new WeakMap(), RealDate = Date;
  performance.now = () => now;
  window.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(t0 + now); }
    static now() { return t0 + now; }
  };
  window.requestAnimationFrame = cb => { rafs.push([seq, cb]); return seq++; };
  window.cancelAnimationFrame = id => { rafs = rafs.filter(r => r[0] !== id); };
  window.setTimeout = (fn, d, ...args) => { const id = seq++; timers.set(id, { at: now + Math.max(0, +d || 0), fn, args, every: 0 }); return id; };
  window.setInterval = (fn, d, ...args) => { const id = seq++, e = Math.max(1, +d || 0); timers.set(id, { at: now + e, fn, args, every: e }); return id; };
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
  const settle = () => { for (const a of document.getAnimations()) { try { if (!born.has(a)) born.set(a, prev); a.pause(); a.currentTime = now - born.get(a); } catch (e) {} } };
  window.__tick = to => {
    for (let guard = 0; guard < 20000; guard++) {
      let next = null, nid = 0;
      for (const [id, t] of timers) if (t.at <= to && (!next || t.at < next.at)) { next = t; nid = id; }
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every) next.at += next.every; else timers.delete(nid);
      try { if (typeof next.fn === "function") next.fn(...next.args); } catch (e) {}
    }
    now = to;
    const run = rafs; rafs = [];
    for (const r of run) { try { r[1](now); } catch (e) {} }
    settle(); prev = now;
  };
})()"""


def render(html: str, shape: str = "tall", seconds: float = 8.0) -> bytes:
    w, h = _SIZES.get(shape, _SIZES["tall"])
    seconds = max(2.0, min(float(seconds), float(MAX_SECONDS)))
    frames = int(round(seconds * FPS))
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        out = os.path.join(tmp, "out.mp4")
        enc = subprocess.Popen(
            ["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-",
             "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-shortest",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", str(FPS),
             "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", out],
            stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        browser = pw.chromium.launch(
            executable_path=os.environ.get("CHROME_PATH") or None,
            args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--host-resolver-rules=MAP * ~NOTFOUND",
                  "--disable-background-networking", "--mute-audio"])
        try:
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, java_script_enabled=True,
                                      service_workers="block", accept_downloads=False)
            # Everything the page needs must already be inside it.
            def gate(route):
                u = route.request.url
                if u == PAGE_URL:
                    route.fulfill(status=200, content_type="text/html; charset=utf-8", body=html)
                elif u.startswith(("data:", "about:", "blob:")):
                    route.continue_()
                else:
                    route.abort()
            ctx.route("**/*", gate)
            page = ctx.new_page()
            page.set_default_timeout(20000)
            page.add_init_script(CLOCK)
            page.goto(PAGE_URL, wait_until="load")
            page.evaluate("() => document.fonts && document.fonts.ready.then(() => 1)")
            for i in range(frames):
                page.evaluate("t => window.__tick(t)", i * 1000.0 / FPS)
                enc.stdin.write(page.screenshot(type="jpeg", quality=92, animations="allow", caret="hide"))
        finally:
            browser.close()
            try:
                enc.stdin.close()
            except Exception:
                pass
        err = enc.stderr.read().decode("utf-8", "replace")[-300:]
        if enc.wait(timeout=120) != 0 or not os.path.exists(out):
            raise RuntimeError("encoding failed: " + err)
        with open(out, "rb") as f:
            return f.read()


app = FastAPI()


class RenderIn(BaseModel):
    html: str
    shape: str = "tall"
    seconds: float = 8.0


@app.get("/health")
def health():
    return {"ok": True, "max_seconds": MAX_SECONDS}


@app.post("/render")
def render_route(b: RenderIn):
    if not b.html.strip() or len(b.html.encode("utf-8", "ignore")) > MAX_HTML:
        raise HTTPException(status_code=400, detail="The page is empty or too large.")
    if not _lock.acquire(timeout=300):          # one render at a time keeps memory bounded
        raise HTTPException(status_code=503, detail="Another video is still rendering. Try again in a minute.")
    try:
        data = render(b.html, b.shape, b.seconds)
    except Exception as e:
        raise HTTPException(status_code=500, detail=("The page could not be rendered: %s" % e)[:400])
    finally:
        _lock.release()
    return Response(content=data, media_type="video/mp4")
