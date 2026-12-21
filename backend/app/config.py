"""Application settings loaded from environment variables."""

from functools import lru_cache
import logging
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_DEV_JWT_SECRET = "kronos-dev-secret-key-change-in-production"
_config_logger = logging.getLogger("kronos.config")


class Settings(BaseSettings):
    """Runtime configuration for the KRONOS backend."""

    app_name: str = "KRONOS"
    version: str = "0.1.0"
    env: str = "development"  # "development" | "production"
    debug: bool = False
    enable_api_docs: bool | None = None
    log_level: str = "INFO"
    log_file: Path = Path(__file__).resolve().parents[1] / "logs" / "app.log"
    knowledge_base_path: Path = (
        Path(__file__).resolve().parent / "data" / "knowledge_base.json"
    )
    model_dir: Path | None = None
    jwt_secret_key: str = _DEFAULT_DEV_JWT_SECRET
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60

    # ── Deployment / CORS / Proxy ────────────────────────────────────────────
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    internal_port: int = 8000
    trust_proxy_headers: bool = False

    # ── Cloud / Security Isolation Controls ──────────────────────────────────
    cloud_mode: bool = False
    enable_lan_discovery: bool | None = None
    enable_arp_redirect: bool | None = None
    allow_public_admin_register: bool | None = None
    lab_max_test_runtime_seconds: int = 120
    lab_max_device_runtime_seconds: int = 1800

    # ── Gmail SMTP (primary email provider) ──────────────────────────────────
    smtp_username: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "SMTP_USERNAME", "KRONOS_SMTP_USERNAME",
            "GMAIL_USERNAME", "KRONOS_GMAIL_USERNAME",
        ),
    )
    smtp_password: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "SMTP_PASSWORD", "KRONOS_SMTP_PASSWORD",
            "GMAIL_APP_PASSWORD", "KRONOS_GMAIL_APP_PASSWORD",
        ),
    )
    smtp_from_email: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "SMTP_FROM_EMAIL", "KRONOS_SMTP_FROM_EMAIL",
            "GMAIL_FROM_EMAIL", "KRONOS_GMAIL_FROM_EMAIL",
        ),
    )
    # ── Resend (retained for backward compatibility — no longer required) ─────
    resend_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("RESEND_API_KEY", "KRONOS_RESEND_API_KEY"),
    )
    resend_from_email: str | None = Field(
        default=None,
        validation_alias=AliasChoices("RESEND_FROM_EMAIL", "KRONOS_RESEND_FROM_EMAIL"),
    )
    gemini_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("GEMINI_API_KEY", "KRONOS_GEMINI_API_KEY"),
    )

    model_config = SettingsConfigDict(
        env_prefix="KRONOS_",
        env_file=(Path(__file__).resolve().parents[1] / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        return self.env.strip().lower() == "production"

    @property
    def api_docs_enabled(self) -> bool:
        if self.enable_api_docs is not None:
            return bool(self.enable_api_docs)
        return not self.is_production

    @property
    def lan_discovery_enabled(self) -> bool:
        if self.enable_lan_discovery is not None:
            return bool(self.enable_lan_discovery)
        return not self.cloud_mode

    @property
    def arp_redirect_enabled(self) -> bool:
        if self.enable_arp_redirect is not None:
            return bool(self.enable_arp_redirect)
        return not self.cloud_mode

    @property
    def public_admin_register_allowed(self) -> bool:
        if self.allow_public_admin_register is not None:
            return bool(self.allow_public_admin_register)
        return not self.is_production

    def get_cors_origins(self) -> list[str]:
        """Parse allowed CORS origins, blocking wildcards in production."""
        parsed = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        if self.is_production:
            explicit = [o for o in parsed if o != "*"]
            if not explicit and self.frontend_url.strip():
                explicit = [self.frontend_url.strip().rstrip("/")]
            return explicit
        if "*" in parsed or not parsed:
            return ["*"]
        return parsed

    def validate_production_security(self) -> list[str]:
        """Fail fast on insecure defaults in production and return non-fatal warnings."""
        warnings: list[str] = []
        if not self.is_production:
            return warnings

        secret = (self.jwt_secret_key or "").strip()
        if len(secret) < 32 or secret in {
            _DEFAULT_DEV_JWT_SECRET,
            "replace-with-at-least-32-chars-of-cryptographically-random-secret",
            "change-this-to-a-random-secret-at-least-32-chars",
        }:
            raise RuntimeError(
                "Insecure KRONOS_JWT_SECRET_KEY in production. "
                "Generate a unique secret >= 32 characters before starting KRONOS."
            )

        if "*" in [o.strip() for o in self.cors_origins.split(",")]:
            warnings.append("Wildcard '*' in KRONOS_CORS_ORIGINS is ignored in production mode.")

        if not self.cloud_mode:
            warnings.append("KRONOS_CLOUD_MODE is false while KRONOS_ENV=production.")

        for msg in warnings:
            _config_logger.warning("Production config warning: %s", msg)
        return warnings


@lru_cache
def get_settings() -> Settings:
    """Return the cached application settings instance."""
    return Settings()
