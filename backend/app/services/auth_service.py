"""
Authentication and Role-Based Access Control (RBAC) service for KRONOS.

Features:
- Password hashing via bcrypt
- JWT token issuance and verification
- Roles: admin, analyst, viewer with hierarchical permission inheritance:
  admin > analyst > viewer
- require_role dependency generator
- Account lockout check
- Optional user dependency for permissive endpoints
"""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.user import AuditLogEntry, User, get_db, is_lab_enabled

settings = get_settings()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)

# Role hierarchy levels: higher number = greater privilege
ROLE_HIERARCHY = {
    "viewer": 1,
    "analyst": 2,
    "admin": 3,
}


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta if expires_delta else timedelta(minutes=settings.jwt_expire_minutes)
    )
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return encoded_jwt


def generate_otp() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(6))


def hash_otp(email: str, otp: str) -> str:
    """Compute keyed HMAC-SHA256 digest of a 6-digit OTP so plaintext OTPs are never persisted."""
    key = settings.jwt_secret_key.encode("utf-8")
    msg = f"{email.strip().lower()}:{otp.strip()}".encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def verify_otp_hash(email: str, otp_input: str, stored_value: str | None) -> bool:
    """Constant-time verification of an OTP code against its HMAC digest."""
    if not stored_value or not otp_input:
        return False
    expected = hash_otp(email, otp_input)
    return hmac.compare_digest(expected, stored_value.strip())


def record_audit_event(
    db: Session,
    action: str,
    category: str = "system",
    actor_email: str | None = None,
    actor_role: str | None = None,
    target_type: str | None = None,
    target_id: str | None = None,
    details: dict | None = None,
    ip_address: str | None = None,
) -> None:
    """Persist a structured security/operational audit record without failing the main flow."""
    import json

    try:
        entry = AuditLogEntry(
            actor_email=actor_email,
            actor_role=actor_role,
            action=action,
            category=category,
            target_type=target_type,
            target_id=str(target_id) if target_id is not None else None,
            details_json=json.dumps(details) if details else None,
            ip_address=ip_address,
        )
        db.add(entry)
    except Exception:
        pass


def get_user_from_token(token: str | None, db: Session) -> User | None:
    """Decode and validate a JWT Bearer token, returning active unlocked User or None."""
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        email: str | None = payload.get("sub")
        if not email:
            return None
    except JWTError:
        return None

    user = db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()
    if user is None:
        return None
    if user.locked_until and user.locked_until > datetime.now(timezone.utc).replace(tzinfo=None):
        return None
    return user


def get_current_user(
    token: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Retrieve the authenticated user from the Bearer JWT token."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()
    if user is None:
        raise credentials_exception

    # Check account lockout
    if user.locked_until and user.locked_until > datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is temporarily locked due to multiple failed login attempts. Try again later.",
        )

    return user


def get_optional_current_user(
    token: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    """Return the authenticated user if valid token is provided, otherwise None."""
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        email = payload.get("sub")
        if email:
            return db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()
    except Exception:
        pass
    return None


def require_role(min_role: str) -> Callable[[User], User]:
    """
    Dependency factory that enforces minimum role privilege.
    Example: Depends(require_role("analyst")) allows analyst and admin.
    """
    min_level = ROLE_HIERARCHY.get(min_role.lower(), 1)

    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        user_role = getattr(current_user, "role", "analyst") or "analyst"
        user_level = ROLE_HIERARCHY.get(user_role.lower(), 1)

        if user_level < min_level:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: Requires '{min_role}' role or higher (current role: '{user_role}').",
            )
        return current_user

    return role_checker


def require_lab_access(
    current_user: User = Depends(require_role("analyst")),
    db: Session = Depends(get_db),
) -> User:
    """Enforce both role authorization (analyst/admin) and admin lab_enabled policy."""
    if not is_lab_enabled(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Research Laboratory & Developer Tools are disabled by administrator policy. "
            "An administrator can enable them under Settings → Administration.",
        )
    return current_user
