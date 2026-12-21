# KRONOS API

FastAPI serves the two-stage XGBoost classifier, incident pipeline and analyst workspace. Use the [connected setup](../docs/QUICKSTART.md) for installation, the external model, local administrator and run commands.

- GET /health reports liveness. GET /health/ready reports model and database readiness.
- POST /predict requires analyst access and a feature object matching the [39-feature schema](app/services/ml_model/feature_columns.json). See the [sample](tests/benign_sample.json) and [endpoint tests](tests/test_predict.py).
- Open /docs locally for request shapes when API documentation is enabled.
- Use the [test instructions](../CONTRIBUTING.md) from the repository root.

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

From backend, optionally test with your own authorized mailbox. Replace the recipient before running this command.

```powershell
..\.venv\Scripts\python.exe ..\scripts\verify_smtp_delivery.py --to recipient@example.com
```
