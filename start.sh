#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ACCESS_KEY:?set ACCESS_KEY}"
export API_KEY="${API_KEY:-${DEEPSEEK_API_KEY:-}}"
: "${API_KEY:?set API_KEY}"
exec node server.mjs
