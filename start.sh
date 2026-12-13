#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ACCESS_KEY:?set ACCESS_KEY}"
: "${DEEPSEEK_API_KEY:?set DEEPSEEK_API_KEY}"
exec node server.mjs
