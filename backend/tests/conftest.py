"""Pytest session configuration with strict database isolation.

Sets ``KRONOS_DB_PATH`` to an isolated temporary SQLite database before any
application modules are imported so test runs never read from or write to
``backend/data/kronos.db``.
"""

import atexit
import os
import shutil
import sys
import tempfile
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

_TEMP_DB_DIR = Path(tempfile.mkdtemp(prefix="kronos_pytest_"))
_TEST_DB_PATH = _TEMP_DB_DIR / "kronos_test.db"

os.environ["KRONOS_DB_PATH"] = str(_TEST_DB_PATH)
os.environ.setdefault("KRONOS_JWT_SECRET_KEY", "test-only-kronos-jwt-secret-key-at-least-32-chars")


def _cleanup_temp_db() -> None:
    try:
        from app.models.user import engine
        engine.dispose()
    except Exception:
        pass
    shutil.rmtree(_TEMP_DB_DIR, ignore_errors=True)


atexit.register(_cleanup_temp_db)


import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.models.user import SessionLocal, User, db_path, init_db  # noqa: E402
from app.services.auth_service import create_access_token, get_password_hash  # noqa: E402


assert str(db_path.resolve()) == str(_TEST_DB_PATH.resolve()), (
    f"Refusing to run tests against non-isolated DB: {db_path}"
)


@pytest.fixture(scope="session", autouse=True)
def verify_isolated_db():
    init_db()
    yield
    _cleanup_temp_db()


def ensure_test_user(email: str, password: str = "TestPass@123", role: str = "analyst") -> User:
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if not user:
            user = User(
                email=email,
                hashed_password=get_password_hash(password),
                role=role,
                is_verified=True,
                full_name=f"Test {role.title()}",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        return user
    finally:
        db.close()


def make_auth_headers(email: str = "pytest_admin@kronos.test", role: str = "admin") -> dict[str, str]:
    user = ensure_test_user(email=email, role=role)
    token = create_access_token({"sub": user.email, "role": user.role})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def mock_resend_for_pytest(monkeypatch):
    """Prevent pytest runs from making real SMTP connections while recording dispatched OTPs.

    Patches ``smtplib.SMTP`` at the transport layer (rather than bypassing
    ``_send_via_smtp``) so auth integration tests exercise the full SMTP framing
    path while ``test_email_service.py`` can still mock or inspect ``smtplib.SMTP``.
    """
    import re
    import smtplib
    from app.config import get_settings

    sent_emails: list[dict] = []
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_username", "kronos@gmail.com")
    monkeypatch.setattr(settings, "smtp_password", "pytest_app_password_16ch")
    monkeypatch.setattr(settings, "smtp_from_email", "kronos@gmail.com")

    class _MockSMTP:
        def __init__(self, host: str, port: int, timeout: float | None = None):
            self.host = host
            self.port = port
            self.timeout = timeout

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            return (250, b"OK")

        def starttls(self, context=None):
            return (220, b"Ready to start TLS")

        def login(self, user: str, password: str):
            return (235, b"Accepted")

        def send_message(self, msg, from_addr=None, to_addrs=None):
            html_body = ""
            plain_body = ""
            if msg.is_multipart():
                for part in msg.get_payload():
                    ctype = part.get_content_type()
                    content = part.get_payload(decode=True)
                    decoded = content.decode("utf-8", errors="replace") if isinstance(content, (bytes, bytearray)) else str(content)
                    if ctype == "text/html":
                        html_body = decoded
                    elif ctype == "text/plain":
                        plain_body = decoded
            else:
                plain_body = str(msg.get_payload())

            otp_match = re.search(r">\s*(\d{6})\s*<", html_body) or re.search(
                r"Verification Code:\s*(\d{6})", plain_body
            )
            sent_emails.append({
                "to": msg["To"],
                "from": msg["From"],
                "subject": msg["Subject"],
                "otp": otp_match.group(1) if otp_match else None,
                "html": html_body,
                "plain": plain_body,
            })
            return {}

    monkeypatch.setattr(smtplib, "SMTP", _MockSMTP)
    return sent_emails


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def admin_headers() -> dict[str, str]:
    return make_auth_headers("pytest_admin@kronos.test", "admin")


@pytest.fixture
def analyst_headers() -> dict[str, str]:
    return make_auth_headers("pytest_analyst@kronos.test", "analyst")


@pytest.fixture
def viewer_headers() -> dict[str, str]:
    return make_auth_headers("pytest_viewer@kronos.test", "viewer")
