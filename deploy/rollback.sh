#!/usr/bin/env bash
# Roll back KRONOS containers to the specified GHCR tag or .last_working_tag
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$APP_DIR"

TARGET_TAG="${1:-}"
if [ -z "$TARGET_TAG" ] && [ -f ".last_working_tag" ]; then
  TARGET_TAG="$(cat .last_working_tag)"
fi

if [ -z "$TARGET_TAG" ]; then
  echo "ERROR: No rollback tag provided and .last_working_tag is missing." >&2
  echo "Usage: $0 <previous-sha-tag>" >&2
  exit 2
fi

set -a
# shellcheck disable=SC1091
source ".env"
set +a

export KRONOS_IMAGE_TAG="$TARGET_TAG"
echo "Rolling back KRONOS containers to GHCR tag '${TARGET_TAG}'..."

docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --remove-orphans

if ! ./deploy/healthcheck.sh; then
  echo "ERROR: Rollback target '${TARGET_TAG}' also failed health check!" >&2
  exit 1
fi

printf '%s\n' "$TARGET_TAG" > .current_image_tag
if grep -q '^KRONOS_IMAGE_TAG=' .env; then
  sed -i "s/^KRONOS_IMAGE_TAG=.*/KRONOS_IMAGE_TAG=${TARGET_TAG}/" .env
else
  printf '\nKRONOS_IMAGE_TAG=%s\n' "$TARGET_TAG" >> .env
fi

echo "Rollback completed cleanly (active tag: ${TARGET_TAG})."
