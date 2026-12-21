#!/usr/bin/env bash
# KRONOS Single-EC2 Deployment & Atomic Update Script
# Supports prebuilt GHCR images (`--tag <sha-tag>`) or local Compose build (`--local`).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$APP_DIR"

MODE="prod"
TARGET_TAG=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --local)
      MODE="local"
      shift
      ;;
    --tag)
      TARGET_TAG="${2:-}"
      shift 2
      ;;
    *)
      echo "Usage: $0 [--local | --tag <image-tag>]" >&2
      exit 2
      ;;
  esac
done

if [ ! -f ".env" ]; then
  echo "ERROR: Missing ${APP_DIR}/.env. Run: cp .env.example .env and populate real values." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source ".env"
set +a

MODEL_HOST_DIR="${KRONOS_MODELS_HOST_PATH:-./models}"
STAGE2_MODEL="${MODEL_HOST_DIR}/stage2_multiclass_20260927_184325.json"
if [ ! -s "$STAGE2_MODEL" ]; then
  echo "ERROR: Missing Stage 2 ML model at ${STAGE2_MODEL} (~114 MiB)." >&2
  echo "Transfer it securely with scp before deploying (see DEPLOYMENT.md)." >&2
  exit 1
fi

echo "ecacc23e761614c862c53a9b642539f40ac06820dbeec03ed92990a81b52c643  $STAGE2_MODEL" | sha256sum --check -


if docker ps -q --filter "name=^kronos-backend$" | grep -q .; then
  echo "Creating pre-deploy database snapshot..."
  ./deploy/backup.sh pre-deploy || echo "WARNING: Pre-deploy backup skipped (continuing carefully)."
fi

PREV_TAG=""
if [ -f ".current_image_tag" ]; then
  PREV_TAG="$(cat .current_image_tag)"
fi

if [ "$MODE" = "local" ]; then
  echo "Building and deploying KRONOS locally from source..."
  docker compose up -d --build --remove-orphans
  EFFECTIVE_TAG="local"
else
  EFFECTIVE_TAG="${TARGET_TAG:-${KRONOS_IMAGE_TAG:-latest}}"
  export KRONOS_IMAGE_TAG="$EFFECTIVE_TAG"
  echo "Pulling GHCR images for tag '${EFFECTIVE_TAG}'..."
  docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --remove-orphans
fi

if ! ./deploy/healthcheck.sh; then
  echo "ERROR: Health verification failed for tag '${EFFECTIVE_TAG}'!" >&2
  if [ "$MODE" = "prod" ] && [ -n "$PREV_TAG" ] && [ "$PREV_TAG" != "$EFFECTIVE_TAG" ]; then
    echo "Triggering automatic rollback to previous working tag '${PREV_TAG}'..." >&2
    ./deploy/rollback.sh "$PREV_TAG" || true
  fi
  exit 1
fi

if [ -n "$PREV_TAG" ] && [ "$PREV_TAG" != "$EFFECTIVE_TAG" ] && [ "$PREV_TAG" != "local" ]; then
  printf '%s\n' "$PREV_TAG" > .last_working_tag
fi
printf '%s\n' "$EFFECTIVE_TAG" > .current_image_tag

# Persist active tag cleanly in .env for reboot/compose consistency
if [ "$MODE" = "prod" ]; then
  if grep -q '^KRONOS_IMAGE_TAG=' .env; then
    sed -i "s/^KRONOS_IMAGE_TAG=.*/KRONOS_IMAGE_TAG=${EFFECTIVE_TAG}/" .env
  else
    printf '\nKRONOS_IMAGE_TAG=%s\n' "$EFFECTIVE_TAG" >> .env
  fi
fi

# Reclaim old image layers beyond 72h to preserve 30 GB gp3 disk space
docker image prune -af --filter "until=72h" >/dev/null 2>&1 || true

echo "Deployment succeeded (active tag: ${EFFECTIVE_TAG})."
