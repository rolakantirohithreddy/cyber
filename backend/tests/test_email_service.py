"""
Unit tests for the KRONOS Gmail SMTP email service.

All tests use mocked SMTP connections — no real network calls are made.
The test suite verifies:
  - Configuration validation (missing username, missing password)
  - Successful OTP delivery for registration and password-reset purposes
  - Multipart/alternative message structure (plain + HTML)
  - That OTP values never appear in log output
  - That credentials never appear in log output
  - Correct subject lines and From headers
  - SMTPAuthenticationError → descriptive EmailDeliveryError
  - SMTPRecipientsRefused → descriptive EmailDeliveryError
  - Generic SMTPException → descriptive EmailDeliveryError
  - TimeoutError → descriptive EmailDeliveryError
  - OSError (network failure) → descriptive EmailDeliveryError
  - Critical-alert email no-op when SMTP is unconfigured
  - Critical-alert email delivery when SMTP is configured
  - Critical-alert email handles delivery failure gracefully (no re-raise)
"""

import logging
import smtplib
from unittest.mock import MagicMock, patch, call

import pytest

from app.config import get_settings
from app.services import email_service
from app.services.email_service import EmailDeliveryError
from app.services.logger_service import LOGGER_NAME


# ── Fixtures ──────────────────────────────────────────────────────────────────


@pytest.fixture(autouse=True)
def _reset_settings_cache():
    """Clear lru_cache between tests so monkeypatched values take effect."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture()
def configured_settings(monkeypatch):
    """Patch settings with valid SMTP credentials."""
    monkeypatch.setattr(get_settings(), "smtp_username", "kronos@gmail.com")
    monkeypatch.setattr(get_settings(), "smtp_password", "apppassword1234")
    monkeypatch.setattr(get_settings(), "smtp_from_email", "kronos@gmail.com")


@pytest.fixture()
def log_records():
    """Capture log records emitted by the KRONOS logger during a test."""
    records = []

    class _Collector(logging.Handler):
        def emit(self, record):
            records.append(record)

    handler = _Collector()
    logger = logging.getLogger(LOGGER_NAME)
    prev_level = logger.level
    logger.setLevel(logging.INFO)
    logger.addHandler(handler)
    try:
        yield records
    finally:
        logger.removeHandler(handler)
        logger.setLevel(prev_level)


@pytest.fixture()
def mock_smtp():
    """
    Patch smtplib.SMTP with a MagicMock context manager.
    Returns the mock SMTP instance so tests can assert on method calls.
    """
    smtp_instance = MagicMock()
    smtp_instance.__enter__ = MagicMock(return_value=smtp_instance)
    smtp_instance.__exit__ = MagicMock(return_value=False)

    with patch("smtplib.SMTP", return_value=smtp_instance) as mock_cls:
        yield smtp_instance


# ── Configuration validation ──────────────────────────────────────────────────


def test_missing_smtp_username_raises(monkeypatch, log_records):
    monkeypatch.setattr(get_settings(), "smtp_username", None)
    monkeypatch.setattr(get_settings(), "smtp_password", "somepassword")

    with pytest.raises(EmailDeliveryError, match="KRONOS_SMTP_USERNAME"):
        email_service.send_otp_email("user@example.com", "123456", "email")

    # OTP must not appear in logs
    messages = "\n".join(r.getMessage() for r in log_records)
    assert "123456" not in messages


def test_missing_smtp_password_raises(monkeypatch, log_records):
    monkeypatch.setattr(get_settings(), "smtp_username", "kronos@gmail.com")
    monkeypatch.setattr(get_settings(), "smtp_password", None)

    with pytest.raises(EmailDeliveryError, match="KRONOS_SMTP_PASSWORD"):
        email_service.send_otp_email("user@example.com", "654321", "email")

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "654321" not in messages


# ── Successful OTP delivery ───────────────────────────────────────────────────


def test_send_otp_email_registration_success(configured_settings, mock_smtp, log_records):
    """OTP email for registration: correct subject, From header, and no OTP in logs."""
    email_service.send_otp_email("newuser@example.com", "112233", "email")

    mock_smtp.login.assert_called_once_with("kronos@gmail.com", "apppassword1234")
    mock_smtp.send_message.assert_called_once()

    sent_msg = mock_smtp.send_message.call_args[0][0]
    assert "Account Email Verification" in sent_msg["Subject"]
    assert "[KRONOS]" in sent_msg["Subject"]
    assert "KRONOS Security" in sent_msg["From"]
    assert sent_msg["To"] == "newuser@example.com"

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "112233" not in messages
    # Credentials must not appear in logs
    assert "apppassword1234" not in messages


def test_send_otp_email_password_reset_success(configured_settings, mock_smtp, log_records):
    """OTP email for password reset: subject says 'Password Reset Verification'."""
    email_service.send_otp_email("admin@example.com", "998877", "password reset")

    sent_msg = mock_smtp.send_message.call_args[0][0]
    assert "Password Reset Verification" in sent_msg["Subject"]

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "998877" not in messages


def test_otp_embedded_in_email_body(configured_settings, mock_smtp):
    """The OTP code must appear in the HTML body of the sent message."""
    otp = "445566"
    email_service.send_otp_email("tester@example.com", otp, "email")

    sent_msg = mock_smtp.send_message.call_args[0][0]
    # Retrieve the message payload as a string to check body content
    body_str = sent_msg.as_string()
    assert otp in body_str


def test_message_is_multipart_alternative(configured_settings, mock_smtp):
    """The email must be multipart/alternative (plain-text + HTML)."""
    email_service.send_otp_email("tester@example.com", "223344", "email")

    sent_msg = mock_smtp.send_message.call_args[0][0]
    content_type = sent_msg.get_content_type()
    assert content_type == "multipart/alternative", (
        f"Expected multipart/alternative, got {content_type}"
    )

    payloads = sent_msg.get_payload()
    types = [p.get_content_type() for p in payloads]
    assert "text/plain" in types, "Missing plain-text part"
    assert "text/html" in types, "Missing HTML part"


def test_smtp_connection_parameters(configured_settings, mock_smtp):
    """SMTP must connect to smtp.gmail.com:587 with the correct timeout."""
    with patch("smtplib.SMTP", return_value=mock_smtp) as smtp_cls:
        mock_smtp.__enter__ = MagicMock(return_value=mock_smtp)
        mock_smtp.__exit__ = MagicMock(return_value=False)
        email_service.send_otp_email("x@example.com", "000000", "email")
        smtp_cls.assert_called_once_with(
            email_service.SMTP_HOST,
            email_service.SMTP_PORT,
            timeout=email_service.SMTP_TIMEOUT,
        )

    # STARTTLS must be negotiated
    mock_smtp.starttls.assert_called_once()
    # EHLO must be called (at least once)
    assert mock_smtp.ehlo.call_count >= 1


# ── SMTP error propagation ────────────────────────────────────────────────────


def test_smtp_auth_error_raises_delivery_error(configured_settings, log_records):
    with patch("smtplib.SMTP") as smtp_cls:
        instance = MagicMock()
        instance.__enter__ = MagicMock(return_value=instance)
        instance.__exit__ = MagicMock(return_value=False)
        instance.login.side_effect = smtplib.SMTPAuthenticationError(535, b"Bad credentials")
        smtp_cls.return_value = instance

        with pytest.raises(EmailDeliveryError, match="authentication failed"):
            email_service.send_otp_email("user@example.com", "111111", "email")

    # Credentials and OTP must not appear in logs
    messages = "\n".join(r.getMessage() for r in log_records)
    assert "111111" not in messages
    assert "apppassword1234" not in messages


def test_smtp_recipients_refused_raises_delivery_error(configured_settings, log_records):
    with patch("smtplib.SMTP") as smtp_cls:
        instance = MagicMock()
        instance.__enter__ = MagicMock(return_value=instance)
        instance.__exit__ = MagicMock(return_value=False)
        instance.send_message.side_effect = smtplib.SMTPRecipientsRefused(
            {"bad@nowhere.invalid": (550, b"User unknown")}
        )
        smtp_cls.return_value = instance

        with pytest.raises(EmailDeliveryError, match="rejected"):
            email_service.send_otp_email("bad@nowhere.invalid", "222222", "email")

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "222222" not in messages


def test_generic_smtp_exception_raises_delivery_error(configured_settings, log_records):
    with patch("smtplib.SMTP") as smtp_cls:
        instance = MagicMock()
        instance.__enter__ = MagicMock(return_value=instance)
        instance.__exit__ = MagicMock(return_value=False)
        instance.send_message.side_effect = smtplib.SMTPException("Server busy")
        smtp_cls.return_value = instance

        with pytest.raises(EmailDeliveryError, match="SMTP error"):
            email_service.send_otp_email("user@example.com", "333333", "email")

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "333333" not in messages


def test_timeout_error_raises_delivery_error(configured_settings, log_records):
    with patch("smtplib.SMTP", side_effect=TimeoutError("timed out")):
        with pytest.raises(EmailDeliveryError, match="timed out"):
            email_service.send_otp_email("user@example.com", "444444", "email")

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "444444" not in messages


def test_os_error_raises_delivery_error(configured_settings, log_records):
    with patch("smtplib.SMTP", side_effect=OSError("Network unreachable")):
        with pytest.raises(EmailDeliveryError, match="reach Gmail SMTP"):
            email_service.send_otp_email("user@example.com", "555555", "email")

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "555555" not in messages


# ── Critical alert email ──────────────────────────────────────────────────────


def test_critical_alert_noop_when_unconfigured(monkeypatch, log_records):
    """Alert function must silently no-op (and warn) when SMTP is not configured."""
    monkeypatch.setattr(get_settings(), "smtp_username", None)
    monkeypatch.setattr(get_settings(), "smtp_password", None)

    # Should not raise
    email_service.send_critical_alert_email(
        "admin@example.com", "DDoS", "1.2.3.4", "2026-01-01T00:00:00Z"
    )

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "DEV MODE" in messages or "NO EMAIL SENT" in messages


def test_critical_alert_sends_when_configured(configured_settings, mock_smtp):
    """Alert function must deliver an email when SMTP is fully configured."""
    email_service.send_critical_alert_email(
        "admin@example.com", "Port Scan", "10.0.0.5", "2026-01-01T12:00:00Z"
    )

    mock_smtp.send_message.assert_called_once()
    sent_msg = mock_smtp.send_message.call_args[0][0]
    assert "Port Scan" in sent_msg["Subject"]
    assert "admin@example.com" == sent_msg["To"]


def test_critical_alert_handles_smtp_failure_gracefully(configured_settings, log_records):
    """Alert delivery failure must be logged but must NOT re-raise."""
    with patch("smtplib.SMTP") as smtp_cls:
        instance = MagicMock()
        instance.__enter__ = MagicMock(return_value=instance)
        instance.__exit__ = MagicMock(return_value=False)
        instance.send_message.side_effect = smtplib.SMTPException("Server error")
        smtp_cls.return_value = instance

        # Must not raise — detection pipeline must not be interrupted
        email_service.send_critical_alert_email(
            "admin@example.com", "Mirai C2", "192.168.1.99", "2026-01-01T12:00:00Z"
        )

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "Failed to send critical alert" in messages


# ── HTML template content ─────────────────────────────────────────────────────


def test_html_template_contains_branding(configured_settings, mock_smtp):
    """HTML body must include KRONOS branding elements."""
    email_service.send_otp_email("brand@example.com", "876543", "email")

    sent_msg = mock_smtp.send_message.call_args[0][0]
    html_part = next(
        p for p in sent_msg.get_payload()
        if p.get_content_type() == "text/html"
    )
    html_text = html_part.get_payload(decode=True).decode()
    assert "KRONOS" in html_text
    assert "4f46e5" in html_text                       # KRONOS brand accent colour
    assert "10" in html_text and "minutes" in html_text  # expiry stated (may use &nbsp;)
    assert "5" in html_text and "attempts" in html_text  # attempt limit stated
    # OTP still present in body (correctly)
    assert "876543" in html_text


def test_plaintext_fallback_contains_otp_and_branding(configured_settings, mock_smtp):
    """Plain-text fallback must include the OTP code and KRONOS name."""
    email_service.send_otp_email("plain@example.com", "135790", "password reset")

    sent_msg = mock_smtp.send_message.call_args[0][0]
    plain_part = next(
        p for p in sent_msg.get_payload()
        if p.get_content_type() == "text/plain"
    )
    plain_text = plain_part.get_payload(decode=True).decode()
    assert "135790" in plain_text
    assert "KRONOS" in plain_text
    assert "Password Reset" in plain_text


def test_spaced_gmail_app_password_is_normalized_and_not_logged(monkeypatch, mock_smtp, log_records):
    """Copy-pasted 4x4 spaced Gmail App Passwords should normalize cleanly without logging credentials."""
    import ssl

    monkeypatch.setattr(get_settings(), "smtp_username", "  kronos@gmail.com  ")
    monkeypatch.setattr(get_settings(), "smtp_password", "abcd efgh ijkl mnop")
    monkeypatch.setattr(get_settings(), "smtp_from_email", None)

    email_service.send_otp_email("spaced@example.com", "246810", "email")

    mock_smtp.login.assert_called_once_with("kronos@gmail.com", "abcdefghijklmnop")
    assert mock_smtp.starttls.call_args.kwargs["context"] is not None
    assert isinstance(mock_smtp.starttls.call_args.kwargs["context"], ssl.SSLContext)
    messages = "\n".join(r.getMessage() for r in log_records)
    assert "246810" not in messages
    assert "abcdefghijklmnop" not in messages
    assert "abcd efgh" not in messages


def test_ssl_error_raises_delivery_error_without_logging_otp(configured_settings, log_records):
    """TLS/STARTTLS errors must propagate honestly as EmailDeliveryError."""
    import ssl

    with patch("smtplib.SMTP") as smtp_cls:
        instance = MagicMock()
        instance.__enter__ = MagicMock(return_value=instance)
        instance.__exit__ = MagicMock(return_value=False)
        instance.starttls.side_effect = ssl.SSLError("TLSV1_ALERT")
        smtp_cls.return_value = instance

        with pytest.raises(EmailDeliveryError, match="TLS/STARTTLS"):
            email_service.send_otp_email("tlsfail@example.com", "778899", "email")

    messages = "\n".join(r.getMessage() for r in log_records)
    assert "778899" not in messages
    assert "apppassword1234" not in messages


def test_diagnostic_logs_mask_recipient_and_preserve_headers_and_request_id(
    configured_settings, mock_smtp, log_records
):
    """SMTP logs must mask recipients, distinguish smtp_accepted, attach request_id, and set RFC headers."""
    from app.services.logger_service import reset_request_context, set_request_context

    tokens = set_request_context("req-corr-991", "/auth/register")
    try:
        meta = email_service.send_otp_email("alice.analyst@example.com", "314159", "email")
    finally:
        reset_request_context(tokens)

    assert meta["status"] == "smtp_accepted"
    assert meta["provider"] == "gmail_smtp"
    assert meta["recipient_masked"] == "al****@example.com"
    assert meta["message_id"]

    sent_msg = mock_smtp.send_message.call_args[0][0]
    assert sent_msg["Date"] is not None
    assert sent_msg["Message-ID"] is not None
    assert sent_msg["Auto-Submitted"] == "auto-generated"
    assert "X-Mailer" not in sent_msg
    assert mock_smtp.send_message.call_args.kwargs["from_addr"] == "kronos@gmail.com"
    assert mock_smtp.send_message.call_args.kwargs["to_addrs"] == ["alice.analyst@example.com"]

    all_logs = "\n".join(r.getMessage() for r in log_records)
    assert "alice.analyst@example.com" not in all_logs
    assert "al****@example.com" in all_logs
    assert "314159" not in all_logs
    assert any(getattr(r, "request_id", None) == "req-corr-991" for r in log_records)


def test_partial_recipient_refusal_dict_raises_delivery_error(configured_settings, log_records):
    """If send_message returns a refused-recipients dict, raise EmailDeliveryError."""
    with patch("smtplib.SMTP") as smtp_cls:
        instance = MagicMock()
        instance.__enter__ = MagicMock(return_value=instance)
        instance.__exit__ = MagicMock(return_value=False)
        instance.send_message.return_value = {"rejected@example.com": (550, b"5.1.1 Unknown")}
        smtp_cls.return_value = instance

        with pytest.raises(EmailDeliveryError, match="refused delivery"):
            email_service.send_otp_email("rejected@example.com", "909090", "email")

    all_logs = "\n".join(r.getMessage() for r in log_records)
    assert "909090" not in all_logs
    assert "rejected@example.com" not in all_logs
