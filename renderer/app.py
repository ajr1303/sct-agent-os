"""Turns one self-contained web page into an MP4, or into still pictures.

The page is loaded in a headless browser with the clock taken over, stepped one frame at a
time, photographed, and the frames are encoded. Nothing here can reach the network: the
container sits on a network with no way out, and the browser is told to refuse every
request that is not already inside the page.
"""
import base64
import io
import os
import subprocess
import tempfile
import threading
import wave

try:                      # only the music needs it; without it videos are silent, as before
    import numpy as np
except Exception:         # pragma: no cover
    np = None

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from playwright.sync_api import sync_playwright

MAX_SECONDS = 60
FPS = 30
MAX_HTML = 12 * 1024 * 1024
# Drawn at 2x: tall is 1080 by 1920, portrait 1080 by 1350 (the tallest a feed post may be).
_SIZES = {"tall": (540, 960), "wide": (960, 540), "square": (540, 540), "portrait": (540, 675)}
MAX_SLIDES = 10
MUSIC = ("upbeat", "calm")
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

def music(kind: str, seconds: float) -> bytes:
    """A background track made here from sine waves, so it belongs to nobody: soft chords, a bass
    note and plucked notes, in stereo, faded in and out to fit the length. Returns a WAV file."""
    if np is None or kind not in MUSIC:
        raise RuntimeError("no music")
    calm = kind == "calm"
    sr, T = 44100, float(seconds)
    t = np.arange(int(sr * T)) / sr
    beat = 60.0 / (76 if calm else 96)
    bar = 4 * beat
    chords = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]]
    if calm:
        chords = [chords[2], chords[0], chords[1], chords[3]]
    L, R = np.zeros_like(t), np.zeros_like(t)

    def hz(m):
        return 440.0 * 2 ** ((m - 69) / 12.0)

    def add(buf, at, piece, gain):
        a0 = int(at * sr)
        if a0 >= len(buf):
            return
        a1 = min(len(buf), a0 + len(piece))
        buf[a0:a1] += piece[:a1 - a0] * gain

    start = 0.0 if T < 8 else bar          # the beat comes in after one bar on a longer video
    for b in range(int(T / bar) + 1):
        ch = chords[b % 4]
        x = np.arange(int((bar + 0.4) * sr)) / sr
        e = np.clip(x / 0.5, 0, 1) * np.clip((x[-1] - x) / 0.6, 0, 1)
        for i, m in enumerate(ch):
            f = hz(m)
            w = (np.sin(2 * np.pi * f * x) + np.sin(2 * np.pi * f * 1.004 * x + 1) / 1.3
                 + np.sin(2 * np.pi * f * 0.996 * x + 2) / 1.3 + 0.25 * np.sin(2 * np.pi * 2 * f * x)) * e
            pan = 0.35 + 0.1 * i
            add(L, b * bar, w, 0.045 * (1 - pan))
            add(R, b * bar, w, 0.045 * pan)
        fb = hz(ch[0] - 12)
        bass = (np.sin(2 * np.pi * fb * x) + 0.3 * np.sin(2 * np.pi * 2 * fb * x)) * e
        add(L, b * bar, bass, 0.11)
        add(R, b * bar, bass, 0.11)
        y = np.arange(int(0.9 * sr)) / sr
        for k in range(8):
            at = b * bar + k * beat / 2
            soft = calm or at < start
            if at > T - 2 or (soft and k % 4 and not (calm and k % 2 == 0)):
                continue
            m = ch[[0, 2, 1, 3, 2, 3, 1, 2][k]] + 12
            pluck = np.sin(2 * np.pi * hz(m) * y) * np.exp(-y * 5.5) * np.clip(y / 0.004, 0, 1)
            pn = 0.3 if k % 2 else 0.7
            add(L, at, pluck, (0.06 if soft else 0.085) * (1 - pn))
            add(R, at, pluck, (0.06 if soft else 0.085) * pn)
        if not calm:
            z = np.arange(int(0.35 * sr)) / sr
            kick = np.sin(2 * np.pi * (48 * z + 5 * (1 - np.exp(-z * 18)))) * np.exp(-z * 11)
            for k in (0, 2):
                at = b * bar + k * beat
                if start <= at <= T - 3:
                    add(L, at, kick, 0.22)
                    add(R, at, kick, 0.22)
    fade = np.clip(t / min(1.2, T / 4), 0, 1) * np.clip((T - t) / min(2.2, T / 3), 0, 1)
    st = np.stack([L, R], 1) * fade[:, None]
    st = np.tanh(st * 1.6) / np.tanh(1.6)
    st *= 0.6 / max(1e-9, float(np.abs(st).max()))
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((st * 32767).astype("<i2").tobytes())
    return out.getvalue()


MAX_CLIPS, CLIP_SECONDS, MAX_CLIP_BYTES = 4, 12, 40 * 1024 * 1024
_WAIT_CLIPS = "() => Promise.all([...document.querySelectorAll('img.clipimg')].map(i => i.decode().catch(() => 0)))"


def _unpack_clips(clips, tmp, w, h):
    """Footage for a page: each clip becomes numbered stills, 30 a second, cut to fill the frame.
    The page shows them one at a time as its clock moves, so footage stays in step with the rest."""
    if not clips:
        return ""
    root = os.path.join(tmp, "clips")
    for name, b64 in list(clips.items())[:MAX_CLIPS]:
        if not name.isalnum() or len(name) > 12:
            continue
        data = base64.b64decode(b64)
        if len(data) > MAX_CLIP_BYTES:
            raise RuntimeError("a clip is over 40 MB")
        d = os.path.join(root, name)
        os.makedirs(d, exist_ok=True)
        src = os.path.join(d, "in.mp4")
        with open(src, "wb") as f:
            f.write(data)
        r = subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-t", str(CLIP_SECONDS), "-an",
             "-vf", "fps=%d,scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d" % (FPS, 2 * w, 2 * h, 2 * w, 2 * h),
             "-q:v", "5", os.path.join(d, "%05d.jpg")], capture_output=True, timeout=180)
        os.remove(src)
        if r.returncode != 0 or not any(x.endswith(".jpg") for x in os.listdir(d)):
            raise RuntimeError("a clip could not be read as video: " + r.stderr.decode("utf-8", "replace")[-200:])
    return root


def _open(pw, html, w, h, clipdir=""):
    """A browser page holding html, with its clock taken over and the network shut."""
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
            elif clipdir and u.startswith(PAGE_URL + "clip/"):
                name, _, frame = u[len(PAGE_URL) + 5:].partition("/")
                d = os.path.join(clipdir, name)
                if not name.isalnum() or not frame.replace(".jpg", "").isdigit() or not os.path.isdir(d):
                    return route.abort()
                path = os.path.join(d, frame)
                if not os.path.exists(path):       # past the end of the clip: hold its last frame
                    path = os.path.join(d, sorted(os.listdir(d))[-1])
                with open(path, "rb") as f:
                    route.fulfill(status=200, content_type="image/jpeg", body=f.read())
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
    except Exception:
        browser.close()
        raise
    return browser, page


def render(html: str, shape: str = "tall", seconds: float = 8.0, track: str = "", clips=None) -> bytes:
    w, h = _SIZES.get(shape, _SIZES["tall"])
    seconds = max(2.0, min(float(seconds), float(MAX_SECONDS)))
    frames = int(round(seconds * FPS))
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        out = os.path.join(tmp, "out.mp4")
        sound = ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"]
        if track in MUSIC and np is not None:
            wav = os.path.join(tmp, "music.wav")
            with open(wav, "wb") as f:
                f.write(music(track, seconds))
            sound = ["-i", wav]
        enc = subprocess.Popen(
            ["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-"]
            + sound + ["-shortest",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", str(FPS),
             "-c:a", "aac", "-b:a", "160k" if len(sound) == 2 else "96k", "-movflags", "+faststart", out],
            stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        browser = None
        try:
            clipdir = _unpack_clips(clips, tmp, w, h)
            browser, page = _open(pw, html, w, h, clipdir)
            for i in range(frames):
                page.evaluate("t => window.__tick(t)", i * 1000.0 / FPS)
                if clipdir:
                    page.evaluate(_WAIT_CLIPS)
                enc.stdin.write(page.screenshot(type="jpeg", quality=92, animations="allow", caret="hide"))
        finally:
            if browser:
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


def render_images(html: str, shape: str = "portrait", at: float = 4.0, clips=None, ats=None, jpeg: bool = False) -> list:
    """Still pictures of a page, as PNG. Each element with class "slide" becomes one picture, in
    page order; a page with none is one picture. The clock is moved on first, so anything that
    animates in has arrived."""
    w, h = _SIZES.get(shape, _SIZES["portrait"])
    at = max(0.0, min(float(at), float(MAX_SECONDS)))
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        clipdir = _unpack_clips(clips, tmp, w, h)
        browser, page = _open(pw, html, w, h, clipdir)
        try:
            if ats:        # one still of the whole frame at each moment, for a preview of a video
                shots = []
                for t in sorted(max(0.0, min(float(x), float(MAX_SECONDS))) for x in list(ats)[:8]):
                    page.evaluate("t => window.__tick(t)", t * 1000.0)
                    if clipdir:
                        page.evaluate(_WAIT_CLIPS)
                    shots.append(page.screenshot(type="jpeg", quality=80, animations="allow", caret="hide"))
                return shots
            for ms in (0.0, at * 500.0, at * 1000.0):
                page.evaluate("t => window.__tick(t)", ms)
            if clipdir:
                page.evaluate(_WAIT_CLIPS)
            if jpeg:
                return [page.screenshot(type="jpeg", quality=82, animations="allow", caret="hide")]
            boxes = page.evaluate(
                "() => [...document.querySelectorAll('.slide')].map(e => { const r = e.getBoundingClientRect();"
                " return [r.left + window.scrollX, r.top + window.scrollY, r.width, r.height]; })")
            boxes = [b for b in boxes if b[2] >= 8 and b[3] >= 8][:MAX_SLIDES]
            if not boxes:
                return [page.screenshot(type="png", animations="allow", caret="hide")]
            return [page.screenshot(type="png", animations="allow", caret="hide", full_page=True,
                                    clip={"x": x, "y": y, "width": w, "height": h}) for x, y, _, _ in boxes]
        finally:
            browser.close()


app = FastAPI()


class RenderIn(BaseModel):
    html: str
    shape: str = "tall"
    seconds: float = 8.0
    music: str = ""
    clips: dict = {}


class ImageIn(BaseModel):
    html: str
    shape: str = "portrait"
    at: float = 4.0
    clips: dict = {}
    ats: list = []
    jpeg: bool = False


# One real render when the service starts. A build can import every library and still be unable
# to start its browser (a missing system library, for example), and then every request fails the
# same way. "works" says which it is, so the caller can tell the owner the cause once instead of
# trying again and again.
_self = {"works": None, "why": ""}


def _self_test():
    try:
        with _lock:
            pic = render_images("<!doctype html><html><body style='margin:0;background:#123'><h1>ok</h1></body></html>", "square", 0)
        if not pic or pic[0][:4] != b"\x89PNG":
            raise RuntimeError("no picture came back")
        _self.update(works=True, why="")
    except Exception as e:
        _self.update(works=False, why=(str(e).strip().splitlines() or ["unknown error"])[-1][:300])
        print("self-test failed: %s" % _self["why"], flush=True)


@app.on_event("startup")
def _startup():
    threading.Thread(target=_self_test, daemon=True).start()


@app.get("/health")
def health():
    # "images" and "music" tell the caller what this build can do: an older one answers with neither.
    return {"ok": True, "max_seconds": MAX_SECONDS, "images": True, "max_slides": MAX_SLIDES, "clips": MAX_CLIPS, "previews": True,
            "music": list(MUSIC) if np is not None else [], "works": _self["works"], "why": _self["why"]}


def _locked(work):
    if not _lock.acquire(timeout=400):          # one render at a time keeps memory bounded
        raise HTTPException(status_code=503, detail="Another video is still rendering. Try again in a minute.")
    try:
        return work()
    except Exception as e:
        raise HTTPException(status_code=500, detail=("The page could not be rendered: %s" % e)[:400])
    finally:
        _lock.release()


def _checked(html):
    if not html.strip() or len(html.encode("utf-8", "ignore")) > MAX_HTML:
        raise HTTPException(status_code=400, detail="The page is empty or too large.")


@app.post("/render-image")
def render_image_route(b: ImageIn):
    _checked(b.html)
    pics = _locked(lambda: render_images(b.html, b.shape, b.at, b.clips, b.ats, b.jpeg))
    return {"images": [base64.b64encode(p).decode() for p in pics]}


@app.post("/render")
def render_route(b: RenderIn):
    _checked(b.html)
    data = _locked(lambda: render(b.html, b.shape, b.seconds, b.music, b.clips))
    return Response(content=data, media_type="video/mp4")
