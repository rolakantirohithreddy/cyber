# KRONOS AWS EC2 Deployment Guide

Complete operations and deployment guide for **KRONOS v3.0.0** on a single AWS EC2 instance (`t3.large`, Ubuntu 24.04 LTS x86_64, `ap-south-1`).

---

## 1. Final Deployment Architecture

KRONOS runs as a hardened two-container stack on a single EC2 host with no external managed database, load balancer, Kubernetes, or NAT gateway:

```text
Internet (HTTPS :443 / HTTP :80)
  │
  ▼
AWS EC2 Security Group (22 from your IP, 80, 443) + Host UFW
  │
  ▼
[kronos-frontend] (nginx:1.27-alpine, 0.4 vCPU / 512 MB cap)
  ├── Static Vite React SPA (/usr/share/nginx/html, `try_files` routing)
  ├── ACME HTTP-01 challenge (`/.well-known/acme-challenge/`)
  └── Reverse proxy `/api/*` -> http://backend:8000/
        ├── `/api/events/stream`        (SSE, buffering off, 1h timeout)
        ├── `/api/simulation/ws/*`      (WebSocket Upgrade, 1h timeout)
        └── `/api/auth/*` & `/api/*`    (rate-limited REST)
  │
  │  (Docker private bridge network: `kronos_internal` — backend port 8000 NOT public)
  ▼
[kronos-backend] (python:3.14-slim-bookworm, non-root UID 10001, 1.6 vCPU / 4 GB cap)
  ├── FastAPI + Uvicorn (`--workers 1`, preserves SSE/WS/lab/pairing in-memory state)
  ├── Two-stage XGBoost + CalibratedClassifierCV + SHAP TreeExplainer
  ├── Sandboxed Virtual IoT Lab subprocesses (loopback `127.0.0.1` + watchdog TTL caps)
  ├── Persistent SQLite WAL DB  <─ volume `kronos_data` (/app/backend/data/kronos.db)
  ├── Rotating application logs  <─ volume `kronos_logs` (/app/backend/logs/app.log)
  └── Stage 2 ML model (114 MiB) <─ host read-only mount `./models:/opt/kronos/models:ro`

Optional HTTPS sidecar (`--profile https`):
[kronos-certbot] (certbot/certbot:latest) -> renews Let's Encrypt certs every 12h
```

### Why Single Uvicorn Worker (`--workers 1`)?
- KRONOS maintains live in-memory state for SSE subscribers, Virtual IoT Lab WebSocket terminal buffers, dataset replay progress, and remote agent pairing sessions. Multiple OS workers would split those streams across processes.
- Preloading XGBoost + SHAP consumes ~600–900 MB RAM per worker; a single worker keeps memory predictable within the `8 GB` `t3.large` envelope while thread pools and async FastAPI endpoints serve academic-review concurrency smoothly.

### Cloud & Virtual IoT Lab Isolation
When deployed with `KRONOS_CLOUD_MODE=true` and `KRONOS_ENV=production`:
- Link-local & AWS IMDS addresses (`169.254.0.0/16`, `fe80::/10`, `fd00:ec2::/32`) and unspecified/multicast IPs are blocked across monitoring, ARP redirection, fingerprinting, validation agents, firewall rules, and remote device pairing.
- Active `/24` LAN network probing and external ARP spoofing are disabled (`KRONOS_ENABLE_LAN_DISCOVERY=false`, `KRONOS_ENABLE_ARP_REDIRECT=false`).
- Host firewall execution remains in safe simulated mode (`ENABLE_HOST_MITIGATION` unset/`false`), and containers drop all Linux capabilities (`cap_drop: ALL`) without Docker socket mounts.
- Virtual Camera/Device/Attack simulator subprocesses bind only to loopback `127.0.0.1`, pass internal tokens exclusively to `127.0.0.1:8000` (ignoring spoofed `Host` headers), and auto-terminate via watchdog timers (`120s` test / `1800s` device defaults).
- Public `/auth/register` cannot self-assign `admin` (`KRONOS_ALLOW_PUBLIC_ADMIN_REGISTER=false`); Swagger/ReDoc docs are disabled (`KRONOS_ENABLE_API_DOCS=false`).

---

## 2. Exact AWS EC2 Configuration

Provision **one** EC2 instance in **Mumbai (`ap-south-1`)**:

| Parameter | Recommended Setting |
|---|---|
| **Name** | `kronos-prod-ec2` |
| **AMI** | Ubuntu Server 24.04 LTS (HVM), EBS Volume Type (`x86_64`) |
| **Instance Type** | `t3.large` (2 vCPUs, 8 GB RAM) |
| **Root Volume** | `30 GB` `gp3` SSD (3000 IOPS baseline, Delete on Termination enabled) |
| **Public IP** | Auto-assign Public IP enabled (attach free **Elastic IP** only while running; release when terminating, or stop cleanly—note AWS charges small hourly fee for unattached/stopped EIP, so if stopping overnight you can either keep a tiny EIP fee or update DNS/`.env` on restart) |
| **IMDS Option** | **IMDSv2 Required** (`HttpTokens=required`, hop limit `1`) |
| **IAM Role** | None required |

---

## 3. Required Security Group Rules

Configure the EC2 Security Group strictly as follows:

| Direction | Type | Protocol | Port | Source / Destination | Purpose |
|---|---|---|---|---|---|
| **Inbound** | SSH | TCP | `22` | **Your Public IP (`/32`)** | Admin & GitHub Actions SSH access (never `0.0.0.0/0` in steady state; if using GitHub-hosted Actions runners, prefer manual trigger or self-hosted/temporary IP rule, or restrict carefully and rely on key-only auth + `fail2ban`) |
| **Inbound** | HTTP | TCP | `80` | `0.0.0.0/0` | Web dashboard (initial HTTP access & Let's Encrypt ACME HTTP-01 + HTTPS redirect) |
| **Inbound** | HTTPS | TCP | `443` | `0.0.0.0/0` | Encrypted HTTPS dashboard, REST API, SSE, and WebSocket traffic |
| **Outbound** | All traffic | All | All | `0.0.0.0/0` | Package updates, GHCR image pulls, Gmail SMTP (`587`), Gemini API (`443`), Let's Encrypt |

> [!CAUTION]
> **Do NOT open port `8000`** or database ports in the AWS Security Group. All API traffic enters via Nginx on ports `80`/`443` and crosses the private Docker bridge network.

---

## 4. Required GitHub Secrets & Variables

In GitHub (`https://github.com/rolakantirohithreddy/cyber` → **Settings → Secrets and variables → Actions**):

### Repository Secrets (`Actions secrets`)
| Secret Name | Required? | Description |
|---|---|---|
| `EC2_HOST` | Required for auto-deploy | Public IP or DNS hostname of the EC2 instance |
| `EC2_USER` | Required for auto-deploy | SSH Linux username (`ubuntu`) |
| `EC2_SSH_KEY` | Required for auto-deploy | Private SSH key matching EC2 key pair (`-----BEGIN ... PRIVATE KEY-----`) |
| `GHCR_READ_TOKEN` | Required for private GHCR pull | Classic or fine-grained GitHub PAT with `read:packages` scope so EC2 can pull private `ghcr.io` images |
| `KRONOS_STAGE2_MODEL_URL` | Optional alternative | Direct pre-signed HTTPS URL to download `stage2_multiclass_20260927_184325.json` in CI if not attached to a GitHub Release |

### Repository Variables (`Actions variables`)
| Variable Name | Default | Description |
|---|---|---|
| `DEPLOY_ENABLED` | unset (`false`) | Set to `true` **only after** EC2 init, `.env` creation, model upload, and secrets setup are complete |
| `MODEL_RELEASE_TAG` | `v3.0.0` | GitHub Release tag holding the `stage2_multiclass_20260927_184325.json` asset for CI tests |
| `GHCR_READ_USER` | repo owner | GitHub username owning `GHCR_READ_TOKEN` (defaults to `github.repository_owner`) |
| `EC2_DEPLOY_DIR` | `/opt/kronos/app` | Deployment directory on EC2 |

---

## 5. Required Environment Variables (`.env` on EC2)

Reference template: [`.env.example`](file:///C:/Users/HP/Desktop/SDC-II/security/.env.example) (root for Docker Compose) and [`backend/.env.example`](file:///C:/Users/HP/Desktop/SDC-II/security/backend/.env.example) (local backend dev).

| Variable | Example / Production Value | Purpose |
|---|---|---|
| `KRONOS_ENV` | `production` | Enables production security enforcement & hides docs |
| `KRONOS_CLOUD_MODE` | `true` | Disables LAN sweeps & ARP redirect; protects cloud IMDS |
| `KRONOS_TRUST_PROXY_HEADERS` | `true` | Honors `X-Forwarded-For` / `X-Real-IP` from Nginx |
| `KRONOS_ENABLE_API_DOCS` | `false` | Disables `/docs`, `/redoc`, `/openapi.json` |
| `KRONOS_ALLOW_PUBLIC_ADMIN_REGISTER` | `false` | Blocks self-registration with `role="admin"` |
| `KRONOS_FRONTEND_URL` | `http://<EC2_IP>` or `https://<domain>` | Origin used in email alert links & fallback CORS |
| `KRONOS_CORS_ORIGINS` | `http://<EC2_IP>` or `https://<domain>` | Explicit allowed browser origins (no `*` in prod) |
| `KRONOS_JWT_SECRET_KEY` | 48+ random chars (`secrets.token_urlsafe(48)`) | Signs JWT access tokens & hashes OTPs |
| `KRONOS_SMTP_USERNAME` | `your_gmail@gmail.com` | Gmail SMTP login for OTPs & incident alert emails |
| `KRONOS_SMTP_PASSWORD` | 16-char Gmail App Password | Gmail App Password (rotate before demo if shared) |
| `KRONOS_SMTP_FROM_EMAIL` | `your_gmail@gmail.com` | Sender email address |
| `GEMINI_API_KEY` | Google AI Studio key (`AIza...`) | Optional live LLM assistant (offline engine works without it) |
| `KRONOS_MODEL_DIR` | `/opt/kronos/models` | Directory inside backend container for mounted Stage 2 model |
| `KRONOS_MODELS_HOST_PATH` | `./models` | Host path mounted read-only into backend |
| `KRONOS_DB_PATH` | `/app/backend/data/kronos.db` | Persistent SQLite database path inside `kronos_data` volume |
| `KRONOS_LOG_FILE` | `/app/backend/logs/app.log` | Persistent log path inside `kronos_logs` volume |
| `KRONOS_ENABLE_LAN_DISCOVERY` | `false` | Keeps device discovery pinned to DB without `/24` sweeps |
| `KRONOS_ENABLE_ARP_REDIRECT` | `false` | Disables Layer-2 ARP spoofing in AWS VPC |
| `KRONOS_LAB_MAX_TEST_RUNTIME_SECONDS` | `120` | Hard watchdog timeout for security test subprocesses |
| `KRONOS_LAB_MAX_DEVICE_RUNTIME_SECONDS` | `1800` | Hard watchdog timeout for virtual device/camera subprocesses |
| `GHCR_OWNER` | `rolakantirohithreddy` | GitHub Container Registry org/owner (lowercase) |
| `GHCR_REPO` | `cyber` | Repository name |
| `KRONOS_IMAGE_TAG` | `latest` or `sha-<commit>` | Active deployed Docker image tag |

---

## 6. Model Artifact Transfer & CI Release Setup

`backend/app/services/ml_model/stage2_multiclass_20260927_184325.json` is **119,842,280 bytes (~114.29 MiB)** and is gitignored because it exceeds GitHub's 100 MB normal push limit. All other runtime model files (`stage1_binary_20260927_184325.json`, `stage1_calibrated_20260927_184325.joblib`, `scaler.joblib`, `feature_columns.json`, `label_mapping.json`, `stage2_label_mapping.json`, `best_hyperparams.json`) are tracked in Git.

Verified SHA-256 of the local Stage 2 artifact:
```text
ecacc23e761614c862c53a9b642539f40ac06820dbeec03ed92990a81b52c643  stage2_multiclass_20260927_184325.json
```

### A. Transfer to EC2 Host (`scp`)
Run from your Windows PowerShell in `c:\Users\HP\Desktop\SDC-II\security`:
```powershell
scp -i C:\path\to\kronos-key.pem `
  backend\app\services\ml_model\stage2_multiclass_20260927_184325.json `
  ubuntu@<EC2_PUBLIC_IP>:/opt/kronos/app/models/stage2_multiclass_20260927_184325.json
```
Verify integrity on EC2:
```bash
sha256sum /opt/kronos/app/models/stage2_multiclass_20260927_184325.json
# Expected: ecacc23e761614c862c53a9b642539f40ac06820dbeec03ed92990a81b52c643
```

### B. Make Model Available to GitHub Actions CI (`v3.0.0` Private Release Asset)
So `backend-tests` in `.github/workflows/ci-cd.yml` runs real XGBoost inference tests before every build:
1. Open your private repo `https://github.com/rolakantirohithreddy/cyber/releases`.
2. Draft or edit release tag `v3.0.0` (`MODEL_RELEASE_TAG`).
3. Upload `backend/app/services/ml_model/stage2_multiclass_20260927_184325.json` as a release asset.
   *(Alternative: upload to private S3/pre-signed HTTPS and store URL in `KRONOS_STAGE2_MODEL_URL` secret.)*

---

## 7. Exact Server Setup Commands (Run Once on EC2)

1. SSH into your Ubuntu 24.04 EC2 instance:
   ```bash
   ssh -i /path/to/kronos-key.pem ubuntu@<EC2_PUBLIC_IP>
   ```
2. Generate an SSH deploy key on EC2 (read-only access to the private GitHub repo) or prepare a fine-grained PAT for `git clone`:
   ```bash
   ssh-keygen -t ed25519 -C "kronos-ec2-deploy" -f ~/.ssh/github_deploy -N ""
   cat ~/.ssh/github_deploy.pub
   # Add this public key in GitHub -> Repo Settings -> Deploy keys (Allow write access: OFF)
   ```
3. Configure SSH to use the deploy key cleanly:
   ```bash
   cat >> ~/.ssh/config <<'EOF'
   Host github.com
     IdentityFile ~/.ssh/github_deploy
     IdentitiesOnly yes
   EOF
   chmod 600 ~/.ssh/config
   ```
4. Initialize OS packages, 2 GB swap, Docker, Compose v2, UFW firewall, `fail2ban`, and `/opt/kronos/app`:
   ```bash
   sudo mkdir -p /opt/kronos/app
   sudo chown -R ubuntu:ubuntu /opt/kronos
   git clone git@github.com:rolakantirohithreddy/cyber.git /opt/kronos/app
   cd /opt/kronos/app
   chmod +x deploy/*.sh
   sudo ./deploy/ec2-init.sh ubuntu
   ```
5. Log out and SSH back in so `ubuntu` receives the `docker` group cleanly:
   ```bash
   exit
   ```

---

## 8. Initial Deployment Commands

After SSHing back in and transferring `stage2_multiclass_20260927_184325.json` via `scp` (Section 6):

1. Create and configure `.env`:
   ```bash
   cd /opt/kronos/app
   cp .env.example .env
   chmod 600 .env
   python3 -c "import secrets; print('Suggested JWT secret:', secrets.token_urlsafe(48))"
   nano .env
   ```
   Set at minimum:
   - `KRONOS_FRONTEND_URL=http://<EC2_PUBLIC_IP>`
   - `KRONOS_CORS_ORIGINS=http://<EC2_PUBLIC_IP>`
   - `KRONOS_JWT_SECRET_KEY=<generated-48-char-secret>`
   - `KRONOS_SMTP_USERNAME`, `KRONOS_SMTP_PASSWORD`, `KRONOS_SMTP_FROM_EMAIL`
   - `GEMINI_API_KEY` (optional)

2. **First build & startup**:
   - **Option A — Build directly on EC2 (`--local`, simplest for initial boot before first GHCR push)**:
     ```bash
     ./deploy/deploy.sh --local
     ```
   - **Option B — Pull prebuilt GHCR images**:
     ```bash
     ./deploy/ghcr-login.sh rolakantirohithreddy
     ./deploy/deploy.sh --tag latest
     ```

3. Provision the initial verified Administrator / Reviewer account cleanly via CLI:
   ```bash
   docker exec -it kronos-backend python -m app.bootstrap --email reviewer@example.edu --full-name "Academic Reviewer"
   ```
4. Open `http://<EC2_PUBLIC_IP>` in your browser and verify login, OTP/assistant/ML testing, and Virtual Camera Lab.

---

## 9. Domain and HTTPS Configuration (Optional / When Domain Ready)

No domain is required for initial deployment. Once you point a DNS `A` record (e.g., `kronos.yourdomain.com`) to the EC2 Public IP:

```bash
cd /opt/kronos/app
./deploy/enable-https.sh kronos.yourdomain.com your-email@example.com
```
Then update `.env` so CORS & email links match HTTPS:
```bash
sed -i 's|^KRONOS_FRONTEND_URL=.*|KRONOS_FRONTEND_URL=https://kronos.yourdomain.com|' .env
sed -i 's|^KRONOS_CORS_ORIGINS=.*|KRONOS_CORS_ORIGINS=https://kronos.yourdomain.com|' .env
docker compose up -d --no-deps --force-recreate backend
./deploy/healthcheck.sh
```
The `certbot` service (`--profile https`) checks certificate renewal every 12 hours automatically.

---

## 10. CI/CD Activation Instructions

Workflow files: [`.github/workflows/ci-cd.yml`](file:///C:/Users/HP/Desktop/SDC-II/security/.github/workflows/ci-cd.yml) and [`.github/workflows/rollback.yml`](file:///C:/Users/HP/Desktop/SDC-II/security/.github/workflows/rollback.yml).

1. Ensure the Stage 2 model asset is uploaded to GitHub Release `v3.0.0` (Section 6B).
2. Confirm EC2 initial deployment passed `./deploy/healthcheck.sh`.
3. Add GitHub Actions secrets `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, and `GHCR_READ_TOKEN`.
4. Add GitHub Actions variable `DEPLOY_ENABLED=true`.
5. Future pushes to `main` (excluding docs-only changes) automatically:
   - Run all backend `pytest` + frontend `eslint` / `vitest` / `vite build` checks.
   - Build and push `sha-<12chars>` and `latest` images to `ghcr.io`.
   - SSH to EC2, take a pre-deploy SQLite backup, pull & deploy the exact commit SHA image, verify health, and auto-rollback if health verification fails.

---

## 11. Rollback, Backup & Troubleshooting Commands

### Rollback
- **From EC2**:
  ```bash
  cd /opt/kronos/app
  ./deploy/rollback.sh              # Restores .last_working_tag automatically
  # or specify a tag explicitly:
  ./deploy/rollback.sh sha-abc123def456
  ```
- **From GitHub UI**: Run **Actions → KRONOS Manual Rollback → Run workflow**.

### Backup & Restore
```bash
cd /opt/kronos/app
./deploy/backup.sh manual
ls -lh backups/
./deploy/restore.sh backups/kronos-manual-<timestamp>.db
```

### Troubleshooting
```bash
cd /opt/kronos/app
docker compose ps
./deploy/healthcheck.sh
./deploy/logs.sh backend 200
./deploy/logs.sh frontend 200
docker stats --no-stream
df -h /
free -m
docker exec kronos-frontend nginx -t
```

---

## 12. Cost-Saving Recommendations ($120 AWS Credits)

1. **Stay single-instance (`t3.large`)**: Do NOT add RDS (~$15–30/mo), ALB (~$18–22/mo), NAT Gateway (~$32+/mo), or CloudFront/EFS. SQLite WAL + Nginx reverse proxy inside one `t3.large` keeps monthly costs minimal (~$0.09/hr on-demand in `ap-south-1`, plus ~$2.40/mo for 30 GB `gp3`).
2. **Stop EC2 when not actively testing or presenting**: Stopping `t3.large` halts EC2 compute billing (~$65/mo dropped to ~$2.40/mo EBS storage). Start it cleanly before demos; containers with `restart: unless-stopped` boot back up automatically within ~30–45 seconds.
3. **Set an AWS Billing Alarm**: Configure CloudWatch / AWS Budgets alert at **$20** and **$50** so you never exhaust your $120 credit unexpectedly.
4. **Disk hygiene**: `deploy/ec2-init.sh` caps Docker JSON logs (`15 MB x 3`) and `deploy/deploy.sh` prunes stale image layers >72h old so the `30 GB` `gp3` volume never fills up.

---

## 13. Remaining Manual Actions (Strict Order)

1. **Rotate local secrets before cloud go-live**: Generate a new Gmail App Password and new 48+ char `KRONOS_JWT_SECRET_KEY` (and rotate `GEMINI_API_KEY` if used); never reuse local development `.env` secrets in production.
2. **Commit & push your prepared deployment changes** to `main` on GitHub (`git status` review -> `git add` -> `git commit` -> `git push origin main`).
3. **Create GitHub Release `v3.0.0`** on `rolakantirohithreddy/cyber` and attach `backend/app/services/ml_model/stage2_multiclass_20260927_184325.json` so CI backend tests can download it.
4. **Launch EC2 `t3.large`** in `ap-south-1` (Ubuntu 24.04 LTS, 30 GB gp3, IMDSv2 required, Security Group inbound `22` from your IP + `80` + `443` from `0.0.0.0/0`).
5. **Run EC2 initialization & clone repo** (`ec2-init.sh`, GitHub deploy key, clone into `/opt/kronos/app`).
6. **SCP the 114 MiB Stage 2 model** to `/opt/kronos/app/models/stage2_multiclass_20260927_184325.json` and verify SHA-256.
7. **Populate `/opt/kronos/app/.env`** from `.env.example`, start stack (`./deploy/deploy.sh --local` or GHCR), and create the admin account via `python -m app.bootstrap`.
8. *(Optional)* Point a domain `A` record to the EC2 IP and run `./deploy/enable-https.sh <domain> <email>`, then update `KRONOS_FRONTEND_URL` & `KRONOS_CORS_ORIGINS` to `https://<domain>`.
9. **Add GitHub Secrets & set `DEPLOY_ENABLED=true`** (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, `GHCR_READ_TOKEN`) to activate automated CI/CD deployment.
