# Renders a web page to MP4, or to still pictures, for the assistant's built-in videos and pictures.
# Each step is separate so that a failed build names the step that failed. The browser is
# Debian's own Chromium package, so everything here comes from pip and apt alone.
FROM python:3.12-slim-bookworm
ENV DEBIAN_FRONTEND=noninteractive PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium ffmpeg fonts-liberation fonts-dejavu-core fonts-noto-color-emoji \
 && rm -rf /var/lib/apt/lists/*
# Inter is the font most pages ask for. It is a separate step and optional: without it pages fall back to Liberation Sans.
RUN (apt-get update && apt-get install -y --no-install-recommends fonts-inter; rm -rf /var/lib/apt/lists/*) || true
# Playwright drives the browser through its own copy of Node, which needs libatomic. The slim
# base image does not have it, and without it every render fails before the browser starts.
RUN apt-get update && apt-get install -y --no-install-recommends libatomic1 && rm -rf /var/lib/apt/lists/*
# More typefaces for pictures and videos, one at a time so a missing package costs only itself.
RUN apt-get update; for p in fonts-roboto fonts-open-sans fonts-lato; do \
      apt-get install -y --no-install-recommends "$p" || true; done; rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt
RUN /usr/sbin/useradd --create-home --uid 10001 render
RUN /usr/bin/chromium --version && ffmpeg -version | head -1 && python -c "import playwright, fastapi, uvicorn, numpy"
ENV CHROME_PATH=/usr/bin/chromium
COPY app.py .
USER render
EXPOSE 8010
CMD ["python", "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8010"]
