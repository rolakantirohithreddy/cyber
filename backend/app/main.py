"""FastAPI application entrypoint for the KRONOS backend."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
import time

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

import logging

from app.config import get_settings
from app.middleware.logging_middleware import RequestLoggingMiddleware
from app.routers import assistant, auth, devices, events, health, incident, monitoring, predict, reports, simulation, system, testing, traffic
from app.services.logger_service import LOGGER_NAME, configure_logging, log_exchange
from app.models.user import init_db
from fastapi.middleware.cors import CORSMiddleware

from app.services.ml_model.model_manager import FeatureValidationError

settings = get_settings()


from app.services import arp_redirect_service


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    """Initialize application logging for the lifetime of the API process."""
    configure_logging(settings)
    settings.validate_production_security()
    init_db()
    _startup_logger = logging.getLogger(LOGGER_NAME)
    if settings.smtp_username and settings.smtp_password:
        _startup_logger.info(
            "Gmail SMTP email provider configured for sender '%s'. "
            "OTP and alert emails will be delivered via smtp.gmail.com:587 (STARTTLS).",
            settings.smtp_from_email or settings.smtp_username,
        )
    else:
        _startup_logger.warning(
            "Gmail SMTP is not configured (KRONOS_SMTP_USERNAME / KRONOS_SMTP_PASSWORD missing). "
            "OTP registration and password-reset emails will fail with HTTP 503. "
            "Set credentials in backend/.env, or use scripts/reset_password_local.py for local account recovery."
        )
    _startup_logger.info(
        "KRONOS %s started (env=%s, cloud_mode=%s, api_docs=%s)",
        settings.version,
        settings.env,
        settings.cloud_mode,
        settings.api_docs_enabled,
    )
    yield
    # Shutdown: restore ARP tables and stop background simulation/pipeline workers
    arp_redirect_service.stop_all_redirects()
    try:
        from app.simulation.lab_runner import get_lab_process_manager
        mgr = get_lab_process_manager()
        mgr.stop_security_test()
        mgr.stop_device_simulator()
    except Exception:
        pass
    try:
        from app.simulation.dataset_replay import DatasetReplayEngine
        if DatasetReplayEngine._instance is not None:
            DatasetReplayEngine._instance.stop_replay()
    except Exception:
        pass
    try:
        from app.simulation.virtual_devices import VirtualLabManager
        if VirtualLabManager._instance is not None:
            VirtualLabManager._instance.stop_lab()
    except Exception:
        pass
    try:
        from app.services.detection.pipeline_service import get_detection_pipeline
        get_detection_pipeline().shutdown()
    except Exception:
        pass


app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    debug=settings.debug and not settings.is_production,
    docs_url="/docs" if settings.api_docs_enabled else None,
    redoc_url="/redoc" if settings.api_docs_enabled else None,
    openapi_url="/openapi.json" if settings.api_docs_enabled else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RequestLoggingMiddleware)
app.include_router(health.router)
app.include_router(predict.router)
app.include_router(incident.router)
app.include_router(events.router)
app.include_router(monitoring.router)
app.include_router(system.router)
app.include_router(testing.router)
app.include_router(auth.router)
app.include_router(devices.router)
app.include_router(assistant.router)
app.include_router(reports.router)
app.include_router(traffic.router)
app.include_router(simulation.router)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
    exception: RequestValidationError,
) -> JSONResponse:
    """Return a short 422 message for malformed request data."""
    messages = []
    for error in exception.errors():
        location = ".".join(
            str(part) for part in error.get("loc", ()) if part != "body"
        )
        field = location or "request body"
        messages.append(f"{field}: {error['msg']}")
    detail = "; ".join(messages) or "Request data is invalid."
    request_body = exception.body
    request_data = (
        request_body if isinstance(request_body, dict) else {"body": request_body}
    )
    started_at = getattr(request.state, "started_at", time.perf_counter())
    log_exchange(
        request_id=getattr(request.state, "request_id", "unknown"),
        endpoint=request.url.path,
        request_data=request_data,
        response_data={"detail": detail},
        latency_ms=round((time.perf_counter() - started_at) * 1000, 2),
        status=422,
    )
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(FeatureValidationError)
async def feature_validation_exception_handler(
    request: Request,
    exception: FeatureValidationError,
) -> JSONResponse:
    """Return a clean 422 JSON response for ML feature schema validation errors."""
    detail = str(exception)
    started_at = getattr(request.state, "started_at", time.perf_counter())
    log_exchange(
        request_id=getattr(request.state, "request_id", "unknown"),
        endpoint=request.url.path,
        request_data={},
        response_data={"detail": detail},
        latency_ms=round((time.perf_counter() - started_at) * 1000, 2),
        status=422,
    )
    return JSONResponse(status_code=422, content={"detail": detail})
