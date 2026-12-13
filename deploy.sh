#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${VPS_HOST:?set VPS_HOST}"
REMOTE_DIR="${REMOTE_DIR:-/opt/drama-agent}"
SERVICE="${SERVICE:-drama-agent}"
tar -czf /tmp/drama-agent.tar.gz server.mjs agent.html SYSTEM-PROMPT.md
scp /tmp/drama-agent.tar.gz "$VPS_HOST":/tmp/
ssh "$VPS_HOST" "sudo mkdir -p '$REMOTE_DIR' && sudo tar -xzf /tmp/drama-agent.tar.gz -C '$REMOTE_DIR' && sudo chmod -R 755 '$REMOTE_DIR' && sudo systemctl restart '$SERVICE' && sleep 1 && curl -s http://127.0.0.1:8788/health"
