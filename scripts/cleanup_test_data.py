#!/usr/bin/env python3
"""
scripts/cleanup_test_data.py

Database Hygiene & Maintenance Utility for KRONOS.
Safely scans for test accounts (e.g. '@kronos.test') and automated test incidents
left behind by test suites in the application database (backend/data/kronos.db).

Usage:
    # Preview records to be purged (Dry Run - no modifications):
    python scripts/cleanup_test_data.py

    # Execute safe cleanup:
    python scripts/cleanup_test_data.py --confirm
"""

import argparse
import os
import sys

# Ensure backend directory is in sys.path
root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
backend_dir = os.path.join(root_dir, "backend")
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.models.user import (
    AgentExecutionTrace,
    IncidentRecord,
    SessionLocal,
    TrafficSample,
    User,
)


def preview_and_cleanup(confirm: bool = False) -> None:
    db = SessionLocal()
    try:
        # 1. Identify test users
        test_users = (
            db.query(User)
            .filter(
                (User.email.like("%@kronos.test"))
                | (User.email.like("test_%@%"))
                | (User.email.like("%_test@%"))
            )
            .filter(User.email != "admin@kronos.security")
            .all()
        )

        # 2. Identify test incidents
        test_incidents = (
            db.query(IncidentRecord)
            .filter(IncidentRecord.source == "test")
            .all()
        )

        print("\n" + "=" * 65)
        print(" KRONOS DATABASE HYGIENE AUDIT")
        print("=" * 65)
        print(f" Identified Test User Accounts : {len(test_users)}")
        print(f" Identified Test Incidents     : {len(test_incidents)}")
        print("-" * 65)

        if test_users:
            print("\nTest User Accounts Preview:")
            for u in test_users[:10]:
                print(f"  - [ID: {u.id}] {u.email} (Role: {u.role}, Verified: {u.is_verified})")
            if len(test_users) > 10:
                print(f"    ... and {len(test_users) - 10} more.")

        if test_incidents:
            print("\nTest Incidents Preview:")
            for inc in test_incidents[:10]:
                print(f"  - [ID: {inc.id}] {inc.attack_type} from {inc.source_ip} (Source: {inc.source})")
            if len(test_incidents) > 10:
                print(f"    ... and {len(test_incidents) - 10} more.")

        if not test_users and not test_incidents:
            print("\n[+] Database is clean! Zero test pollution found.")
            return

        if not confirm:
            print("\n[!] DRY RUN MODE ACTIVE: No records were modified or deleted.")
            print("    To purge these test records, re-run with: python scripts/cleanup_test_data.py --confirm\n")
            return

        # Execute safe deletion
        print("\n[*] Purging test records from database...")
        deleted_users_count = len(test_users)
        for u in test_users:
            db.delete(u)

        deleted_incidents_count = len(test_incidents)
        for inc in test_incidents:
            # Also clean associated traces if any
            db.query(AgentExecutionTrace).filter(AgentExecutionTrace.incident_id == inc.id).delete()
            db.delete(inc)

        db.commit()
        print(f"[+] Successfully purged {deleted_users_count} test users and {deleted_incidents_count} test incidents.")
        print("[+] Production accounts and real-world incidents preserved intact.\n")

    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="KRONOS Database Test Data Cleanup Utility")
    parser.add_argument(
        "--confirm",
        action="store_true",
        help="Execute deletion of test records (default is dry-run preview)",
    )
    args = parser.parse_args()
    preview_and_cleanup(confirm=args.confirm)


if __name__ == "__main__":
    main()
