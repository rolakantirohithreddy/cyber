#!/usr/bin/env bash
# Inspect live production container logs safely
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$APP_DIR"

SERVICE="${1:-}"
TAIL="${2:-200}"

if [ -n "$SERVICE" ]; then
  docker compose logs -f --tail "$TAIL" "$SERVICE"
else
  docker compose logs -f --tail "$TAIL"
fi
