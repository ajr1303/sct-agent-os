FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# ssh client: used only to change an agent's model on its own machine (scripts/agent-ssh.sh).
# age + rclone: encrypt backups and copy them to cloud storage (backup_tool.py), so the
# host needs nothing beyond Docker.
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends openssh-client age rclone ca-certificates && rm -rf /var/lib/apt/lists/*
COPY app.py designs.py business_apps.py mcp_config.py store_agent_models.py backup_tool.py agent_templates.json ./
# Scripts a computer downloads to report its resources and backups to My devices.
COPY reporter ./reporter
# The Chrome extension the owner downloads from the Connections page to link their browser.
COPY browser-extension ./browser-extension
ENV CONNECTORS_DB=/data/connectors.db
EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
