#!/usr/bin/env python3
"""Safely create or promote a verified KRONOS administrator account via CLI."""

from __future__ import annotations

import argparse
import getpass
import os
import sys

from app.models.user import SessionLocal, User, init_db
from app.services.auth_service import get_password_hash, record_audit_event


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create or promote a verified KRONOS admin account.")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument("--full-name", default="KRONOS Administrator", help="Display name")
    parser.add_argument(
        "--password-env",
        default="KRONOS_BOOTSTRAP_ADMIN_PASSWORD",
        help="Environment variable holding the admin password (prompts interactively if unset)",
    )
    args = parser.parse_args(argv)

    email = args.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        print(f"ERROR: Invalid email address '{args.email}'.", file=sys.stderr)
        return 2

    password = os.getenv(args.password_env, "").strip()
    if not password:
        password = getpass.getpass(f"Enter password for admin account '{email}' (min 8 chars): ")
    if len(password) < 8:
        print("ERROR: Password must be at least 8 characters.", file=sys.stderr)
        return 2

    init_db()
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        hashed = get_password_hash(password)
        if user:
            user.role = "admin"
            user.hashed_password = hashed
            user.is_verified = True
            user.otp_code = None
            user.otp_expires_at = None
            user.otp_attempts = 0
            user.failed_login_attempts = 0
            user.locked_until = None
            if args.full_name.strip():
                user.full_name = args.full_name.strip()
            action = "admin_promoted_cli"
        else:
            user = User(
                email=email,
                role="admin",
                hashed_password=hashed,
                is_verified=True,
                full_name=args.full_name.strip() or "KRONOS Administrator",
            )
            db.add(user)
            action = "admin_bootstrapped_cli"

        record_audit_event(
            db,
            action=action,
            category="auth",
            actor_email="cli-bootstrap",
            actor_role="system",
            target_type="user",
            target_id=email,
            details={"verified": True, "role": "admin"},
        )
        db.commit()
        print(f"Verified KRONOS admin account ready: {email}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
