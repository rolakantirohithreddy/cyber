"""
Health-check and system readiness diagnostic endpoints for KRONOS.

Provides:
- GET /health: Fast liveness check
- GET /health/ready: Comprehensive readiness diagnostics inspecting ML models,
  Npcap/packet capture driver, database connectivity, background workers, and resources.
"""

import os
import shutil
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter
from sqlalchemy import text

from app.config import get_settings
from app.models.schemas import HealthResponse
from app.models.user import SessionLocal
from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.flow_extractor import check_capture_driver
from app.services.intelligence.llm_provider import get_llm_provider
from app.services.ml_model import inference

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    """Report service status, current UTC time, and API version."""
    return HealthResponse(
        status="ok",
        timestamp=datetime.now(timezone.utc),
        version=get_settings().version,
    )


@router.get("/health/ready")
def readiness_check() -> dict[str, Any]:
    """
    Comprehensive readiness check verifying:
    - ML model readiness and artifact integrity
    - Npcap packet capture driver availability
    - Database connectivity
    - Background pipeline worker status
    - System memory and disk resources
    - LLM provider mode
    """
    now = datetime.now(timezone.utc)
    settings = get_settings()

    # 1. ML Model Manager status
    mgr = inference.get_model_manager()
    ml_status = {
        "ready": mgr.is_ready,
        "model_version": mgr.model_version,
        "features_count": len(mgr.feature_columns),
        "stage2_classes_count": len(mgr.stage2_label_mapping),
        "warmup_latency_ms": getattr(mgr, "warmup_latency_ms", 0.0),
        "error": getattr(mgr, "_initialization_error", None),
    }

    # 2. Capture Driver status
    driver_status = check_capture_driver()
    driver_status["driver_available"] = bool(driver_status.get("npcap_available"))
    driver_status["available"] = bool(driver_status.get("npcap_available"))

    # 3. Database connectivity
    db_connected = False
    db_error = None
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        db_connected = True
    except Exception as e:
        db_error = str(e)
    finally:
        db.close()

    # 4. Pipeline worker status
    pipeline = get_detection_pipeline()
    pipeline_stats = pipeline.get_stats()

    # 5. LLM intelligence status
    llm_info = get_llm_provider().get_status()

    # 6. System resource metrics
    import psutil
    mem = psutil.virtual_memory()
    disk = shutil.disk_usage(os.getcwd())

    resources = {
        "memory_total_mb": round(mem.total / (1024 * 1024), 1),
        "memory_available_mb": round(mem.available / (1024 * 1024), 1),
        "memory_percent_used": mem.percent,
        "disk_free_gb": round(disk.free / (1024 * 1024 * 1024), 2),
        "cpu_count": psutil.cpu_count(logical=True),
    }

    is_ready = bool(mgr.is_ready and db_connected)

    return {
        "status": "ready" if is_ready else "degraded",
        "timestamp": now.isoformat(),
        "version": settings.version,
        "ml_engine": ml_status,
        "capture_driver": driver_status,
        "database": {
            "connected": db_connected,
            "engine": "sqlite",
            "error": db_error,
        },
        "detection_pipeline": pipeline_stats,
        "llm_provider": llm_info,
        "system_resources": resources,
    }
