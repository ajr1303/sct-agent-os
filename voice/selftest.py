"""Run while the image is built. Starts the service exactly as it runs, then over HTTP: checks
its health, has the local voice say a sentence, and has the transcriber listen to it. The build
stops if any of that fails, so a broken engine or a broken web layer is found here, with the
reason on screen, and not later by someone holding the microphone button."""
import json
import sys
import threading
import time
import urllib.request

import uvicorn

import app

PORT = 8011
server = uvicorn.Server(uvicorn.Config(app.app, host="127.0.0.1", port=PORT, log_level="warning"))
threading.Thread(target=server.run, daemon=True).start()


def call(path, data=None, ctype="application/json"):
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (PORT, path), data=data, headers={"Content-Type": ctype} if data else {})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.status, r.read()


for _ in range(60):
    try:
        code, body = call("/health")
        break
    except Exception:
        time.sleep(0.5)
else:
    sys.exit("voice self-test failed: the service did not start")
health = json.loads(body)
print("health:", health)
if code != 200 or not health.get("stt") or not health.get("voices"):
    sys.exit("voice self-test failed: health says %s" % health)

said = "Good morning. Three tasks are waiting for you today."
code, wav = call("/speak", json.dumps({"text": said}).encode())
code2, body = call("/transcribe?lang=en", wav, "application/octet-stream")
heard = json.loads(body)["text"].lower()
print("said:  ", said)
print("heard: ", heard)
hits = sum(w in heard for w in ("morning", "three", "tasks", "waiting", "today"))
server.should_exit = True
if code != 200 or code2 != 200 or len(wav) < 20000 or hits < 4:
    sys.exit("voice self-test failed: %d bytes of audio, %d of 5 words heard" % (len(wav), hits))
print("voice self-test passed")
