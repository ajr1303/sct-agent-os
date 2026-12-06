# Speech for the dashboard: local transcription (faster-whisper) and a local voice (Piper).
# One step at a time, so a failed build names the step. The models are downloaded here, at
# build time, because the running container has no internet access.
FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 HF_HUB_DISABLE_TELEMETRY=1
ARG WHISPER_MODEL=base
ARG PIPER_VOICES="en_US-lessac-medium en_US-ryan-medium"
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt
RUN python -c "from faster_whisper import download_model; download_model('${WHISPER_MODEL}', output_dir='/models/whisper')"
RUN mkdir -p /models/piper && python -m piper_tts.download_voices --data-dir /models/piper ${PIPER_VOICES}
COPY app.py selftest.py ./
RUN python selftest.py
# Not "voice": Debian already has a group with that name, and useradd refuses to reuse it.
RUN /usr/sbin/useradd --create-home --uid 10002 speech
USER speech
EXPOSE 8011
CMD ["python", "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8011"]
