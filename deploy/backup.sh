#!/usr/bin/env bash
# Atomic online SQLite backup using Python sqlite3.Connection.backup inside the backend container
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$APP_DIR"

LABEL="${1:-manual}"
BACKUP_DIR="${APP_DIR}/backups"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/kronos-${LABEL}-${STAMP}.db"

mkdir -p "$BACKUP_DIR"

if ! docker ps -q --filter "name=^kronos-backend$" | grep -q .; then
  echo "ERROR: kronos-backend container is not running; start it or copy directly from kronos_data volume." >&2
  exit 1
fi

docker exec kronos-backend python -c "
import sqlite3, os
src_path = os.environ.get('KRONOS_DB_PATH', '/app/backend/data/kronos.db')
dst_path = '/tmp/kronos_backup_tmp.db'
src = sqlite3.connect(src_path)
dst = sqlite3.connect(dst_path)
with dst:
    src.backup(dst)
dst.close()
src.close()
"
docker cp kronos-backend:/tmp/kronos_backup_tmp.db "$OUT_FILE"
docker exec kronos-backend rm -f /tmp/kronos_backup_tmp.db

chmod 600 "$OUT_FILE"
sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"

# Retain only the 7 most recent backup snapshots
ls -1t "${BACKUP_DIR}"/kronos-*.db 2>/dev/null | tail -n +8 | while read -r old; do
  rm -f "$old" "${old}.sha256"
done

echo "Database backup saved cleanly: ${OUT_FILE}"
