"""Authorized local administrator password-recovery utility for KRONOS.

For local host-level account recovery when external OTP email delivery is
unavailable or unconfigured. Operates directly against the local SQLite database,
requires explicit ``--confirm``, writes an audit log entry, and never logs passwords
or OTP secrets.

Usage:
    .venv\\Scripts\\python.exe scripts/reset_password_local.py --email user@example.com --verify --confirm
"""

from __future__ import annotations

import argparse
import getpass
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func  # noqa: E402

from app.models.user import SessionLocal, User, init_db  # noqa: E402
from app.services.auth_service import get_password_hash, record_audit_event  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="KRONOS Authorized Local Password Reset Utility")
    parser.add_argument("--email", required=True, help="Target user email address")
    parser.add_argument("--password", help="New password (min 8 chars). Prompts securely if omitted.")
    parser.add_argument("--verify", action="store_true", help="Also mark the account email as verified")
    parser.add_argument("--unlock", action="store_true", help="Clear any login lockout state (default on reset)")
    parser.add_argument("--confirm", action="store_true", help="Required flag to apply database modification")
    args = parser.parse_args()

    init_db()
    email = args.email.strip().lower()

    db = SessionLocal()
    try:
        user = db.query(User).filter(func.lower(User.email) == email).first()
        if not user:
            print(f"[ERROR] No user account found for '{email}'.")
            return 1

        print(f"Target account : {user.email} (id={user.id}, role={user.role}, verified={user.is_verified})")
        if not args.confirm:
            print("[DRY RUN] Pass --confirm to apply password recovery changes.")
            return 0

        new_password = args.password
        if not new_password:
            p1 = getpass.getpass("Enter new password (min 8 chars): ")
            p2 = getpass.getpass("Confirm new password: ")
            if p1 != p2:
                print("[ERROR] Passwords do not match.")
                return 1
            new_password = p1

        if len(new_password) < 8:
            print("[ERROR] Password must be at least 8 characters.")
            return 1

        user.hashed_password = get_password_hash(new_password)
        user.failed_login_attempts = 0
        user.locked_until = None
        user.otp_code = None
        user.otp_expires_at = None
        user.otp_attempts = 0
        user.otp_last_sent_at = None
        if args.verify:
            user.is_verified = True

        record_audit_event(
            db,
            action="local_admin_password_recovery",
            category="auth",
            actor_email="local_cli_admin",
            actor_role="admin",
            target_type="user",
            target_id=user.email,
            details={"marked_verified": bool(args.verify), "unlocked": True},
        )
        db.commit()
        print(f"[OK] Password updated and account unlocked for {user.email}.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
