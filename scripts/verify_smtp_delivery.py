#!/usr/bin/env python3
"""
KRONOS Gmail SMTP — Live Delivery Verification Script.

Sends a real test OTP email through Gmail SMTP to verify that your
SMTP configuration is working correctly before going live.

Usage
-----
    # From the project root (security/)
    .venv\\Scripts\\python.exe scripts/verify_smtp_delivery.py --to your@email.com

    # Explicit credentials (override .env values)
    .venv\\Scripts\\python.exe scripts/verify_smtp_delivery.py \\
        --to your@email.com \\
        --username kronos@gmail.com \\
        --password abcdefghijklmnop

Requirements
------------
- 2-Step Verification enabled on the sender Gmail account.
- A 16-character App Password generated at:
  https://myaccount.google.com/apppasswords
- KRONOS_SMTP_USERNAME and KRONOS_SMTP_PASSWORD set in backend/.env
  (or passed explicitly via --username / --password).

What this script does
---------------------
1. Loads SMTP credentials from backend/.env (or CLI flags).
2. Opens a STARTTLS connection to smtp.gmail.com:587.
3. Sends a branded HTML + plain-text test OTP email.
4. Prints a pass/fail summary with diagnostics.

Security notes
--------------
- This script does NOT log or print the App Password.
- It does NOT log the generated OTP to stdout.
- Run from the project root; never commit credentials.
"""

import argparse
import os
import smtplib
import ssl
import sys
from email.message import EmailMessage
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

# ── Locate backend/.env relative to this script ───────────────────────────────

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
BACKEND_ENV = PROJECT_ROOT / "backend" / ".env"

# Try loading .env if python-dotenv is available
try:
    from dotenv import load_dotenv
    if BACKEND_ENV.exists():
        load_dotenv(BACKEND_ENV)
except ImportError:
    pass  # dotenv not installed — rely on environment variables

SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 587
SMTP_TIMEOUT = 15


def _load_credentials(args: argparse.Namespace) -> tuple[str, str, str]:
    """
    Resolve SMTP credentials in priority order:
      1. CLI flags (--username, --password, --from-email)
      2. Environment variables (KRONOS_SMTP_USERNAME, etc.)
    Returns (username, password, from_email).
    """
    username = (
        args.username
        or os.environ.get("KRONOS_SMTP_USERNAME")
        or os.environ.get("SMTP_USERNAME")
        or os.environ.get("KRONOS_GMAIL_USERNAME")
        or os.environ.get("GMAIL_USERNAME")
        or ""
    )
    password = (
        args.password
        or os.environ.get("KRONOS_SMTP_PASSWORD")
        or os.environ.get("SMTP_PASSWORD")
        or os.environ.get("KRONOS_GMAIL_APP_PASSWORD")
        or os.environ.get("GMAIL_APP_PASSWORD")
        or ""
    )
    from_email = (
        args.from_email
        or os.environ.get("KRONOS_SMTP_FROM_EMAIL")
        or os.environ.get("SMTP_FROM_EMAIL")
        or username
    )
    return username, password, from_email


def _build_test_email(to_address: str, from_address: str, otp: str) -> EmailMessage:
    """Build a multipart/alternative test email matching KRONOS branding."""
    msg = EmailMessage()
    msg["Subject"] = "[KRONOS] SMTP Delivery Test — Account Email Verification Code"
    msg["From"] = f"KRONOS Security <{from_address}>"
    msg["To"] = to_address
    msg["X-Mailer"] = "KRONOS/1.0 SMTP Verifier"

    plain = f"""KRONOS Security Platform — SMTP Delivery Test
==============================================

This is a live delivery test from your KRONOS Gmail SMTP configuration.

If you received this email, your SMTP setup is working correctly!

Test Verification Code: {otp}
(This is a test code — not a real OTP for any account.)

— KRONOS Automated Notification
"""

    html = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><title>KRONOS SMTP Test</title></head>
<body style="margin:0;padding:0;background:#0b1120;font-family:Inter,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
         style="background:#0b1120;padding:40px 16px;">
    <tr><td align="center">
      <table role="presentation" width="520" cellspacing="0" cellpadding="0" border="0"
             style="max-width:520px;background:#0f172a;border:1px solid #1e293b;border-radius:12px;overflow:hidden;">
        <tr>
          <td style="background:linear-gradient(135deg,#0f172a 0%,#1e3a5f 100%);
                     padding:28px 32px 20px;border-bottom:1px solid #1e293b;">
            <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;
                       color:#38bdf8;font-weight:600;">KRONOS Security Platform</p>
            <h1 style="margin:0;font-size:22px;font-weight:700;color:#f8fafc;">
              &#10003; SMTP Delivery Test
            </h1>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px;">
            <p style="margin:0 0 16px;font-size:14px;color:#94a3b8;line-height:1.6;">
              If you received this email, your Gmail SMTP configuration is working correctly.
            </p>
            <div style="background:#0a1628;border:1px solid #334155;border-radius:10px;padding:20px 36px;text-align:center;margin-bottom:20px;">
              <span style="font-family:'Courier New',monospace;font-size:36px;font-weight:700;
                           letter-spacing:12px;color:#38bdf8;">{otp}</span>
            </div>
            <p style="margin:0;font-size:12px;color:#64748b;">
              This is a test code only — not associated with any real account.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#070d1a;padding:16px 32px;border-top:1px solid #1e293b;">
            <p style="margin:0;font-size:11px;color:#475569;text-align:center;">
              KRONOS SMTP Verification Script &mdash; Do not reply.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""

    msg.set_content(plain)
    msg.add_alternative(html, subtype="html")
    return msg


def _run_smtp_test(to_address: str, username: str, password: str, from_email: str) -> None:
    """
    Perform the live SMTP connection test.
    Prints detailed diagnostic output.
    Does NOT log or print the password at any step.
    """
    import secrets
    otp = "".join(secrets.choice("0123456789") for _ in range(6))

    print(f"\n  SMTP Host    : {SMTP_HOST}:{SMTP_PORT} (STARTTLS)")
    print(f"  Sender       : {from_email}")
    print(f"  Username     : {username}")
    print(f"  Password     : {'*' * 16}  (hidden)")
    print(f"  Recipient    : {to_address}")
    print()

    print("[1/4] Building STARTTLS context...")
    ctx = ssl.create_default_context()

    print("[2/4] Connecting to smtp.gmail.com:587...")
    try:
        smtp = smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT)
    except (OSError, TimeoutError) as exc:
        print(f"\n  ✗ FAILED — Cannot connect to {SMTP_HOST}:{SMTP_PORT}: {exc}")
        print("    → Check your internet connection and firewall rules.")
        sys.exit(1)

    try:
        smtp.ehlo()
        print("[3/4] Negotiating STARTTLS...")
        smtp.starttls(context=ctx)
        smtp.ehlo()

        print("[4/4] Authenticating with Gmail App Password...")
        try:
            smtp.login(username, password)
        except smtplib.SMTPAuthenticationError:
            print("\n  ✗ FAILED — Authentication error.")
            print("    → Verify KRONOS_SMTP_USERNAME is a valid Gmail address.")
            print("    → Verify KRONOS_SMTP_PASSWORD is a 16-character App Password")
            print("      (not your regular Gmail password).")
            print("    → Ensure 2-Step Verification is enabled:")
            print("      https://myaccount.google.com/security")
            print("    → Generate an App Password at:")
            print("      https://myaccount.google.com/apppasswords")
            sys.exit(1)

        print(f"    Authentication succeeded for {username}.")

        print(f"\n[Sending] Delivering test email to {to_address}...")
        msg = _build_test_email(to_address, from_email, otp)
        try:
            smtp.send_message(msg)
        except smtplib.SMTPRecipientsRefused:
            print(f"\n  ✗ FAILED — Gmail refused the recipient address '{to_address}'.")
            print("    → Verify the recipient email address is valid.")
            sys.exit(1)
        except smtplib.SMTPException as exc:
            print(f"\n  ✗ FAILED — SMTP error during delivery: {exc}")
            sys.exit(1)

        print("\n  ✓ SUCCESS — Test email delivered.")
        print(f"    Check the inbox of '{to_address}' for a message from KRONOS.")
        print("    Subject: [KRONOS] SMTP Delivery Test — Account Email Verification Code")
        # NOTE: OTP is not printed to avoid leaking it into terminal history
        print("\n  KRONOS Gmail SMTP is fully configured and operational.")

    finally:
        try:
            smtp.quit()
        except Exception:
            pass


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Verify KRONOS Gmail SMTP configuration with a live test email.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Use credentials from backend/.env
  .venv\\Scripts\\python.exe scripts/verify_smtp_delivery.py --to you@gmail.com

  # Explicit credentials
  .venv\\Scripts\\python.exe scripts/verify_smtp_delivery.py \\
      --to recipient@example.com \\
      --username sender@gmail.com \\
      --password abcdefghijklmnop
        """,
    )
    parser.add_argument("--to", required=True, metavar="EMAIL",
                        help="Recipient email address for the test delivery.")
    parser.add_argument("--username", default=None,
                        help="Gmail address used as the SMTP sender (overrides .env).")
    parser.add_argument("--password", default=None,
                        help="16-character Gmail App Password (overrides .env). "
                             "Will NOT be echoed or logged.")
    parser.add_argument("--from-email", default=None, dest="from_email",
                        help="Optional display From address (defaults to --username).")

    args = parser.parse_args()
    username, password, from_email = _load_credentials(args)

    print("=" * 55)
    print("  KRONOS Gmail SMTP — Live Delivery Verification")
    print("=" * 55)

    if not username:
        print("\n  ✗ ERROR — SMTP username not found.")
        print("    Set KRONOS_SMTP_USERNAME in backend/.env or pass --username.")
        sys.exit(1)
    if not password:
        print("\n  ✗ ERROR — SMTP password not found.")
        print("    Set KRONOS_SMTP_PASSWORD in backend/.env or pass --password.")
        sys.exit(1)

    _run_smtp_test(args.to, username, password, from_email)


if __name__ == "__main__":
    main()
