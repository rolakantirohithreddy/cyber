"""
app/routers/system.py

System information and per-user settings endpoints.
"""

import json
import logging
import os
import platform
import shutil
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.user import (
    AgentExecutionTrace,
    AuditLogEntry,
    IncidentRecord,
    MitigationAction,
    NotificationRecord,
    User,
    get_db,
    is_lab_enabled,
    set_lab_enabled,
)
from app.services.auth_service import get_current_user, record_audit_event, require_role

logger = logging.getLogger("kronos")

router = APIRouter(tags=["system"])

_MODEL_DIR = Path(__file__).resolve().parent.parent / "services" / "ml_model"
_KB_PATH = Path(__file__).resolve().parent.parent / "data" / "knowledge_base.json"
_PROCESS_STARTED_AT = time.monotonic()

_FEATURE_METADATA: dict[str, tuple[str, str]] = {
    "Header_Length": ("Header", "Aggregate IP/transport header byte length"),
    "Protocol Type": ("Transport", "Numeric IANA IP protocol number (e.g. 6=TCP, 17=UDP, 1=ICMP)"),
    "Time_To_Live": ("Network", "IP Time-To-Live (TTL) field value"),
    "Rate": ("Flow Rate", "Packets per second transmitted in flow window"),
    "fin_flag_number": ("TCP Flags", "Proportion/indicator of TCP FIN flags in flow"),
    "syn_flag_number": ("TCP Flags", "Proportion/indicator of TCP SYN flags in flow"),
    "rst_flag_number": ("TCP Flags", "Proportion/indicator of TCP RST flags in flow"),
    "psh_flag_number": ("TCP Flags", "Proportion/indicator of TCP PSH flags in flow"),
    "ack_flag_number": ("TCP Flags", "Proportion/indicator of TCP ACK flags in flow"),
    "ece_flag_number": ("TCP Flags", "Proportion/indicator of TCP ECE flags in flow"),
    "cwr_flag_number": ("TCP Flags", "Proportion/indicator of TCP CWR flags in flow"),
    "ack_count": ("Counters", "Count of ACK packets observed in flow window"),
    "syn_count": ("Counters", "Count of SYN packets observed in flow window"),
    "fin_count": ("Counters", "Count of FIN packets observed in flow window"),
    "rst_count": ("Counters", "Count of RST packets observed in flow window"),
    "HTTP": ("Application", "HTTP protocol indicator"),
    "HTTPS": ("Application", "TLS / HTTPS protocol indicator"),
    "DNS": ("Application", "DNS protocol indicator"),
    "Telnet": ("Application", "Telnet protocol indicator"),
    "SMTP": ("Application", "SMTP mail protocol indicator"),
    "SSH": ("Application", "SSH remote shell protocol indicator"),
    "IRC": ("Application", "IRC command channel indicator"),
    "TCP": ("Transport", "TCP transport indicator"),
    "UDP": ("Transport", "UDP transport indicator"),
    "DHCP": ("Network", "DHCP address allocation indicator"),
    "ARP": ("Link Layer", "ARP resolution protocol indicator"),
    "ICMP": ("Network", "ICMP control/echo protocol indicator"),
    "IGMP": ("Network", "IGMP multicast protocol indicator"),
    "IPv": ("Network", "IPv4/IP encapsulation indicator"),
    "LLC": ("Link Layer", "IEEE 802.2 LLC framing indicator"),
    "Tot sum": ("Payload Stats", "Total cumulative bytes across flow packets"),
    "Min": ("Payload Stats", "Minimum packet length (bytes)"),
    "Max": ("Payload Stats", "Maximum packet length (bytes)"),
    "AVG": ("Payload Stats", "Mean packet length (bytes)"),
    "Std": ("Payload Stats", "Standard deviation of packet lengths"),
    "Tot size": ("Payload Stats", "Total flow packet size metric"),
    "IAT": ("Timing", "Mean Inter-Arrival Time between consecutive packets"),
    "Number": ("Volume", "Packet count aggregated inside flow window"),
    "Variance": ("Payload Stats", "Variance of packet lengths across flow"),
}


# ── GET /system/model-info ─────────────────────────────────────────────────────


@router.get("/system/model-info")
def model_info(current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Return key facts about the deployed XGBoost model artifacts."""
    # Feature count
    feature_columns_path = _MODEL_DIR / "feature_columns.json"
    try:
        with open(feature_columns_path, encoding="utf-8") as f:
            features: list[str] = json.load(f)
        n_features = len(features)
    except Exception:
        n_features = 0
        features = []

    # Hyperparams
    hyperparams: dict[str, Any] = {}
    hp_path = _MODEL_DIR / "best_hyperparams.json"
    if hp_path.exists():
        try:
            with open(hp_path, encoding="utf-8") as f:
                hyperparams = json.load(f)
        except Exception:
            pass

    # Derive model version/timestamp from artifact filename
    model_timestamp = "unknown"
    model_version = "unknown"
    for p in _MODEL_DIR.glob("stage1_binary_*.json"):
        # e.g. stage1_binary_20260927_184325.json
        parts = p.stem.split("_")
        if len(parts) >= 4:
            model_timestamp = f"{parts[2]}_{parts[3]}"
            model_version = f"XGBoost-2stage-{model_timestamp}"
        break

    # Label mappings
    label_mapping: dict[str, Any] = {}
    lm_path = _MODEL_DIR / "stage2_label_mapping.json"
    if lm_path.exists():
        try:
            with open(lm_path, encoding="utf-8") as f:
                label_mapping = json.load(f)
        except Exception:
            pass

    # Training baseline stats from loaded scaler (without blocking or fabricating)
    means: dict[str, float] = {}
    stds: dict[str, float] = {}
    try:
        from app.services.ml_model import inference
        mgr = inference.get_model_manager()
        if mgr and getattr(mgr, "scaler", None) is not None and hasattr(mgr.scaler, "mean_"):
            means = {col: round(float(m), 6) for col, m in zip(mgr.feature_columns, mgr.scaler.mean_)}
            stds = {col: round(float(s), 6) for col, s in zip(mgr.feature_columns, mgr.scaler.scale_)}
    except Exception:
        pass

    feature_schema = [
        {
            "index": idx + 1,
            "name": col,
            "category": _FEATURE_METADATA.get(col, ("Flow Feature", "Extracted CICIoT2023 network flow feature"))[0],
            "description": _FEATURE_METADATA.get(col, ("Flow Feature", "Extracted CICIoT2023 network flow feature"))[1],
            "training_mean": means.get(col),
            "training_std": stds.get(col),
        }
        for idx, col in enumerate(features)
    ]

    return {
        "model_version": model_version,
        "model_timestamp": model_timestamp,
        "n_features": n_features,
        "features": features,
        "feature_schema": feature_schema,
        "stage1_hyperparams": hyperparams.get("stage1", {}),
        "stage2_hyperparams": hyperparams.get("stage2", {}),
        "attack_classes": list(label_mapping.values()),
        "n_attack_classes": len(label_mapping),
        "dataset": "CICIoT2023",
        "architecture": "Two-stage XGBoost (binary → multiclass) with Platt calibration and TreeSHAP explainability",
    }


@router.get("/system/knowledge")
def threat_knowledge_base(
    category: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return the verified MITRE ATT&CK / NIST / CISA threat intelligence knowledge base."""
    entries: list[dict[str, Any]] = []
    if _KB_PATH.exists():
        try:
            with open(_KB_PATH, encoding="utf-8") as f:
                raw = json.load(f)
            if isinstance(raw, list):
                entries = raw
        except Exception as exc:
            logger.error("Failed reading knowledge_base.json: %s", exc)

    categories = sorted({str(e.get("category", "General")) for e in entries if e.get("category")})
    if category and category.lower() != "all":
        entries = [e for e in entries if str(e.get("category", "")).lower() == category.lower()]

    return {
        "entries": entries,
        "total": len(entries),
        "categories": categories,
    }


def _read_host_metrics() -> dict[str, Any]:
    """Collect real OS CPU, memory, and disk telemetry without fabricated fallbacks."""
    cpu_percent: float | None = None
    mem_used_mb: float | None = None
    mem_total_mb: float | None = None
    mem_percent: float | None = None

    try:
        import psutil  # type: ignore
        cpu_percent = round(float(psutil.cpu_percent(interval=0.05)), 1)
        vm = psutil.virtual_memory()
        mem_used_mb = round(vm.used / (1024 * 1024), 1)
        mem_total_mb = round(vm.total / (1024 * 1024), 1)
        mem_percent = round(float(vm.percent), 1)
    except Exception:
        # Windows ctypes fallback for real physical memory if psutil is absent
        if platform.system() == "Windows":
            try:
                import ctypes

                class MEMORYSTATUSEX(ctypes.Structure):
                    _fields_ = [
                        ("dwLength", ctypes.c_ulong),
                        ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong),
                        ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong),
                        ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong),
                        ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
                    ]

                stat = MEMORYSTATUSEX()
                stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
                if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                    mem_total_mb = round(stat.ullTotalPhys / (1024 * 1024), 1)
                    mem_avail_mb = round(stat.ullAvailPhys / (1024 * 1024), 1)
                    mem_used_mb = round(mem_total_mb - mem_avail_mb, 1)
                    mem_percent = round(float(stat.dwMemoryLoad), 1)
            except Exception:
                pass

    disk_used_gb: float | None = None
    disk_total_gb: float | None = None
    disk_free_gb: float | None = None
    disk_percent: float | None = None
    try:
        usage = shutil.disk_usage(Path(__file__).resolve().parents[2])
        disk_total_gb = round(usage.total / (1024 ** 3), 2)
        disk_used_gb = round(usage.used / (1024 ** 3), 2)
        disk_free_gb = round(usage.free / (1024 ** 3), 2)
        disk_percent = round((usage.used / usage.total) * 100.0, 1) if usage.total else None
    except Exception:
        pass

    return {
        "hostname": platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "python_version": platform.python_version(),
        "cpu_cores": os.cpu_count(),
        "cpu_percent": cpu_percent,
        "memory_used_mb": mem_used_mb,
        "memory_total_mb": mem_total_mb,
        "memory_percent": mem_percent,
        "disk_used_gb": disk_used_gb,
        "disk_total_gb": disk_total_gb,
        "disk_free_gb": disk_free_gb,
        "disk_percent": disk_percent,
        "uptime_seconds": round(time.monotonic() - _PROCESS_STARTED_AT, 1),
    }


@router.get("/system/vitals")
def system_vitals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return real host vitals, subsystem readiness, capture driver telemetry, and DB statistics."""
    from app.services.flow_extractor import check_capture_driver
    from app.services.ml_model import inference
    from app.services.intelligence.llm_provider import get_llm_provider
    from app.routers.monitoring import get_monitoring_status_snapshot

    host = _read_host_metrics()
    capture = check_capture_driver()
    capture["driver_available"] = bool(capture.get("npcap_available"))
    capture["available"] = bool(capture.get("npcap_available"))

    mgr = inference.get_model_manager()
    ml_status = {
        "ready": bool(getattr(mgr, "is_ready", False)),
        "model_version": getattr(mgr, "model_version", "unknown"),
        "features_count": len(getattr(mgr, "feature_columns", [])),
        "stage2_classes_count": len(getattr(mgr, "stage2_label_mapping", {})),
        "warmup_latency_ms": getattr(mgr, "warmup_latency_ms", None),
        "error": getattr(mgr, "_initialization_error", None),
    }
    mon_status = get_monitoring_status_snapshot()
    llm_status = get_llm_provider().get_status()

    db_counts = {
        "incidents": db.query(func.count(IncidentRecord.id)).scalar() or 0,
        "traces": db.query(func.count(AgentExecutionTrace.id)).scalar() or 0,
        "mitigations": db.query(func.count(MitigationAction.id)).scalar() or 0,
        "audit_logs": db.query(func.count(AuditLogEntry.id)).scalar() or 0,
        "users": db.query(func.count(User.id)).scalar() or 0,
    }
    avg_latency_row = db.query(func.avg(IncidentRecord.pipeline_latency_ms)).scalar()

    return {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "host": host,
        "capture_driver": capture,
        "monitoring": mon_status,
        "ml_engine": ml_status,
        "llm_provider": llm_status,
        "database": {
            "status": "connected",
            "counts": db_counts,
            "avg_pipeline_latency_ms": round(float(avg_latency_row), 2) if avg_latency_row is not None else None,
        },
        "viewer_role": current_user.role,
    }


@router.get("/system/logs")
def get_system_audit_logs(
    category: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Return persistent audit trail events across auth, mitigation, incidents, and lab."""
    q = db.query(AuditLogEntry).order_by(AuditLogEntry.timestamp.desc(), AuditLogEntry.id.desc())
    if category and category.lower() != "all":
        q = q.filter(AuditLogEntry.category == category.lower())
    rows = q.limit(limit).all()
    out = []
    for row in rows:
        details = None
        if row.details_json:
            try:
                details = json.loads(row.details_json)
            except Exception:
                details = {"raw": row.details_json}
        out.append({
            "id": row.id,
            "timestamp": row.timestamp.isoformat() if row.timestamp else None,
            "actor_email": row.actor_email,
            "actor_role": row.actor_role,
            "action": row.action,
            "category": row.category,
            "target_type": row.target_type,
            "target_id": row.target_id,
            "details": details,
            "ip_address": row.ip_address,
        })
    return out


@router.get("/notifications")
def list_notifications(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    rows = (
        db.query(NotificationRecord)
        .filter((NotificationRecord.user_id.is_(None)) | (NotificationRecord.user_id == current_user.id))
        .order_by(NotificationRecord.created_at.desc(), NotificationRecord.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "severity": n.severity,
            "category": n.category,
            "incident_id": n.incident_id,
            "is_read": bool(n.is_read),
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in rows
    ]


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    row = db.query(NotificationRecord).filter(NotificationRecord.id == notification_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Notification not found.")
    row.is_read = True
    db.commit()
    return {"id": row.id, "is_read": True}


@router.patch("/notifications/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    db.query(NotificationRecord).filter(
        (NotificationRecord.user_id.is_(None)) | (NotificationRecord.user_id == current_user.id),
        NotificationRecord.is_read.is_(False),
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"updated": True}


# ── GET /user/settings ─────────────────────────────────────────────────────────


class UserSettings(BaseModel):
    email_alerts_critical: bool
    flow_window_seconds: int
    risk_threshold: str


@router.get("/user/settings", response_model=UserSettings)
def get_user_settings(current_user: User = Depends(get_current_user)) -> UserSettings:
    """Return the current user's monitoring and notification settings."""
    return UserSettings(
        email_alerts_critical=bool(current_user.email_alerts_critical),
        flow_window_seconds=current_user.flow_window_seconds or 5,
        risk_threshold=current_user.risk_threshold or "Medium",
    )


# ── POST /user/settings ────────────────────────────────────────────────────────


class UpdateUserSettingsRequest(BaseModel):
    email_alerts_critical: bool | None = None
    flow_window_seconds: int | None = None
    risk_threshold: str | None = None


@router.post("/user/settings", response_model=UserSettings)
def update_user_settings(
    payload: UpdateUserSettingsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserSettings:
    """Update the authenticated user's monitoring and notification settings."""
    if payload.email_alerts_critical is not None:
        current_user.email_alerts_critical = payload.email_alerts_critical
    if payload.flow_window_seconds is not None:
        if not (1 <= payload.flow_window_seconds <= 120):
            raise HTTPException(status_code=400, detail="flow_window_seconds must be between 1 and 120.")
        current_user.flow_window_seconds = payload.flow_window_seconds
    if payload.risk_threshold is not None:
        if payload.risk_threshold not in ("Medium", "High", "Critical"):
            raise HTTPException(status_code=400, detail="risk_threshold must be 'Medium', 'High', or 'Critical'.")
        current_user.risk_threshold = payload.risk_threshold
    db.commit()
    db.refresh(current_user)
    return UserSettings(
        email_alerts_critical=bool(current_user.email_alerts_critical),
        flow_window_seconds=current_user.flow_window_seconds or 5,
        risk_threshold=current_user.risk_threshold or "Medium",
    )


# ── GET / PATCH /system/settings (Admin Only) & Lab Availability ──────────────


class GlobalSystemSettings(BaseModel):
    host_mitigation_enabled: bool
    lab_enabled: bool
    default_cooldown_seconds: int
    max_pcap_size_mb: int
    environment_role: str


class UpdateGlobalSystemSettingsRequest(BaseModel):
    lab_enabled: bool


@router.get("/system/lab-availability")
def get_lab_availability(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return whether Research / Developer Lab tools are enabled and permitted for this user."""
    enabled = is_lab_enabled(db)
    role = (getattr(current_user, "role", "viewer") or "viewer").lower()
    return {
        "lab_enabled": enabled,
        "role": role,
        "authorized": bool(enabled and role in ("admin", "analyst")),
    }


@router.get("/system/settings", response_model=GlobalSystemSettings)
def get_global_settings(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_role("admin")),
) -> GlobalSystemSettings:
    """Return administrative system configurations (Admin only)."""
    from app.services.mitigation.host_firewall import is_host_mitigation_enabled

    return GlobalSystemSettings(
        host_mitigation_enabled=is_host_mitigation_enabled(),
        lab_enabled=is_lab_enabled(db),
        default_cooldown_seconds=30,
        max_pcap_size_mb=50,
        environment_role=admin_user.role,
    )


@router.patch("/system/settings", response_model=GlobalSystemSettings)
def update_global_settings(
    payload: UpdateGlobalSystemSettingsRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_role("admin")),
) -> GlobalSystemSettings:
    """Update administrator-controlled system settings such as Research Lab availability."""
    from app.services.mitigation.host_firewall import is_host_mitigation_enabled

    set_lab_enabled(db, payload.lab_enabled, actor_email=admin_user.email)
    record_audit_event(
        db,
        action="lab_availability_updated",
        category="system",
        actor_email=admin_user.email,
        actor_role=admin_user.role,
        target_type="system_config",
        target_id="lab_enabled",
        details={"lab_enabled": payload.lab_enabled},
    )
    db.commit()

    if not payload.lab_enabled:
        try:
            from app.simulation.lab_runner import get_lab_process_manager
            from app.simulation.dataset_replay import get_replay_engine

            mgr = get_lab_process_manager()
            mgr.stop_security_test()
            mgr.stop_device_simulator()
            get_replay_engine().stop_replay()
        except Exception:
            pass

    return GlobalSystemSettings(
        host_mitigation_enabled=is_host_mitigation_enabled(),
        lab_enabled=is_lab_enabled(db),
        default_cooldown_seconds=30,
        max_pcap_size_mb=50,
        environment_role=admin_user.role,
    )
