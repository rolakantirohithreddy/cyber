"""
KRONOS Email Service — Gmail SMTP Provider.

Delivers OTP verification and critical-incident alert emails via
Gmail SMTP (smtp.gmail.com:587, STARTTLS) using a Gmail App Password.

Security & privacy contract:
- Raw OTP values are NEVER written to any log entry.
- SMTP credentials (KRONOS_SMTP_PASSWORD) are NEVER logged or echoed.
- Recipient emails in diagnostic logs are always masked (e.g. ``ge***@gmail.com``).
- Provider acceptance (``smtp_accepted``) is explicitly distinguished from
  confirmed recipient inbox delivery.
- Provider errors surface honestly as EmailDeliveryError; callers convert
  them to HTTP 503 so the client always receives an actionable message.
"""

from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
import html
import logging
import smtplib
import ssl
from textwrap import dedent
from typing import Any

from app.config import get_settings
from app.services.logger_service import LOGGER_NAME, get_current_request_id

logger = logging.getLogger(LOGGER_NAME)

# ── Constants ─────────────────────────────────────────────────────────────────

SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 587          # STARTTLS
SMTP_TIMEOUT = 15        # seconds — prevents hanging on slow networks
PROVIDER_NAME = "gmail_smtp"


# ── Exceptions ────────────────────────────────────────────────────────────────


class EmailDeliveryError(RuntimeError):
    """Raised when the SMTP server cannot accept or deliver an email."""


# ── Privacy & Diagnostic Helpers ──────────────────────────────────────────────


def mask_email(address: str | None) -> str:
    """Return a privacy-preserving masked email address for logs (e.g. 'ge***@gmail.com')."""
    if not address or "@" not in address:
        return "***"
    local, domain = address.strip().split("@", 1)
    if len(local) <= 1:
        masked_local = "*"
    elif len(local) <= 2:
        masked_local = local[0] + "*"
    else:
        masked_local = local[:2] + "*" * min(4, len(local) - 2)
    return f"{masked_local}@{domain.lower()}"


def _log_email_event(
    *,
    level: int,
    operation: str,
    recipient: str,
    delivery_status: str,
    message_id: str | None = None,
    failure_reason: str | None = None,
    message: str,
) -> None:
    """Emit a structured, privacy-preserving email diagnostic log entry."""
    masked = mask_email(recipient)
    logger.log(
        level,
        "%s [op=%s recipient=%s provider=%s status=%s%s]",
        message,
        operation,
        masked,
        PROVIDER_NAME,
        delivery_status,
        f" reason={failure_reason}" if failure_reason else "",
        extra={
            "event": "email_dispatch",
            "operation": operation,
            "recipient_masked": masked,
            "provider": PROVIDER_NAME,
            "delivery_status": delivery_status,
            "message_id": message_id,
            "failure_reason": failure_reason,
            "request_id": get_current_request_id(),
        },
    )


# ── HTML & Plain-Text Template Helpers ────────────────────────────────────────


def _otp_html(otp: str, purpose_title: str, purpose_key: str) -> str:
    """Return a clean, accessible HTML OTP email with strong Gmail inbox deliverability."""
    action_label = (
        "reset your account password"
        if "reset" in purpose_key.lower()
        else "verify your email address"
    )
    safe_title = html.escape(purpose_title, quote=True)
    safe_otp = html.escape(otp, quote=True)
    return dedent(f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8"/>
      <meta name="viewport" content="width=device-width,initial-scale=1"/>
      <title>{safe_title} — KRONOS</title>
    </head>
    <body style="margin:0;padding:0;background-color:#f4f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f6fb;padding:36px 16px;">
        <tr>
          <td align="center">
            <table role="presentation" width="520" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
              <tr>
                <td style="padding:28px 32px 20px;border-bottom:1px solid #eef2f7;background-color:#ffffff;">
                  <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;margin-bottom:8px;">
                    KRONOS Security Platform
                  </div>
                  <h1 style="margin:0;font-size:21px;font-weight:700;color:#0f172a;line-height:1.3;">
                    {safe_title}
                  </h1>
                </td>
              </tr>
              <tr>
                <td style="padding:26px 32px 28px;">
                  <p style="margin:0 0 20px;font-size:14px;color:#334155;line-height:1.6;">
                    Enter the one-time verification code below to {action_label}. For your protection, this code expires in <strong>10&nbsp;minutes</strong> and allows up to <strong>5&nbsp;attempts</strong>.
                  </p>
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">
                    <tr>
                      <td align="center" style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:18px 24px;">
                        <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#0f172a;">
                          {safe_otp}
                        </span>
                      </td>
                    </tr>
                  </table>
                  <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
                    If you did not request this verification code, you can safely ignore this message and no changes will be made to your account.
                  </p>
                </td>
              </tr>
              <tr>
                <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #eef2f7;">
                  <p style="margin:0;font-size:11px;color:#64748b;text-align:center;line-height:1.5;">
                    KRONOS Explainable IoT Cybersecurity Platform &middot; Automated transactional email
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
    """).strip()


def _otp_plaintext(otp: str, purpose_title: str, purpose_key: str) -> str:
    """Return a clean plain-text fallback for mail clients that prefer text/plain."""
    action_label = (
        "reset your account password"
        if "reset" in purpose_key.lower()
        else "verify your email address"
    )
    return dedent(f"""
    KRONOS Security Platform — {purpose_title}
    ==========================================

    Enter the one-time verification code below to {action_label}:

    Verification Code: {otp}

    This code expires in 10 minutes and allows up to 5 attempts.

    If you did not request this code, you can safely ignore this email.
    """).strip()


def _alert_html(attack_type: str, source_ip: str, timestamp: str, dashboard_url: str) -> str:
    """Return clean HTML for a critical-incident alert email."""
    safe_attack = html.escape(attack_type, quote=True)
    safe_src = html.escape(source_ip or "unknown", quote=True)
    safe_ts = html.escape(timestamp, quote=True)
    safe_url = html.escape(dashboard_url, quote=True)
    return dedent(f"""
    <!DOCTYPE html>
    <html lang="en">
    <head><meta charset="UTF-8"/><title>Critical Detection — KRONOS</title></head>
    <body style="margin:0;padding:0;background-color:#f4f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f6fb;padding:36px 16px;">
        <tr><td align="center">
          <table role="presentation" width="520" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;width:100%;background-color:#ffffff;border:1px solid #fecaca;border-radius:14px;overflow:hidden;">
            <tr>
              <td style="background-color:#fef2f2;padding:24px 32px 18px;border-bottom:1px solid #fecaca;">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#dc2626;margin-bottom:6px;">
                  CRITICAL SECURITY ALERT &mdash; KRONOS
                </div>
                <h1 style="margin:0;font-size:20px;font-weight:700;color:#7f1d1d;">
                  Threat Detected: {safe_attack}
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:13px;color:#334155;">
                  <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:10px 0;color:#64748b;width:120px;">Attack Type</td>
                    <td style="padding:10px 0;font-weight:700;color:#dc2626;">{safe_attack}</td>
                  </tr>
                  <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:10px 0;color:#64748b;">Source IP</td>
                    <td style="padding:10px 0;font-family:monospace;">{safe_src}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 0;color:#64748b;">Timestamp</td>
                    <td style="padding:10px 0;font-family:monospace;">{safe_ts}</td>
                  </tr>
                </table>
                <p style="margin:20px 0 0;">
                  <a href="{safe_url}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-weight:600;font-size:13px;padding:10px 20px;border-radius:8px;text-decoration:none;">
                    Review in KRONOS Overview &rarr;
                  </a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#f8fafc;padding:14px 32px;border-top:1px solid #eef2f7;">
                <p style="margin:0;font-size:11px;color:#64748b;text-align:center;">
                  KRONOS Security Platform &mdash; Automated alert notification
                </p>
              </td>
            </tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
    """).strip()


# ── SMTP Transport ────────────────────────────────────────────────────────────


def _normalize_app_password(raw_password: str | None) -> str:
    """Normalize a Gmail App Password while supporting space-separated 4-char blocks."""
    cleaned = (raw_password or "").strip()
    compact = cleaned.replace(" ", "")
    if len(compact) == 16 and compact.isalpha():
        return compact
    return cleaned


def _send_via_smtp(
    to_address: str,
    subject: str,
    html_body: str,
    plain_body: str,
    *,
    operation: str = "transactional_email",
) -> dict[str, Any]:
    """
    Open a STARTTLS connection to Gmail SMTP, authenticate with the App Password,
    and submit an RFC 5322 multipart/alternative message.

    Returns structured acceptance metadata (`smtp_accepted` + Message-ID).
    Raises EmailDeliveryError on any configuration, TLS, auth, or recipient failure.
    Credentials and OTP values are NEVER logged.
    """
    settings = get_settings()
    username = (settings.smtp_username or "").strip()
    password = _normalize_app_password(settings.smtp_password)

    if not username:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="failed",
            failure_reason="missing_smtp_username",
            message="SMTP submission aborted: username not configured.",
        )
        raise EmailDeliveryError(
            "Email service is not configured (KRONOS_SMTP_USERNAME is missing). "
            "Set KRONOS_SMTP_USERNAME to your Gmail address in backend/.env."
        )
    if not password:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="failed",
            failure_reason="missing_smtp_password",
            message="SMTP submission aborted: App Password not configured.",
        )
        raise EmailDeliveryError(
            "Email service is not configured (KRONOS_SMTP_PASSWORD is missing). "
            "Set KRONOS_SMTP_PASSWORD to a 16-character Gmail App Password in backend/.env. "
            "Generate one at https://myaccount.google.com/apppasswords."
        )

    from_address = (settings.smtp_from_email or "").strip() or username
    sender_domain = from_address.split("@")[-1] if "@" in from_address else "gmail.com"
    msg_id = make_msgid(domain=sender_domain)

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"KRONOS Security <{from_address}>"
    msg["Reply-To"] = from_address
    msg["To"] = to_address
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = msg_id
    msg["Auto-Submitted"] = "auto-generated"

    # Multipart/alternative: plain-text first, HTML preferred
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    _log_email_event(
        level=logging.INFO,
        operation=operation,
        recipient=to_address,
        delivery_status="submitting",
        message_id=msg_id,
        message=f"Submitting email to {SMTP_HOST}:{SMTP_PORT} via STARTTLS.",
    )

    try:
        context = ssl.create_default_context()
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT) as smtp:
            smtp.ehlo()
            smtp.starttls(context=context)
            smtp.ehlo()
            smtp.login(username, password)
            refused = smtp.send_message(msg, from_addr=from_address, to_addrs=[to_address])
            if isinstance(refused, dict) and len(refused) > 0:
                _log_email_event(
                    level=logging.ERROR,
                    operation=operation,
                    recipient=to_address,
                    delivery_status="rejected",
                    message_id=msg_id,
                    failure_reason="recipient_refused_by_smtp",
                    message="Gmail SMTP refused recipient during DATA/RCPT.",
                )
                raise EmailDeliveryError(
                    f"Gmail SMTP refused delivery to '{to_address}'. Verify the recipient address."
                )
    except EmailDeliveryError:
        raise
    except smtplib.SMTPAuthenticationError as exc:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="auth_failed",
            message_id=msg_id,
            failure_reason=f"SMTPAuthenticationError_{getattr(exc, 'smtp_code', 535)}",
            message="Gmail SMTP authentication failed; verify App Password setup.",
        )
        raise EmailDeliveryError(
            "Gmail authentication failed. Ensure KRONOS_SMTP_USERNAME is a valid Gmail address "
            "and KRONOS_SMTP_PASSWORD is a 16-character App Password "
            "(https://myaccount.google.com/apppasswords). "
            "2-Step Verification must be enabled on the sender account."
        ) from exc
    except smtplib.SMTPRecipientsRefused as exc:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="rejected",
            message_id=msg_id,
            failure_reason=type(exc).__name__,
            message="Gmail SMTP rejected recipient address.",
        )
        raise EmailDeliveryError(
            f"The recipient address '{to_address}' was rejected by Gmail SMTP. "
            "Verify the address is valid and try again."
        ) from exc
    except smtplib.SMTPException as exc:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="smtp_error",
            message_id=msg_id,
            failure_reason=type(exc).__name__,
            message="Gmail SMTP protocol failure during email submission.",
        )
        raise EmailDeliveryError(
            f"Gmail SMTP error: {type(exc).__name__}. Please retry or contact your administrator."
        ) from exc
    except ssl.SSLError as exc:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="tls_error",
            message_id=msg_id,
            failure_reason=type(exc).__name__,
            message="TLS/STARTTLS handshake failed connecting to Gmail SMTP.",
        )
        raise EmailDeliveryError(
            f"Secure TLS/STARTTLS connection to Gmail SMTP failed ({type(exc).__name__}). "
            "Check network certificates or proxy settings."
        ) from exc
    except TimeoutError as exc:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="timeout",
            message_id=msg_id,
            failure_reason="TimeoutError",
            message=f"Gmail SMTP connection timed out after {SMTP_TIMEOUT}s.",
        )
        raise EmailDeliveryError(
            f"Gmail SMTP connection timed out after {SMTP_TIMEOUT}s. "
            "Check your network connection and try again."
        ) from exc
    except OSError as exc:
        _log_email_event(
            level=logging.ERROR,
            operation=operation,
            recipient=to_address,
            delivery_status="network_error",
            message_id=msg_id,
            failure_reason=type(exc).__name__,
            message=f"Network error connecting to {SMTP_HOST}:{SMTP_PORT}.",
        )
        raise EmailDeliveryError(
            f"Could not reach Gmail SMTP ({SMTP_HOST}:{SMTP_PORT}): {type(exc).__name__}. "
            "Verify your internet connection."
        ) from exc

    _log_email_event(
        level=logging.INFO,
        operation=operation,
        recipient=to_address,
        delivery_status="smtp_accepted",
        message_id=msg_id,
        message="Email accepted by Gmail SMTP relay (queued for recipient inbox delivery).",
    )
    return {
        "provider": PROVIDER_NAME,
        "status": "smtp_accepted",
        "message_id": msg_id,
        "recipient_masked": mask_email(to_address),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


# ── Public API ────────────────────────────────────────────────────────────────


def send_otp_email(recipient: str, otp: str, purpose: str) -> dict[str, Any]:
    """
    Submit a 6-digit OTP email via Gmail SMTP.

    ``otp`` is embedded into the email body but is NEVER written to any log entry.
    Returns submission metadata distinguishing ``smtp_accepted`` from inbox receipt.
    """
    is_reset = "reset" in purpose.lower()
    operation = "password_reset_otp" if is_reset else "registration_otp"
    purpose_title = (
        "Password Reset Verification"
        if is_reset
        else "Account Email Verification"
    )
    subject = f"[KRONOS] {purpose_title} Code"
    html_body = _otp_html(otp, purpose_title, purpose)
    plain_body = _otp_plaintext(otp, purpose_title, purpose)

    return _send_via_smtp(
        recipient,
        subject,
        html_body,
        plain_body,
        operation=operation,
    )


def send_critical_alert_email(
    recipient: str,
    attack_type: str,
    source_ip: str | None,
    timestamp: str,
    dashboard_url: str | None = None,
) -> None:
    """
    Send a critical-incident notification via Gmail SMTP.

    Silently no-ops (with a dev-mode warning) if SMTP is not configured,
    so unconfigured environments never break the detection pipeline.
    """
    settings = get_settings()
    resolved_dashboard_url = (
        dashboard_url
        or f"{settings.frontend_url.rstrip('/')}/app"
    )
    if not (settings.smtp_username or "").strip() or not _normalize_app_password(settings.smtp_password):
        logger.warning(
            "[DEV MODE — NO EMAIL SENT] Critical alert for %s -> %s (source: %s). "
            "Configure KRONOS_SMTP_USERNAME and KRONOS_SMTP_PASSWORD to enable email alerts.",
            mask_email(recipient),
            attack_type,
            source_ip or "unknown",
        )
        return

    src = source_ip or "unknown"
    html_body = _alert_html(attack_type, src, timestamp, resolved_dashboard_url)
    plain_body = dedent(f"""
    KRONOS CRITICAL ALERT
    =====================
    Attack Type : {attack_type}
    Source IP   : {src}
    Timestamp   : {timestamp}
    Dashboard   : {resolved_dashboard_url}

    — KRONOS Automated Alert
    """).strip()

    try:
        _send_via_smtp(
            recipient,
            f"[KRONOS] Critical Detection: {attack_type}",
            html_body,
            plain_body,
            operation="critical_alert",
        )
    except EmailDeliveryError:
        logger.error(
            "Failed to send critical alert email to %s for %s; recorded in audit logs.",
            mask_email(recipient),
            attack_type,
        )
