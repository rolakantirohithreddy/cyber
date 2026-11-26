#!/usr/bin/env bash
# Authenticate Docker on EC2 with GitHub Container Registry (ghcr.io)
set -euo pipefail

GHCR_USER="${1:-${GHCR_USER:-rolakantirohithreddy}}"
TOKEN="${GHCR_READ_TOKEN:-}"

if [ -z "$TOKEN" ]; then
  read -rsp "Enter GitHub PAT (read:packages) for ${GHCR_USER}: " TOKEN
  echo
fi

if [ -z "$TOKEN" ]; then
  echo "ERROR: Empty token." >&2
  exit 2
fi

printf '%s\n' "$TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
echo "Successfully authenticated ghcr.io as ${GHCR_USER}."
