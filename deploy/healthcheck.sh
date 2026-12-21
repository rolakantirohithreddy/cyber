#!/usr/bin/env bash
# Wait for KRONOS Nginx proxy and FastAPI ML backend to report healthy and model-ready
set -euo pipefail

MAX_WAIT_SECONDS="${1:-90}"
INTERVAL=3
ELAPSED=0

echo "Verifying KRONOS service health (timeout ${MAX_WAIT_SECONDS}s)..."

while [ "$ELAPSED" -lt "$MAX_WAIT_SECONDS" ]; do
  BACKEND_STATUS="$(docker inspect -f '{{.State.Health.Status}}' kronos-backend 2>/dev/null || echo 'missing')"
  FRONTEND_STATUS="$(docker inspect -f '{{.State.Health.Status}}' kronos-frontend 2>/dev/null || echo 'missing')"

  if [ "$BACKEND_STATUS" = "healthy" ] && [ "$FRONTEND_STATUS" = "healthy" ]; then
    if curl -fsS http://127.0.0.1/healthz >/dev/null 2>&1; then
      API_HEALTH="$(curl -fsS http://127.0.0.1/api/health/ready 2>/dev/null || true)"
      if echo "$API_HEALTH" | python3 -c "
import sys, json
data = json.load(sys.stdin)
sys.exit(0 if data.get('status') == 'ready' and data.get('ml_engine', {}).get('ready') is True
         and data.get('database', {}).get('connected') is True else 1)
" 2>/dev/null; then
        echo "Health check PASSED: frontend=healthy, backend=healthy, ML engine ready."
        exit 0
      fi
    fi
  fi

  sleep "$INTERVAL"
  ELAPSED=$((ELAPSED + INTERVAL))
done

echo "ERROR: Health check timed out after ${MAX_WAIT_SECONDS}s." >&2
docker compose ps || true
docker logs --tail 60 kronos-backend || true
exit 1
