#!/usr/bin/env bash
# KRONOS Ubuntu 24.04 LTS EC2 Server Initialization Script
# Target: AWS EC2 t3.large (2 vCPUs, 8 GB RAM, 30 GB gp3 SSD)
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run with sudo: sudo ./deploy/ec2-init.sh [deploy-user]" >&2
  exit 1
fi

DEPLOY_USER="${1:-${SUDO_USER:-ubuntu}}"
APP_ROOT="/opt/kronos/app"

echo "[1/6] Updating APT packages and installing base utilities..."
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  ca-certificates \
  curl \
  gnupg \
  git \
  ufw \
  fail2ban \
  gettext-base \
  unattended-upgrades

echo "[2/6] Configuring 2 GB swap safeguard (recommended for single-node ML inference)..."
if ! swapon --show | grep -q '/swapfile'; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -w vm.swappiness=10 >/dev/null
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-kronos-swap.conf
fi

echo "[3/6] Installing Docker Engine & Docker Compose v2..."
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    docker-ce \
    docker-ce-cli \
    containerd.io \
    docker-buildx-plugin \
    docker-compose-plugin
fi

systemctl enable --now docker
if id "$DEPLOY_USER" >/dev/null 2>&1; then
  usermod -aG docker "$DEPLOY_USER"
fi

echo "[4/6] Configuring Docker log rotation to protect 30 GB gp3 disk..."
mkdir -p /etc/docker
cat >/etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "15m",
    "max-file": "3"
  }
}
JSON
systemctl restart docker

echo "[5/6] Configuring host UFW firewall (SSH 22, HTTP 80, HTTPS 443 only)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
systemctl enable --now fail2ban

echo "[6/6] Preparing application directory tree at ${APP_ROOT}..."
mkdir -p \
  "${APP_ROOT}" \
  "${APP_ROOT}/models" \
  "${APP_ROOT}/backups" \
  "${APP_ROOT}/nginx/certbot/www" \
  "${APP_ROOT}/nginx/certbot/conf"

if id "$DEPLOY_USER" >/dev/null 2>&1; then
  chown -R "${DEPLOY_USER}:${DEPLOY_USER}" /opt/kronos
fi

echo "EC2 initialization complete. Re-login cleanly so '${DEPLOY_USER}' receives docker group membership."
