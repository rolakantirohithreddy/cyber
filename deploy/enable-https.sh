#!/usr/bin/env bash
# Enable Let's Encrypt HTTPS once a domain A-record points to this EC2 public IP
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$APP_DIR"

DOMAIN="${1:-}"
EMAIL="${2:-}"

if [ -z "$DOMAIN" ] || [ -z "$EMAIL" ]; then
  echo "Usage: $0 <domain-name> <letsencrypt-email>" >&2
  exit 2
fi

mkdir -p nginx/certbot/www nginx/certbot/conf

echo "[1/5] Ensuring HTTP Nginx server is serving ACME webroot..."
docker compose up -d frontend

echo "[2/5] Issuing Let's Encrypt TLS certificate for ${DOMAIN}..."
docker compose run --rm --entrypoint certbot certbot \
  certonly --webroot -w /var/www/certbot \
  --email "$EMAIL" --agree-tos --no-eff-email \
  -d "$DOMAIN"

echo "[3/5] Rendering nginx/conf.d/ssl.conf for ${DOMAIN}..."
export KRONOS_DOMAIN="$DOMAIN"
envsubst '${KRONOS_DOMAIN}' < nginx/conf.d/ssl.conf.template > nginx/conf.d/ssl.conf
if [ -f nginx/conf.d/default.conf ]; then
  mv nginx/conf.d/default.conf nginx/conf.d/default.conf.http-only
fi

echo "[4/5] Validating Nginx configuration and reloading proxy..."
docker exec kronos-frontend nginx -t
docker exec kronos-frontend nginx -s reload

echo "[5/5] Starting automated certbot renewal sidecar..."
docker compose --profile https up -d certbot

echo
echo "HTTPS enabled for https://${DOMAIN}."
echo "IMPORTANT NEXT STEP: Update .env so KRONOS_FRONTEND_URL=https://${DOMAIN} and KRONOS_CORS_ORIGINS=https://${DOMAIN},"
echo "then recreate backend: docker compose up -d --no-deps --force-recreate backend"
