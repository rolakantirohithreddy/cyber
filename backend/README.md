# KRONOS Backend

FastAPI service for network-flow classification. The current detector is a mock that returns the planned model response contract so API consumers can be developed before the XGBoost model is ready.

## Requirements

- Python 3.10 or newer

## Install

From the `backend` directory, create and activate a virtual environment, then install the pinned dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

## Run

Start the development server from the `backend` directory:

```powershell
uvicorn app.main:app --reload
```

The API is available at `http://127.0.0.1:8000`. Interactive OpenAPI documentation is at `/docs`.

`GET /health` returns the service status, UTC timestamp, and version. `POST /predict` accepts a JSON object whose keys are feature names and whose values are finite numbers:

```json
{
  "flow_duration": 123.4,
  "packet_rate": 88.2,
  "byte_count": 640.0
}
```

The prediction response includes `prediction`, `confidence`, `top_features`, and `latency_ms`, plus a `request_id` and UTC `timestamp`. The mock adds a short simulated inference delay and randomly selects a supported attack class.

## OTP email delivery (Gmail SMTP)

KRONOS sends account verification, password recovery, and critical-alert emails using Python's built-in `smtplib` and `email.message.EmailMessage` over Gmail SMTP (`smtp.gmail.com:587`, STARTTLS) with a Gmail App Password.

Raw OTP codes and SMTP credentials are never logged. If SMTP credentials are missing or authentication fails, OTP endpoints return HTTP `503` without creating/mutating verified state.

1. Enable **2-Step Verification** on the sender Google account: `https://myaccount.google.com/security`
2. Create a 16-character **App Password**: `https://myaccount.google.com/apppasswords`
3. Copy `backend/.env.example` to `backend/.env` and set:

```dotenv
KRONOS_SMTP_USERNAME=your_gmail_address@gmail.com
KRONOS_SMTP_PASSWORD=your_16char_app_password
# Optional display sender override (defaults to KRONOS_SMTP_USERNAME):
# KRONOS_SMTP_FROM_EMAIL=your_gmail_address@gmail.com
```

Verify live delivery (optional) before running the server:

```powershell
..\.venv\Scripts\python.exe ..\scripts\verify_smtp_delivery.py --to recipient@example.com
```

## Tests

Run the tests from the `backend` directory:

```powershell
python -m pytest
```

## Configuration and logs

Settings use the `KRONOS_` environment-variable prefix and may also be loaded from a `.env` file in the working directory. The default version is `0.1.0`; the default log file is resolved relative to the backend package at `logs/app.log`. Logs are JSON-formatted and written to both the console and a rotating file.