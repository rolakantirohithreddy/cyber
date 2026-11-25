# KRONOS — Final Review & Research Demonstration Guide

## 1. Prerequisites & Environment Verification

Before running KRONOS for review, demonstration, or research evaluation:

1. **Python virtual environment**: `.venv\Scripts\python.exe` must exist at `c:\Users\HP\Desktop\SDC-II\security\.venv\Scripts\python.exe`.
2. **Trained ML artifacts**: Ensure `backend/app/services/ml_model/` trained two-stage XGBoost models, scalers, and `feature_columns.json` remain intact.
3. **Database**: Persistent operator data lives in `backend/data/kronos.db`. Automated test harnesses isolate themselves via `KRONOS_DB_PATH` in temporary directories.
4. **Ports**: Ensure TCP ports `8000` (FastAPI) and `5173` (Vite React UI) are free before launch.

### Gmail SMTP Email Configuration & Real Verification

KRONOS uses Gmail SMTP (`smtp.gmail.com:587`, STARTTLS) in `backend/app/services/email_service.py` as its default provider.

1. Enable **2-Step Verification** on the sender Google account (`https://myaccount.google.com/security`).
2. Generate a 16-character **App Password** under Mail (`https://myaccount.google.com/apppasswords`).
3. Configure `backend/.env` (see `backend/.env.example`):
   ```env
   KRONOS_SMTP_USERNAME=your_gmail_address@gmail.com
   KRONOS_SMTP_PASSWORD=your16charapppassword
   # Optional: KRONOS_SMTP_FROM_EMAIL=your_gmail_address@gmail.com
   ```
4. Launch KRONOS (`.\start_kronos.ps1`), then verify **real browser-path OTP delivery** interactively using an explicitly supplied real email address:
   ```powershell
   .\.venv\Scripts\python.exe scripts/verify_registration_e2e.py --email your_real_address@gmail.com
   ```
   See [SMTP_TROUBLESHOOTING.md](SMTP_TROUBLESHOOTING.md) if an SMTP-accepted message lands in Spam/Promotions or if authentication fails.

### Local Authorized Recovery (Offline Demo Fallback)

If offline during a classroom or panel demo, an administrator with host access can verify/unlock/reset an account locally with explicit audit logging:

```powershell
.\.venv\Scripts\python.exe scripts/reset_password_local.py --email user@example.com --verify --confirm
```

### Google Gemini AI Assistant Note

- Expects a Google AI Studio key (`AIza...` prefix) in `GEMINI_API_KEY`.
- If missing or invalid, `/assistant/provider/status` and the UI transparently indicate `Offline Grounded Engine` along with `last_error` while answering deterministically from SQLite incidents/devices and `backend/app/data/knowledge_base.json`.

---

## 2. Launching KRONOS

From `c:\Users\HP\Desktop\SDC-II\security`:

```powershell
.\start_kronos.ps1
```

Optional flags: `-BackendPort <int>` (default `8000`), `-FrontendPort <int>` (default `5173`), `-NoBrowser`.

---

## 3. End-to-End Review Demonstration Flow

1. **Public Website & Theme Switching (`/`)**:
   - Open `http://localhost:5173/` to present the AWS-inspired KRONOS introduction, Light/Dark theme switch, interactive Hero network visualization, 6-stage pipeline explorer, interactive TreeSHAP examples, and 6-agent breakdown.
   - Click **Sign In** or **Create Account** to enter the two-column Auth workspace; verify `Back to public website`, OTP verification/recovery flows, automatic redirect into `/app`, and session retention on refresh.

2. **8-Module Core Operations (`/app/*`)**:
   - **`Overview` (`/app`, `?tab=vitals`, `?tab=notifications`)**: Live health summary, threat timeline, live host CPU/RAM/Npcap readiness, and notification alerts.
   - **`Network` (`/app/network`)**: Discovered LAN devices, live network map, trust pinning, and **Connect Remote IoT** two-machine pairing (`remote_iot_lab/start.ps1`).
   - **`Live Monitoring` (`/app/monitoring`)**: NIC interface picker, `127.0.0.1` loopback target quick-pick, real-time flow feature metrics and live wire log.
   - **`Threats & Incidents` (`/app/incidents`)**: Stage 1/2 scores, diverging TreeSHAP feature explanation chart, MITRE ATT&CK / NIST / CISA guidance, and PDF dossier export.
   - **`Response Center` (`/app/response`)**: Triage transitions (`Investigating`, `Resolved`, `Dismissed`), analyst notes modal, and Quarantine confirmation modal with router/gateway safety guardrails + one-click rollback.
   - **`AI Intelligence` (`/app/ai`)**: 6-step agent architecture & traces, 39 CICIoT2023 feature definitions, and searchable Threat Knowledge library.
   - **`Reports & History` (`/app/reports`)**: Session summary PDF and individual forensic incident PDF downloads, mitigation history, and filterable audit logs.
   - **`Settings` (`/app/settings`)**: Daylight Aurora Light / Atmospheric Charcoal Dark visual theme selector, profile/password management, notification thresholds, and **Administration** controls.

3. **Unlocking Hidden Developer Tools for Live Attack Demo (`Settings -> Administration`)**:
   - By default, **Research Laboratory Availability** is disabled so everyday users see only the 8 core modules.
   - Sign in as an **Admin**, open **Settings -> Administration**, and click **Enable Lab**.
   - Expand **Developer Tools** in the left sidebar (collapsed by default) to access:
     - **Virtual IoT Lab (`/app/lab`)**: Start loopback virtual IoT servers (`127.0.0.1`), select a bounded scenario (`benign_baseline`, `ddos_syn_burst`, `udp_flood_test`, `port_scan_probe`, `mirai_c2_simulation`), and trigger live ML + TreeSHAP detection across WebSocket terminals.
     - **Dataset Replay (`/app/replay`)**: Evaluate model accuracy and binary confusion matrix against benchmark samples.
     - **PCAP Analyzer (`/app/pcap`)**: Upload `.pcap` / `.pcapng` / `.cap` captures for offline 39-feature extraction and agent triage.
     - **Demo Walkthrough (`/app/presentation`)**: Guided research architecture overview for evaluators.
   - Click **Disable Lab** afterward to return the workspace to standard production view.

4. **Optional Two-Laptop Remote IoT Demonstration (`remote_iot_lab/`)**:
   - On the main host inside **Network -> Connect Remote IoT**, generate a pairing code (`KRN-XXXX`).
   - On the secondary laptop in `remote_iot_lab/`, run:
     ```powershell
     .\start.ps1 -PairingCode KRN-XXXX -ServerHost <HOST_LAN_IP>
     ```
