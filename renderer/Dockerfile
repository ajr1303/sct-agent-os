# Renders an animated web page to MP4 for the assistant's code-built videos.
FROM python:3.12-slim-bookworm
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
 && apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends ffmpeg fonts-inter fonts-liberation fonts-dejavu-core fonts-noto-color-emoji \
 && PLAYWRIGHT_BROWSERS_PATH=/ms-playwright playwright install --with-deps chromium \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -m -u 10001 render && chmod -R a+rX /ms-playwright
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY app.py .
USER render
EXPOSE 8010
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8010"]
