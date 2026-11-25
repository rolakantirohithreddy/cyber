# KRONOS — Gmail SMTP & Registration OTP Troubleshooting Guide

## 1. Architecture Summary

KRONOS delivers registration OTP codes, password reset OTP codes, and critical-incident alert notifications via **Gmail SMTP** (`smtp.gmail.com:587` with `STARTTLS`) implemented in `backend/app/services/email_service.py`.

Important distinction enforced across KRONOS APIs and UI:
- **`smtp_accepted`**: Gmail's SMTP submission server (`smtp.gmail.com:587`) accepted the `EmailMessage` from KRONOS cleanly (without refusing recipients).
- **Inbox Delivery**: Receipt inside the recipient's inbox depends on recipient spam filtering, Gmail Promotions/Updates tabs, or delayed bounce handling after SMTP handoff.

KRONOS **never** writes raw OTP codes, SMTP passwords, or unmasked email addresses to stdout, file logs, or HTTP responses.

---

## 2. Diagnostic Findings & Fixes Applied

During live investigation of registration failures (`POST /auth/register`), KRONOS identified two causes behind missing real-user registration OTPs even when standalone `scripts/verify_smtp_delivery.py` worked:

1. **Email Deliverability & Envelope Headers (`email_service.py`)**:
   - Added standard RFC 5322 headers (`Date` via `email.utils.formatdate(localtime=True)`, `Message-ID` via `make_msgid()`, `Reply-To`, and `Auto-Submitted: auto-generated`), removed non-standard `X-Mailer`, passed explicit `from_addr` and `to_addrs` to `smtp.send_message()`, and checked the returned refused-recipients dictionary (`isinstance(refused, dict) and len(refused) > 0`) to raise `EmailDeliveryError` instead of silently succeeding.
   - Replaced dark-mode CSS/warning-banner OTP email styling (which frequently gets flagged or hidden when sending from Gmail to external consumer addresses while self-to-self test mail lands in Sent/Primary) with a clean white card HTML layout paired with a plain-text alternative.

2. **Existing Unverified Account Recovery (`auth.py` & `RegisterPage.tsx`)**:
   - Re-registering an existing unverified address previously overwrote the pending password/role silently without cooldown enforcement or clear recovery UX.
   - `/auth/register` now enforces password confirmation matching for existing unverified accounts (`409` on mismatch while surfacing a safe **`Continue Email Verification`** button on `/register` leading directly to `/verify-otp`), enforces the 60-second resend cooldown on matching password recovery (`recovery_mode: True`), and returns structured `delivery_status`, `message_id`, and `delivery_note` fields.
   - Signing in against an unverified account (`403`) on `/login` also routes directly to `/verify-otp`.

3. **Structured Privacy-Preserving Diagnostic Logging (`logger_service.py`, `logging_middleware.py`, `email_service.py`)**:
   - HTTP requests bind `request_id` via `ContextVar` (`set_request_context`) so email logs in `backend/logs/app.log` correlate directly with the originating API call (`/auth/register`, `/auth/resend-otp`, `/auth/forgot-password`).
   - Recipient addresses are masked via `mask_email()` (e.g. `al****@gmail.com`) alongside `operation`, `provider="gmail_smtp"`, `delivery_status`, `message_id`, and sanitized `failure_reason`.

---

## 3. Required `backend/.env` Configuration

```env
KRONOS_SMTP_USERNAME=your_gmail_address@gmail.com
KRONOS_SMTP_PASSWORD=your16charapppassword
# Optional display sender override (defaults to KRONOS_SMTP_USERNAME):
# KRONOS_SMTP_FROM_EMAIL=your_gmail_address@gmail.com
```

Setup requirements on the sender Google account:
1. Enable **2-Step Verification** (`https://myaccount.google.com/security`).
2. Create a 16-character **App Password** under **Mail** (`https://myaccount.google.com/apppasswords`).
3. Ensure no stale background `uvicorn` process is running with older `.env` settings; restart KRONOS (`.\start_kronos.ps1`) after changing `backend/.env`.

---

## 4. Inspecting Logs After a Registration Attempt

Check structured JSON lines in `backend/logs/app.log`:

```powershell
Get-Content .\backend\logs\app.log -Tail 30 | Select-String "email_dispatch|auth/register|resend-otp"
```

What to look for:
- **`delivery_status: "smtp_accepted"`**: Gmail accepted the message (`message_id` present). If it did not appear in Primary Inbox:
  - Ask the recipient to check **Spam**, **Promotions**, and **All Mail** (search by `KRONOS Verification Code` or `message_id`).
  - Check the sender Gmail **Sent** folder and **Mail Delivery Subsystem** (`mailer-daemon@googlemail.com`) bounce notices in the sender mailbox.
- **`delivery_status: "failed"` + HTTP `503`**: Check `failure_reason`:
  - `SMTP authentication failed`: verify 2-Step Verification and regenerate the 16-character App Password.
  - `Recipient refused`: verify recipient email address syntax and domain MX existence.
  - `Timed out`: check outbound firewall / proxy access to `smtp.gmail.com` TCP port `587`.
- **`HTTP 429` cooldown**: Wait 60 seconds before clicking **Resend Code** (`5/hour` cap applies per account).

---

## 5. Verification Tools (Mocked vs. Real Email)

1. **Automated Unit & API Tests (Mocked SMTP)**:
   ```powershell
   .\.venv\Scripts\python.exe -m pytest backend/tests/test_email_service.py backend/tests/test_auth.py -v
   ```
   Verifies RFC headers, refused-recipient handling, unverified recovery, and masked logging without touching live Gmail.

2. **Interactive Website Registration Verification (Real Recipient Inbox Confirmation)**:
   Start the KRONOS backend & frontend (`.\start_kronos.ps1`), then run with an explicitly chosen real deliverable email address:
   ```powershell
   .\.venv\Scripts\python.exe scripts/verify_registration_e2e.py --email your_real_address@gmail.com
   ```
   The script exercises `GET /health/ready`, `POST /auth/register` (with unverified `/auth/resend-otp` recovery support), asks you interactively to confirm whether the email arrived in your real inbox, verifies the 6-digit OTP via `POST /auth/verify-otp`, and confirms login + `/auth/me`.

3. **Authorized Local Emergency Fallback (Offline Demo Only)**:
   ```powershell
   .\.venv\Scripts\python.exe scripts/reset_password_local.py --email user@example.com --verify --confirm
   ```
   Records an audited `local_admin_password_recovery` entry in `audit_logs` when internet/SMTP is unavailable.
