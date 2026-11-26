"""
Authentication and User Management Router for KRONOS.

Features:
- Secure user registration and verification
- Single-use, expiring OTPs with attempt caps (max 5 failed OTP attempts)
- Brute-force protection: Account lockout after 5 consecutive failed login attempts (15 min cooldown)
- Role assignment and retrieval: admin, analyst, viewer
- Password reset and profile management
"""

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.user import User, get_db
from app.services.auth_service import (
    create_access_token,
    generate_otp,
    get_current_user,
    get_password_hash,
    hash_otp,
    record_audit_event,
    verify_otp_hash,
    verify_password,
)
from app.services.email_service import EmailDeliveryError, send_otp_email

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_DURATION_MINUTES = 15
MAX_OTP_ATTEMPTS = 5
OTP_EXPIRY_MINUTES = 10
OTP_RESEND_COOLDOWN_SECONDS = 60
OTP_MAX_SENDS_PER_HOUR = 5


# ── Schemas ────────────────────────────────────────────────────────────────────


class RegisterRequest(BaseModel):
    email: str
    password: str
    confirm_password: str
    role: str = Field(default="analyst", description="admin | analyst | viewer")
    full_name: str | None = None


class VerifyOTPRequest(BaseModel):
    email: str
    otp_code: str


class ResendOTPRequest(BaseModel):
    email: str


class RegistrationPasswordRequest(BaseModel):
    email: str
    otp_code: str
    password: str
    confirm_password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    email: str
    otp_code: str
    new_password: str


class UserResponse(BaseModel):
    email: str
    role: str
    is_verified: bool
    created_at: str
    full_name: str | None = None


class UpdateProfileRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str
    confirm_password: str


# ── Helpers ────────────────────────────────────────────────────────────────────


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _client_ip(http_request: Request | None) -> str | None:
    if not http_request:
        return None
    if get_settings().trust_proxy_headers:
        forwarded_for = http_request.headers.get("x-forwarded-for", "").strip()
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
        real_ip = http_request.headers.get("x-real-ip", "").strip()
        if real_ip:
            return real_ip
    if http_request.client:
        return http_request.client.host
    return None


def _issue_and_send_otp(
    user: User,
    purpose: str,
    db: Session,
    *,
    enforce_cooldown: bool = False,
) -> dict[str, Any]:
    """Generate an OTP, submit it via email provider, and persist its keyed HMAC digest."""
    now = _utc_now()

    if enforce_cooldown and user.otp_last_sent_at:
        elapsed = (now - user.otp_last_sent_at).total_seconds()
        if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
            wait_sec = max(1, int(OTP_RESEND_COOLDOWN_SECONDS - elapsed))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait_sec}s before requesting another verification code.",
                headers={"Retry-After": str(wait_sec)},
            )

    if user.otp_send_window_start and (now - user.otp_send_window_start).total_seconds() < 3600:
        if (user.otp_send_count or 0) >= OTP_MAX_SENDS_PER_HOUR:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many verification code requests in the past hour. Please try again later.",
                headers={"Retry-After": "300"},
            )
    else:
        user.otp_send_window_start = now
        user.otp_send_count = 0

    otp = generate_otp()
    user.otp_code = hash_otp(user.email, otp)
    user.otp_attempts = 0
    user.otp_expires_at = now + timedelta(minutes=OTP_EXPIRY_MINUTES)

    try:
        delivery_meta = send_otp_email(user.email, otp, purpose) or {}
    except EmailDeliveryError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    user.otp_last_sent_at = now
    user.otp_send_count = (user.otp_send_count or 0) + 1
    return delivery_meta


def _clear_otp_state(user: User) -> None:
    user.otp_code = None
    user.otp_expires_at = None
    user.otp_attempts = 0
    user.otp_last_sent_at = None


# ── Endpoints ──────────────────────────────────────────────────────────────────


@router.post("/register")
def register(request: RegisterRequest, http_request: Request, db: Session = Depends(get_db)):
    if request.password != request.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")

    if len(request.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")

    email = request.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    existing_user = db.query(User).filter(func.lower(User.email) == email).first()
    if existing_user and existing_user.is_verified:
        raise HTTPException(status_code=400, detail="Email already registered.")

    smtp_note = (
        "Verification email submitted to Gmail SMTP relay. Check your Inbox, Spam, "
        "or Promotions folders for the 6-digit code."
    )

    if existing_user is not None:
        # Prevent unauthorized password/role replacement on unverified accounts while
        # letting the genuine registrant resume verification cleanly.
        if not verify_password(request.password, existing_user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "An unverified account already exists for this email. "
                    "Continue email verification or enter your original password to resend a code."
                ),
            )
        delivery_meta = _issue_and_send_otp(existing_user, "email", db, enforce_cooldown=True)
        record_audit_event(
            db,
            action="user_registration_resumed",
            category="auth",
            actor_email=email,
            actor_role=existing_user.role,
            target_type="user",
            target_id=email,
            ip_address=_client_ip(http_request),
        )
        db.commit()
        db.refresh(existing_user)
        return {
            "message": "Registration successful. Please verify your email.",
            "email": email,
            "recovery_mode": True,
            "cooldown_seconds": OTP_RESEND_COOLDOWN_SECONDS,
            "expires_in_minutes": OTP_EXPIRY_MINUTES,
            "delivery_status": delivery_meta.get("status", "smtp_accepted"),
            "message_id": delivery_meta.get("message_id"),
            "delivery_note": smtp_note,
        }

    requested_role = (request.role or "analyst").strip().lower()
    if requested_role == "admin" and not get_settings().public_admin_register_allowed:
        raise HTTPException(
            status_code=403,
            detail="Public self-registration as admin is disabled in production.",
        )
    role = requested_role if requested_role in ("admin", "analyst", "viewer") else "analyst"
    hashed_password = get_password_hash(request.password)

    user = User(
        email=email,
        role=role,
        hashed_password=hashed_password,
        is_verified=False,
        full_name=request.full_name.strip() or None if request.full_name is not None else None,
    )

    delivery_meta = _issue_and_send_otp(user, "email", db, enforce_cooldown=False)
    db.add(user)
    record_audit_event(
        db,
        action="user_registered",
        category="auth",
        actor_email=email,
        actor_role=role,
        target_type="user",
        target_id=email,
        ip_address=_client_ip(http_request),
    )
    db.commit()
    db.refresh(user)

    return {
        "message": "Registration successful. Please verify your email.",
        "email": email,
        "cooldown_seconds": OTP_RESEND_COOLDOWN_SECONDS,
        "expires_in_minutes": OTP_EXPIRY_MINUTES,
        "delivery_status": delivery_meta.get("status", "smtp_accepted"),
        "message_id": delivery_meta.get("message_id"),
        "delivery_note": smtp_note,
    }


@router.post("/register/request-otp")
def request_registration_otp(request: ResendOTPRequest, db: Session = Depends(get_db)):
    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user and user.is_verified:
        raise HTTPException(status_code=400, detail="Email already registered.")

    if user is None:
        user = User(
            email=email,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),
            role="analyst",
            is_verified=False,
        )
    user.email = email
    user.is_verified = False

    _issue_and_send_otp(user, "email", db, enforce_cooldown=True)
    db.add(user)
    db.commit()
    return {
        "message": "Verification code sent.",
        "email": email,
        "cooldown_seconds": OTP_RESEND_COOLDOWN_SECONDS,
    }


@router.post("/register/check-otp")
def check_registration_otp(request: VerifyOTPRequest, db: Session = Depends(get_db)):
    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user:
        raise HTTPException(status_code=400, detail="User not found.")

    _validate_otp_or_raise(user, request.otp_code, db)
    return {"message": "Email verified. Set your password to finish registration."}


@router.post("/register/set-password")
def set_registration_password(request: RegistrationPasswordRequest, db: Session = Depends(get_db)):
    if request.password != request.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    if len(request.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")

    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user:
        raise HTTPException(status_code=400, detail="User not found.")

    _validate_otp_or_raise(user, request.otp_code, db)

    user.hashed_password = get_password_hash(request.password)
    user.is_verified = True
    _clear_otp_state(user)
    db.commit()
    return {"message": "Registration completed successfully."}


@router.post("/verify-otp")
def verify_otp(request: VerifyOTPRequest, http_request: Request, db: Session = Depends(get_db)):
    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid request.")

    _validate_otp_or_raise(user, request.otp_code, db)

    user.is_verified = True
    _clear_otp_state(user)
    record_audit_event(
        db,
        action="otp_verified",
        category="auth",
        actor_email=user.email,
        actor_role=user.role,
        target_type="user",
        target_id=user.email,
        ip_address=_client_ip(http_request),
    )
    db.commit()

    return {"message": "Email verified successfully.", "email": user.email}


@router.post("/resend-otp")
def resend_otp(request: ResendOTPRequest, http_request: Request, db: Session = Depends(get_db)):
    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user or user.is_verified:
        raise HTTPException(status_code=400, detail="Invalid request.")

    delivery_meta = _issue_and_send_otp(user, "email", db, enforce_cooldown=True)
    record_audit_event(
        db,
        action="otp_resent",
        category="auth",
        actor_email=user.email,
        actor_role=user.role,
        target_type="user",
        target_id=user.email,
        ip_address=_client_ip(http_request),
    )
    db.commit()

    return {
        "message": "Verification code submitted to Gmail SMTP.",
        "email": user.email,
        "cooldown_seconds": OTP_RESEND_COOLDOWN_SECONDS,
        "delivery_status": delivery_meta.get("status", "smtp_accepted"),
        "message_id": delivery_meta.get("message_id"),
        "delivery_note": (
            "Email accepted by Gmail SMTP relay. Check your Inbox as well as Spam "
            "or Promotions folders."
        ),
    }


@router.post("/login")
def login(request: LoginRequest, http_request: Request, db: Session = Depends(get_db)):
    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    ip = _client_ip(http_request)
    if not user:
        record_audit_event(
            db,
            action="login_failed",
            category="auth",
            actor_email=email,
            details={"reason": "unknown_user"},
            ip_address=ip,
        )
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid credentials.")

    now = _utc_now()

    # Check Account Lockout
    if user.locked_until and user.locked_until > now:
        remaining_secs = int((user.locked_until - now).total_seconds())
        remaining_mins = max(1, remaining_secs // 60)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account locked due to multiple failed login attempts. Try again in {remaining_mins} minutes.",
        )

    # Verify password BEFORE leaking verification status for wrong password
    if not verify_password(request.password, user.hashed_password):
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        if user.failed_login_attempts >= MAX_LOGIN_ATTEMPTS:
            user.locked_until = now + timedelta(minutes=LOCKOUT_DURATION_MINUTES)
            user.failed_login_attempts = 0
            record_audit_event(
                db,
                action="account_locked",
                category="auth",
                actor_email=user.email,
                actor_role=user.role,
                target_type="user",
                target_id=user.email,
                ip_address=ip,
            )
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Account locked for {LOCKOUT_DURATION_MINUTES} minutes due to {MAX_LOGIN_ATTEMPTS} failed login attempts.",
            )
        record_audit_event(
            db,
            action="login_failed",
            category="auth",
            actor_email=user.email,
            actor_role=user.role,
            details={"attempts": user.failed_login_attempts},
            ip_address=ip,
        )
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid credentials.")

    if not user.is_verified:
        raise HTTPException(status_code=403, detail="Please verify your email.")

    # Successful login: reset counters
    user.failed_login_attempts = 0
    user.locked_until = None
    record_audit_event(
        db,
        action="login_success",
        category="auth",
        actor_email=user.email,
        actor_role=user.role,
        target_type="user",
        target_id=user.email,
        ip_address=ip,
    )
    db.commit()

    access_token = create_access_token(data={"sub": user.email, "role": user.role})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "email": user.email,
        "role": user.role or "analyst",
        "is_verified": bool(user.is_verified),
        "full_name": user.full_name,
    }


@router.post("/forgot-password")
def forgot_password(request: ForgotPasswordRequest, http_request: Request, db: Session = Depends(get_db)):
    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user:
        _issue_and_send_otp(user, "password reset", db, enforce_cooldown=True)
        record_audit_event(
            db,
            action="password_reset_requested",
            category="auth",
            actor_email=user.email,
            actor_role=user.role,
            target_type="user",
            target_id=user.email,
            ip_address=_client_ip(http_request),
        )
        db.commit()

    return {
        "message": "If that email is registered, a reset code has been sent.",
        "cooldown_seconds": OTP_RESEND_COOLDOWN_SECONDS,
    }


@router.post("/reset-password")
def reset_password(request: ResetPasswordRequest, http_request: Request, db: Session = Depends(get_db)):
    if len(request.new_password) < 8:
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters.")

    email = request.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid request.")

    _validate_otp_or_raise(user, request.otp_code, db)

    user.hashed_password = get_password_hash(request.new_password)
    user.failed_login_attempts = 0
    user.locked_until = None
    _clear_otp_state(user)
    record_audit_event(
        db,
        action="password_reset_completed",
        category="auth",
        actor_email=user.email,
        actor_role=user.role,
        target_type="user",
        target_id=user.email,
        ip_address=_client_ip(http_request),
    )
    db.commit()

    return {"message": "Password reset successful."}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse(
        email=current_user.email,
        role=getattr(current_user, "role", "analyst") or "analyst",
        is_verified=bool(current_user.is_verified),
        created_at=str(current_user.created_at),
        full_name=getattr(current_user, "full_name", None),
    )


@router.patch("/me", response_model=UserResponse)
def update_me(
    request: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if request.full_name is not None:
        current_user.full_name = request.full_name.strip() or None
    record_audit_event(
        db,
        action="profile_updated",
        category="auth",
        actor_email=current_user.email,
        actor_role=current_user.role,
        target_type="user",
        target_id=current_user.email,
    )
    db.commit()
    db.refresh(current_user)
    return UserResponse(
        email=current_user.email,
        role=getattr(current_user, "role", "analyst") or "analyst",
        is_verified=bool(current_user.is_verified),
        created_at=str(current_user.created_at),
        full_name=getattr(current_user, "full_name", None),
    )


@router.post("/change-password")
def change_password(
    request: ChangePasswordRequest,
    http_request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Change the authenticated user's password after verifying the current one."""
    if not verify_password(request.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if request.new_password != request.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    if len(request.new_password) < 8:
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters.")
    current_user.hashed_password = get_password_hash(request.new_password)
    record_audit_event(
        db,
        action="password_changed",
        category="auth",
        actor_email=current_user.email,
        actor_role=current_user.role,
        target_type="user",
        target_id=current_user.email,
        ip_address=_client_ip(http_request),
    )
    db.commit()
    return {"message": "Password updated successfully."}


def _validate_otp_or_raise(user: User, otp_input: str, db: Session) -> None:
    now = _utc_now()

    if user.otp_expires_at is None or user.otp_expires_at < now or not user.otp_code:
        raise HTTPException(status_code=400, detail="Verification code has expired. Request a new one.")

    if (user.otp_attempts or 0) >= MAX_OTP_ATTEMPTS:
        _clear_otp_state(user)
        db.commit()
        raise HTTPException(status_code=400, detail="Too many invalid attempts. Verification code invalidated.")

    if verify_otp_hash(user.email, otp_input, user.otp_code):
        return

    current_attempts = (user.otp_attempts or 0) + 1
    user.otp_attempts = current_attempts

    if current_attempts >= MAX_OTP_ATTEMPTS:
        _clear_otp_state(user)
        db.commit()
        raise HTTPException(status_code=400, detail="Too many invalid attempts. Verification code invalidated.")

    db.commit()
    remaining = MAX_OTP_ATTEMPTS - current_attempts
    raise HTTPException(
        status_code=400,
        detail=f"Invalid or expired OTP. {remaining} attempt(s) remaining.",
    )
