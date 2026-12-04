"""Run while the image is built: say a sentence with the local voice, listen to it with the
local transcriber, and stop the build if the words do not come back. A broken engine is then
found at build time, with the reason on screen, not later by someone holding the mic button."""
import sys

import app

said = "Good morning. Three tasks are waiting for you today."
wav = app.speak(said)
heard = app.transcribe(wav, "en")["text"].lower()
print("voices:", app.voices())
print("said:  ", said)
print("heard: ", heard)
hits = sum(w in heard for w in ("morning", "three", "tasks", "waiting", "today"))
if len(wav) < 20000 or hits < 4:
    sys.exit("voice self-test failed: %d bytes of audio, %d of 5 words heard" % (len(wav), hits))
print("voice self-test passed")
