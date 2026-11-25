"""Authentication, OTP security, rate-limiting, lockout, and profile tests."""

from datetime import datetime, timedelta, timezone
import logging
import smtplib

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.models.user import SessionLocal, User, init_db
from app.services import email_service
from app.services.email_service import EmailDeliveryError
from app.services.logger_service import LOGGER_NAME


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def db():
    init_db()
    session = SessionLocal()
    session.query(User).delete()
    session.commit()
    try:
        yield session
    finally:
        session.close()


def _register(client, email="test@example.com", password="Password123"):
    return client.post(
        "/auth/register",
        json={
            "email": email,
            "password": password,
            "confirm_password": password,
        },
    )


def _latest_sent_otp(sent_emails: list[dict], email: str = "test@example.com") -> str:
    matches = [item["otp"] for item in sent_emails if item.get("to") == email and item.get("otp")]
    assert matches, f"No OTP email captured for {email}"
    return matches[-1]


def _verify(client, sent_emails, email="test@example.com"):
    otp = _latest_sent_otp(sent_emails, email=email)
    return client.post("/auth/verify-otp", json={"email": email, "otp_code": otp})


def _login(client, email="test@example.com", password="Password123"):
    return client.post("/auth/login", json={"email": email, "password": password})


def test_register_success_and_otp_stored_hashed(client, db, mock_resend_for_pytest):
    records = []
    handler = logging.Handler()
    handler.emit = records.append
    logger = logging.getLogger(LOGGER_NAME)
    logger.addHandler(handler)
    try:
        response = _register(client)
    finally:
        logger.removeHandler(handler)

    assert response.status_code == 200
    assert response.json()["message"] == "Registration successful. Please verify your email."
    otp = _latest_sent_otp(mock_resend_for_pytest)

    # Verify OTP is stored hashed (HMAC-SHA256 hex digest), never plaintext
    user = db.query(User).filter(User.email == "test@example.com").first()
    assert user is not None
    assert user.otp_code != otp
    assert len(user.otp_code or "") == 64

    # Verify raw OTP was never written to application logs
    all_logs = "\n".join(r.getMessage() for r in records)
    assert otp not in all_logs


def test_register_smtp_auth_failure_returns_503_honestly(client, db, monkeypatch):
    """When Gmail SMTP authentication fails, /auth/register must return HTTP 503 and NOT persist the user."""
    class _FailingSMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def ehlo(self):
            pass

        def starttls(self, context=None):
            pass

        def login(self, user, password):
            raise smtplib.SMTPAuthenticationError(535, b"5.7.8 Username and Password not accepted")

    monkeypatch.setattr(smtplib, "SMTP", _FailingSMTP)

    response = _register(client, email="newuser@example.com")
    assert response.status_code == 503
    assert "authentication failed" in response.json()["detail"].lower()
    user = db.query(User).filter(User.email == "newuser@example.com").first()
    assert user is None


def test_register_unverified_email_can_retry(client, db):
    r1 = _register(client)
    assert r1.status_code == 200
    assert r1.json()["delivery_status"] == "smtp_accepted"

    # Unverified re-registration with a different password must NOT overwrite password -> 409
    bad_pw = client.post(
        "/auth/register",
        json={
            "email": "test@example.com",
            "password": "OtherPassword999",
            "confirm_password": "OtherPassword999",
        },
    )
    assert bad_pw.status_code == 409

    # Immediate re-registration with same password respects 60s OTP resend cooldown -> 429
    too_soon = _register(client)
    assert too_soon.status_code == 429

    # After cooldown passes, same-password recovery succeeds without duplicating accounts
    user = db.query(User).filter(User.email == "test@example.com").first()
    user.otp_last_sent_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=65)
    db.commit()

    r2 = _register(client)
    assert r2.status_code == 200
    assert r2.json()["recovery_mode"] is True
    assert r2.json()["delivery_status"] == "smtp_accepted"
    assert db.query(User).filter(User.email == "test@example.com").count() == 1


def test_register_password_mismatch(client, db):
    response = client.post(
        "/auth/register",
        json={
            "email": "test@example.com",
            "password": "Password123",
            "confirm_password": "DifferentPassword",
        },
    )
    assert response.status_code == 400
    assert "do not match" in response.json()["detail"].lower()


def test_verify_otp_success_and_fifth_valid_attempt_succeeds(client, db, mock_resend_for_pytest):
    _register(client)
    # Fail 4 times first; the 5th attempt with the VALID code must still succeed
    for expected_remaining in (4, 3, 2, 1):
        bad = client.post("/auth/verify-otp", json={"email": "test@example.com", "otp_code": "000000"})
        assert bad.status_code == 400
        assert f"{expected_remaining} attempt(s) remaining" in bad.json()["detail"]

    ok = _verify(client, mock_resend_for_pytest)
    assert ok.status_code == 200
    assert ok.json()["message"] == "Email verified successfully."


def test_verify_wrong_otp_locks_out_after_5_failures(client, db):
    _register(client)
    for _ in range(4):
        resp = client.post("/auth/verify-otp", json={"email": "test@example.com", "otp_code": "000000"})
        assert resp.status_code == 400
    fifth = client.post("/auth/verify-otp", json={"email": "test@example.com", "otp_code": "000000"})
    assert fifth.status_code == 400
    assert "invalidated" in fifth.json()["detail"].lower()


def test_verify_expired_otp_fails(client, db, mock_resend_for_pytest):
    _register(client)
    user = db.query(User).filter(User.email == "test@example.com").first()
    user.otp_expires_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1)
    db.commit()

    resp = _verify(client, mock_resend_for_pytest)
    assert resp.status_code == 400
    assert "expired" in resp.json()["detail"].lower()


def test_resend_otp_enforces_cooldown_then_succeeds(client, db, mock_resend_for_pytest):
    _register(client)
    early = client.post("/auth/resend-otp", json={"email": "test@example.com"})
    assert early.status_code == 429

    user = db.query(User).filter(User.email == "test@example.com").first()
    user.otp_last_sent_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=65)
    db.commit()

    ok = client.post("/auth/resend-otp", json={"email": "test@example.com"})
    assert ok.status_code == 200
    assert ok.json()["cooldown_seconds"] == 60
    assert len(mock_resend_for_pytest) == 2


def test_login_before_verification(client, db):
    _register(client)
    response = _login(client)
    assert response.status_code == 403
    assert response.json()["detail"] == "Please verify your email."


def test_full_register_verify_login_flow(client, db, mock_resend_for_pytest):
    _register(client)
    _verify(client, mock_resend_for_pytest)
    response = _login(client)
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["email"] == "test@example.com"
    assert data["is_verified"] is True


def test_login_wrong_password(client, db, mock_resend_for_pytest):
    _register(client)
    _verify(client, mock_resend_for_pytest)
    response = _login(client, password="WrongPassword")
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid credentials."


def test_login_nonexistent_email(client, db):
    response = _login(client, email="nobody@example.com")
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid credentials."


def test_forgot_reset_password_flow(client, db, mock_resend_for_pytest):
    _register(client)
    _verify(client, mock_resend_for_pytest)

    response = client.post("/auth/forgot-password", json={"email": "test@example.com"})
    assert response.status_code == 200
    assert "Password Reset Verification" in mock_resend_for_pytest[-1]["subject"]

    otp = _latest_sent_otp(mock_resend_for_pytest)
    # Weak password must be rejected
    weak = client.post(
        "/auth/reset-password",
        json={"email": "test@example.com", "otp_code": otp, "new_password": "short"},
    )
    assert weak.status_code == 400

    response = client.post(
        "/auth/reset-password",
        json={
            "email": "test@example.com",
            "otp_code": otp,
            "new_password": "NewPassword456",
        },
    )
    assert response.status_code == 200
    assert response.json()["message"] == "Password reset successful."

    response = _login(client, password="NewPassword456")
    assert response.status_code == 200
    assert "access_token" in response.json()


def test_me_endpoint_and_profile_update(client, db, mock_resend_for_pytest):
    _register(client)
    _verify(client, mock_resend_for_pytest)
    token = _login(client).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    response = client.get("/auth/me", headers=headers)
    assert response.status_code == 200
    assert response.json()["email"] == "test@example.com"
    assert response.json()["is_verified"] is True

    upd = client.patch("/auth/me", json={"full_name": "SOC Lead Analyst"}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "SOC Lead Analyst"


def test_me_endpoint_without_token(client, db):
    response = client.get("/auth/me")
    assert response.status_code == 401
