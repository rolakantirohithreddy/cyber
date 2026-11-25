#!/usr/bin/env python3
"""
KRONOS — Interactive Website Registration & Gmail OTP Integration Verification.

Exercises the real running KRONOS FastAPI backend (or Vite proxy) using an
explicitly provided real recipient email address.
Does NOT send emails to placeholder domains or unrelated addresses, does NOT
log passwords or OTP codes, and requires interactive confirmation of inbox receipt.

Usage
-----
    .venv\\Scripts\\python.exe scripts/verify_registration_e2e.py --email your_real_address@gmail.com
    .venv\\Scripts\\python.exe scripts/verify_registration_e2e.py --email your_real_address@gmail.com --base-url http://127.0.0.1:8000
"""

import argparse
import getpass
import json
import sys
import urllib.error
import urllib.request

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

_DISALLOWED_DOMAINS = {"example.com", "example.org", "example.net", "test.com", "invalid", "localhost"}


def _http_json(method: str, url: str, payload: dict | None = None, token: str | None = None) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return resp.status, body
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"detail": raw}
        return exc.code, parsed
    except urllib.error.URLError as exc:
        reason = getattr(exc, "reason", str(exc))
        return 0, {
            "error": "connection_refused",
            "detail": f"Connection to {url} failed: {reason}",
        }
    except Exception as exc:
        return 0, {
            "error": "transport_error",
            "detail": f"Unexpected error connecting to {url}: {exc}",
        }


def _discover_routes(raw_base: str) -> tuple[str, str]:
    """
    Probe the server to determine the root and prefix for readiness & auth routes.
    Returns (effective_base, api_prefix).
    E.g. ('http://127.0.0.1:8000', '') for direct FastAPI,
    or ('http://127.0.0.1:5173/api', '') for Vite proxy.
    """
    clean = raw_base.rstrip("/")
    candidates = [clean]
    if clean.endswith("/api"):
        candidates.append(clean[:-4])
    else:
        candidates.append(f"{clean}/api")

    for base in candidates:
        code, body = _http_json("GET", f"{base}/health/ready")
        if code == 200 and isinstance(body, dict) and body.get("status") in ("ready", "healthy", "ok", "degraded"):
            return base, ""
        code_h, body_h = _http_json("GET", f"{base}/health")
        if code_h == 200 and isinstance(body_h, dict) and body_h.get("status") in ("ok", "ready", "healthy"):
            return base, ""

    return clean, ""


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify real website registration & Gmail OTP inbox receipt.")
    parser.add_argument("--email", required=True, help="Explicit real recipient email address.")
    parser.add_argument(
        "--base-url",
        default=None,
        help="Backend base URL (defaults to direct FastAPI http://127.0.0.1:8000).",
    )
    parser.add_argument(
        "--api-base",
        default=None,
        help="Legacy alias for --base-url (defaults to direct FastAPI http://127.0.0.1:8000).",
    )
    parser.add_argument("--role", default="analyst", choices=("viewer", "analyst", "admin"))
    args = parser.parse_args()

    email = args.email.strip().lower()
    if "@" not in email or email.split("@", 1)[-1] in _DISALLOWED_DOMAINS:
        print("[ERROR] Supply a real deliverable recipient email address (placeholder domains like test.com are rejected).")
        sys.exit(1)

    raw_base = args.base_url or args.api_base or "http://127.0.0.1:8000"
    base = raw_base.rstrip("/")

    print(f"\n{'='*70}")
    print(" KRONOS - REAL-WORLD REGISTRATION & GMAIL OTP INBOX VERIFICATION")
    print(f"{'='*70}")
    print(f"Target Base URL : {base}")
    print(f"Recipient Email : {email}")
    print(f"Role Requested  : {args.role}")

    print(f"\n[1/5] Checking running KRONOS API readiness at {base} ...")
    effective_base, _ = _discover_routes(base)
    ready_url = f"{effective_base}/health/ready"
    status, ready_body = _http_json("GET", ready_url)

    if status == 0:
        print(f"\n[CONNECTION ERROR] {ready_body.get('detail')}")
        print("\nThe KRONOS backend server does not appear to be running or is unreachable.")
        print("To start the backend, run in a separate terminal:")
        print("    cd security/backend")
        print("    ..\\.venv\\Scripts\\uvicorn.exe app.main:app --port 8000 --reload")
        sys.exit(1)

    if status != 200:
        # Fallback probe to /health
        status, ready_body = _http_json("GET", f"{effective_base}/health")
        if status != 200:
            print(f"[ERROR] Backend health check failed with HTTP {status}: {ready_body}")
            sys.exit(1)

    print(f"  [OK] Backend is live at {effective_base} (status: {ready_body.get('status', 'ok')})")

    password = getpass.getpass("\nEnter password for registration test (min 8 chars, input hidden): ")
    if len(password) < 8:
        print("[ERROR] Password must be at least 8 characters.")
        sys.exit(1)

    reg_url = f"{effective_base}/auth/register"
    print(f"\n[2/5] Submitting real registration request via POST {reg_url} ...")
    status, reg_body = _http_json(
        "POST",
        reg_url,
        {
            "email": email,
            "password": password,
            "confirm_password": password,
            "role": args.role,
        },
    )

    if status == 0:
        print(f"\n[CONNECTION ERROR] Connection dropped during registration: {reg_body.get('detail')}")
        sys.exit(1)

    if status in (409, 429):
        print(f"  [NOTICE] Account status ({status}): {reg_body.get('detail')}")
        choice = input("  Would you like to send a fresh OTP via POST /auth/resend-otp? [y/N]: ").strip().lower()
        if choice == "y":
            resend_url = f"{effective_base}/auth/resend-otp"
            rs, rbody = _http_json("POST", resend_url, {"email": email})
            print(f"  Resend response (HTTP {rs}): {rbody}")
            if rs == 0:
                print(f"  [CONNECTION ERROR] {rbody.get('detail')}")
                sys.exit(1)
            if rs not in (200, 429):
                print(f"  [EMAIL DELIVERY ERROR] Resend failed: {rbody.get('detail')}")
                sys.exit(1)
    elif status == 503:
        print(f"\n[EMAIL DELIVERY FAILURE] HTTP 503 from backend: {reg_body.get('detail')}")
        print("The backend accepted the registration data, but Gmail SMTP dispatch failed.")
        print("Please verify KRONOS_SMTP_USERNAME and KRONOS_SMTP_PASSWORD in backend/.env.")
        print("Refer to docs/SMTP_TROUBLESHOOTING.md for details.")
        sys.exit(1)
    elif status != 200:
        print(f"\n[REGISTRATION REJECTED] HTTP {status}: {reg_body.get('detail')}")
        sys.exit(1)
    else:
        print(f"  [OK] SMTP submission accepted by Gmail.")
        print(f"  Delivery Status : {reg_body.get('delivery_status')}")
        print(f"  Message ID      : {reg_body.get('message_id')}")
        print(f"  Notice          : {reg_body.get('delivery_note', 'OTP dispatched.')}")

    print(f"\n[3/5] Please check your real email inbox at '{email}' (including Spam/Junk folder).")
    received = input("Did the KRONOS OTP email arrive in your inbox? [yes/no]: ").strip().lower()
    if received not in ("y", "yes"):
        print("\n[RESULT: UNCONFIRMED] Inbox receipt was NOT confirmed by user.")
        print("Inspect backend/logs/app.log and docs/SMTP_TROUBLESHOOTING.md for SMTP diagnostics.")
        sys.exit(1)

    otp = input("Enter the 6-digit OTP from the email: ").strip()
    verify_url = f"{effective_base}/auth/verify-otp"
    print(f"\n[4/5] Verifying OTP via POST {verify_url} ...")
    vstatus, vbody = _http_json("POST", verify_url, {"email": email, "otp_code": otp})
    if vstatus == 0:
        print(f"\n[CONNECTION ERROR] {vbody.get('detail')}")
        sys.exit(1)
    if vstatus != 200:
        print(f"\n[ERROR] OTP verification failed (HTTP {vstatus}): {vbody.get('detail', vbody)}")
        sys.exit(1)
    print(f"  [OK] OTP verified successfully: {vbody.get('message')}")

    login_url = f"{effective_base}/auth/login"
    print(f"\n[5/5] Testing sign-in and session profile via POST {login_url} & GET {effective_base}/auth/me ...")
    lstatus, lbody = _http_json("POST", login_url, {"email": email, "password": password})
    if lstatus != 200 or not lbody.get("access_token"):
        print(f"\n[ERROR] Login failed (HTTP {lstatus}): {lbody}")
        sys.exit(1)

    token = lbody["access_token"]
    me_url = f"{effective_base}/auth/me"
    mstatus, mbody = _http_json("GET", me_url, token=token)
    if mstatus != 200:
        print(f"\n[ERROR] /auth/me profile fetch failed (HTTP {mstatus}): {mbody}")
        sys.exit(1)

    print(f"\n{'='*70}")
    print(" VERIFICATION COMPLETE: ALL 5 STEPS PASSED")
    print(f"{'='*70}")
    print(f"  User ID      : {mbody.get('id')}")
    print(f"  Email        : {mbody.get('email')}")
    print(f"  Role         : {mbody.get('role')}")
    print(f"  Is Verified  : {mbody.get('is_verified')}")
    print(f"  Auth Token   : Valid JWT received and verified")
    print(f"{'='*70}\n")


if __name__ == "__main__":
    main()
