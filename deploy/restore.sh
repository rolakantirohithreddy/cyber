#!/usr/bin/env bash
# Restore a KRONOS SQLite backup file into the persistent Docker volume
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$APP_DIR"

BACKUP_FILE="${1:-}"
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: $0 <path-to-backup.db>" >&2
  exit 2
fi

if [ -f "${BACKUP_FILE}.sha256" ]; then
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

echo "Stopping kronos-backend cleanly before restoring database..."
docker compose stop backend

COMPOSE_PROJECT="$(docker compose config --format json 2>/dev/null | python3 -c "import sys,json; print(json.load(sys.stdin).get('name','app'))" || echo "app")"
DATA_VOL="${COMPOSE_PROJECT}_kronos_data"
if ! docker volume inspect "$DATA_VOL" >/dev/null 2>&1; then
  DATA_VOL="$(docker volume ls -q --filter name=kronos_data | head -n 1)"
fi

if [ -z "$DATA_VOL" ]; then
  echo "ERROR: Could not locate persistent volume kronos_data." >&2
  exit 1
fi

ABS_BACKUP="$(cd "$(dirname "$BACKUP_FILE")" && pwd)/$(basename "$BACKUP_FILE")"
docker run --rm \
  -v "${DATA_VOL}:/data" \
  -v "${ABS_BACKUP}:/restore/backup.db:ro" \
  alpine:3.20 \
  sh -c "rm -f /data/kronos.db-wal /data/kronos.db-shm && cp /restore/backup.db /data/kronos.db && chown 10001:10001 /data/kronos.db"

echo "Starting kronos-backend and verifying health..."
docker compose up -d backend frontend
./deploy/healthcheck.sh
echo "Database restored cleanly from ${BACKUP_FILE}."
