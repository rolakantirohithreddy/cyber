"""Structured application logging for request and response events."""

from contextvars import ContextVar, Token
import json
import logging
from logging.handlers import RotatingFileHandler
from typing import Any

from app.config import Settings

LOGGER_NAME = "kronos"
if logging.getLogger(LOGGER_NAME).level == logging.NOTSET:
    logging.getLogger(LOGGER_NAME).setLevel(logging.INFO)

_request_id_ctx: ContextVar[str | None] = ContextVar("kronos_request_id", default=None)
_endpoint_ctx: ContextVar[str | None] = ContextVar("kronos_endpoint", default=None)


def set_request_context(request_id: str | None, endpoint: str | None = None) -> tuple[Token, Token]:
    """Bind request correlation metadata to the current async/thread execution context."""
    return _request_id_ctx.set(request_id), _endpoint_ctx.set(endpoint)


def reset_request_context(tokens: tuple[Token, Token]) -> None:
    """Restore previous request correlation context tokens."""
    req_tok, ep_tok = tokens
    _request_id_ctx.reset(req_tok)
    _endpoint_ctx.reset(ep_tok)


def get_current_request_id() -> str | None:
    """Return the active HTTP request correlation ID if inside a request context."""
    return _request_id_ctx.get()


class StructuredFormatter(logging.Formatter):
    """Format log records as JSON with stable request metadata fields."""

    def format(self, record: logging.LogRecord) -> str:
        """Serialize a log record and its request context as JSON."""
        payload = {
            "timestamp": self.formatTime(record, datefmt="%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "request_id": getattr(record, "request_id", None) or _request_id_ctx.get(),
            "endpoint": getattr(record, "endpoint", None) or _endpoint_ctx.get(),
            "latency_ms": getattr(record, "latency_ms", None),
            "status": getattr(record, "status", None),
            "message": record.getMessage(),
        }
        for opt_key in (
            "event",
            "operation",
            "recipient_masked",
            "provider",
            "delivery_status",
            "message_id",
            "failure_reason",
        ):
            val = getattr(record, opt_key, None)
            if val is not None:
                payload[opt_key] = val
        return json.dumps(payload, ensure_ascii=True, default=str)


def configure_logging(settings: Settings) -> None:
    """Configure console and rotating-file handlers for the app logger."""
    logger = logging.getLogger(LOGGER_NAME)
    logger.setLevel(getattr(logging, settings.log_level.upper(), logging.INFO))
    logger.propagate = False

    for handler in logger.handlers[:]:
        logger.removeHandler(handler)
        handler.close()

    settings.log_file.parent.mkdir(parents=True, exist_ok=True)
    formatter = StructuredFormatter()
    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)
    file_handler = RotatingFileHandler(
        settings.log_file,
        maxBytes=5_000_000,
        backupCount=3,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)
    logger.addHandler(console_handler)
    logger.addHandler(file_handler)


def log_exchange(
    *,
    request_id: str,
    endpoint: str,
    request_data: dict[str, Any],
    response_data: dict[str, Any],
    latency_ms: float,
    status: int,
) -> None:
    """Log serialized request and response data with inference metadata."""
    logger = logging.getLogger(LOGGER_NAME)
    logger.info(
        "request=%s response=%s",
        json.dumps(request_data, ensure_ascii=True, default=str),
        json.dumps(response_data, ensure_ascii=True, default=str),
        extra={
            "request_id": request_id,
            "endpoint": endpoint,
            "latency_ms": latency_ms,
            "status": status,
        },
    )


def log_request(
    *,
    request_id: str,
    endpoint: str,
    latency_ms: float,
    status: int,
) -> None:
    """Log request completion metadata for every HTTP request."""
    logging.getLogger(LOGGER_NAME).info(
        "request completed",
        extra={
            "request_id": request_id,
            "endpoint": endpoint,
            "latency_ms": latency_ms,
            "status": status,
        },
    )