"""Speech for the dashboard: turns a recording into text, and text into a spoken reply.

Both engines run on the CPU from models baked into this image, so nothing here needs the
internet and this container is given none. It holds no secrets and keeps nothing: audio comes
in, text or audio goes out, and the temporary file is removed.
"""
import io
import os
import tempfile
import threading
import wave

from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

WHISPER_DIR = os.environ.get("WHISPER_DIR") or "/models/whisper"
PIPER_DIR = os.environ.get("PIPER_DIR") or "/models/piper"
MAX_AUDIO = 12 * 1024 * 1024
MAX_TEXT = 1500

_stt = None
_voices = {}
_stt_lock, _tts_lock = threading.Lock(), threading.Lock()


def _whisper():
    global _stt
    if _stt is None:
        from faster_whisper import WhisperModel
        _stt = WhisperModel(WHISPER_DIR, device="cpu", compute_type="int8", local_files_only=True)
    return _stt


def voices():
    try:
        return sorted(f[:-5] for f in os.listdir(PIPER_DIR) if f.endswith(".onnx"))
    except OSError:
        return []


def _voice(name):
    if name not in _voices:
        from piper_tts import PiperVoice
        _voices[name] = PiperVoice.load(os.path.join(PIPER_DIR, name + ".onnx"))
    return _voices[name]


def transcribe(data: bytes, lang: str = "") -> dict:
    """Text from a recording in any common format (webm, mp4, ogg, wav, mp3)."""
    with tempfile.NamedTemporaryFile(suffix=".audio") as f:
        f.write(data); f.flush()
        with _stt_lock:
            segs, info = _whisper().transcribe(f.name, language=(lang or None), vad_filter=True, beam_size=5,
                                               condition_on_previous_text=False)
            text = " ".join(s.text.strip() for s in segs).strip()
    return {"text": text, "seconds": round(float(getattr(info, "duration", 0) or 0), 1), "language": getattr(info, "language", "") or ""}


def speak(text: str, voice: str = "") -> bytes:
    """A WAV of the text in a local voice."""
    have = voices()
    if not have:
        raise RuntimeError("no local voice is installed")
    name = voice if voice in have else have[0]
    buf = io.BytesIO()
    with _tts_lock, wave.open(buf, "wb") as w:
        _voice(name).synthesize_wav(text, w)
    return buf.getvalue()


# Plain Starlette: nothing here needs more, and the fewer moving parts in this image the better.
def _fail(status, detail):
    return JSONResponse({"detail": detail}, status_code=status)


async def health(request):
    return JSONResponse({"ok": True, "stt": os.path.isdir(WHISPER_DIR) and bool(os.listdir(WHISPER_DIR)), "voices": voices()})


async def transcribe_route(request):
    buf = bytearray()
    async for chunk in request.stream():
        buf.extend(chunk)
        if len(buf) > MAX_AUDIO:
            return _fail(413, "That recording is too long.")
    if len(buf) < 200:
        return _fail(400, "The recording was empty.")
    try:
        return JSONResponse(await run_in_threadpool(transcribe, bytes(buf), (request.query_params.get("lang") or "")[:8]))
    except Exception as e:
        return _fail(422, "The recording could not be read (%s)." % type(e).__name__)


async def speak_route(request):
    try:
        body = await request.json()
    except Exception:
        body = {}
    body = body if isinstance(body, dict) else {}
    text = " ".join(str(body.get("text") or "").split())[:MAX_TEXT]
    if not text:
        return _fail(400, "Nothing to say.")
    try:
        return Response(content=await run_in_threadpool(speak, text, str(body.get("voice") or "")), media_type="audio/wav")
    except Exception as e:
        return _fail(500, "The voice could not speak (%s)." % type(e).__name__)


app = Starlette(routes=[Route("/health", health), Route("/transcribe", transcribe_route, methods=["POST"]),
                        Route("/speak", speak_route, methods=["POST"])])
