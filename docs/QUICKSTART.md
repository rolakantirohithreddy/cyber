# Connected development

Start with the [preview](../README.md#try-the-preview) if you only need the interface. For local inference use Python 3.14 as in CI, Node.js 22.12+, Git and npm. Linux containers need OpenMP and libpcap. Restricted environments may block Scapy interface enumeration even during imports. Use an isolated development machine. Do not grant a cloud container extra network privileges just to run a demo.

## 1. Prepare the model and API

From a fresh checkout in PowerShell, run these commands from the repository root. Keep deployment configuration separate from this checkout.

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python scripts/model.py
python scripts/model.py --check
$env:KRONOS_CLOUD_MODE="true"
$env:KRONOS_ALLOW_PUBLIC_ADMIN_REGISTER="false"
$env:KRONOS_JWT_SECRET_KEY=(python -c "import secrets; print(secrets.token_urlsafe(48))")
cd backend
python -m app.bootstrap --email analyst@example.org
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Use the example address only in a fresh disposable database. Bootstrap creates a verified administrator or resets and promotes an existing account. Choose a unique password when prompted. This session uses a temporary JWT signing secret. Restarting with a different value invalidates sessions.

On Linux or macOS, replace the first two commands with `python3.14 -m venv .venv` and `source .venv/bin/activate`. Replace the three PowerShell environment assignments with the following.

```sh
export KRONOS_CLOUD_MODE=true KRONOS_ALLOW_PUBLIC_ADMIN_REGISTER=false
export KRONOS_JWT_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
```

Open [health](http://127.0.0.1:8000/health) for liveness and [readiness](http://127.0.0.1:8000/health/ready) for model and database status. Wait for `ready`. Local [API docs](http://127.0.0.1:8000/docs) describe authenticated operations. SMTP is needed for real registration and recovery email. The bootstrap path skips email.

## 2. Start the UI in another terminal

From the repository root in PowerShell run

```powershell
cd frontend
npm ci
$env:VITE_API_BASE_URL="/api"
$env:VITE_WORKSPACE_MODE="connected"
npm run dev
```

For a POSIX shell, use `VITE_API_BASE_URL=/api VITE_WORKSPACE_MODE=connected npm run dev` after installation. Open [KRONOS](http://127.0.0.1:5173/login) and sign in. Vite forwards /api to port 8000. Stop both processes with Ctrl+C.

## Troubleshooting

- **Release download blocked** — Download the JSON from [v3.0.0](https://github.com/rolakantirohithreddy/cyber/releases/tag/v3.0.0). From the root use `python scripts/model.py --source path/to/file.json`. The expected SHA-256 is `ecacc23e761614c862c53a9b642539f40ac06820dbeec03ed92990a81b52c643`.
- **Checksum mismatch** — Move the suspect file aside and obtain a fresh trusted copy. The installer refuses to overwrite mismatched files. Never load untrusted joblib files.
- **Container cannot find the model** — Use `python scripts/model.py --directory models` on the Docker host. Compose mounts that folder read-only. See [deployment](../DEPLOYMENT.md).
- **Preview appears instead of sign-in** — Stop the preview server, clear any preview environment override and restart in connected mode.
