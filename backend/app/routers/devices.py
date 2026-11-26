"""app/routers/devices.py

Device discovery + multi-signal fingerprinting + pinned/trusted device registry.
"""

from datetime import datetime, timezone
import logging
import secrets
import string
import threading
import time
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.models.user import TrustedDevice, User, get_db
from app.services import discovery_service
from app.services.auth_service import (
    get_current_user,
    get_optional_current_user,
    record_audit_event,
    require_role,
)
from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.events import publish_event

logger = logging.getLogger("kronos.devices")

router = APIRouter(prefix="/devices", tags=["devices"])


class PinDeviceRequest(BaseModel):
    ip: str
    mac: str
    device_type: str
    nickname: str | None = None


@router.get("", response_model=list[dict[str, Any]])
@router.get("/", response_model=list[dict[str, Any]])
def list_devices(
    refresh: bool = Query(False, description="Force fresh scan bypassing cache"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """
    Discover and fingerprint devices on the local network.

    Returns the combined list of discovered devices with multi-signal classification
    merged with the pinned trusted device registry.
    (ip, mac, vendor, device_type, confidence, matched_signals, hostname, is_gateway, is_pinned).

    Results are cached for ~30 seconds. Pass ?refresh=true for a fresh scan.
    """
    try:
        return discovery_service.discover_devices(force_refresh=refresh, db=db)
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/pin")
def pin_device(
    payload: PinDeviceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """
    Pin/trust a device with a confirmed user-specified device type and nickname.

    Once pinned, this device's type is considered confirmed and will never be
    re-classified as 'Unknown', even if a future live scan's probe fails or times out.
    """
    clean_mac = payload.mac.strip().upper()
    clean_ip = payload.ip.strip()
    clean_type = payload.device_type.strip()
    nickname = payload.nickname.strip() if payload.nickname else None

    if not clean_mac or clean_mac == "UNRESOLVED":
        clean_mac = f"IP-{clean_ip}"

    # Search existing pinned device by MAC first, then by IP
    existing = db.query(TrustedDevice).filter(TrustedDevice.mac == clean_mac).first()
    if not existing and clean_ip:
        existing = db.query(TrustedDevice).filter(TrustedDevice.ip == clean_ip).first()

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if existing:
        existing.device_type = clean_type
        existing.nickname = nickname
        existing.ip = clean_ip
        existing.last_seen_ip = clean_ip
        existing.pinned_at = now
        db.commit()
        db.refresh(existing)
        record = existing
        logger.info("Updated pinned device MAC=%s IP=%s type=%s", clean_mac, clean_ip, clean_type)
    else:
        record = TrustedDevice(
            ip=clean_ip,
            mac=clean_mac,
            device_type=clean_type,
            nickname=nickname,
            pinned_at=now,
            last_seen_ip=clean_ip,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        logger.info("Created new pinned device MAC=%s IP=%s type=%s", clean_mac, clean_ip, clean_type)

    discovery_service.invalidate_cache()

    return {
        "status": "pinned",
        "device": {
            "id": record.id,
            "ip": record.ip,
            "mac": record.mac,
            "device_type": record.device_type,
            "nickname": record.nickname,
            "pinned_at": record.pinned_at.isoformat() if record.pinned_at else None,
            "last_seen_ip": record.last_seen_ip,
        },
    }


@router.get("/trusted")
def list_trusted_devices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Return all pinned/trusted devices from the persistent registry."""
    records = db.query(TrustedDevice).order_by(TrustedDevice.pinned_at.desc()).all()
    return [
        {
            "id": r.id,
            "ip": r.ip,
            "mac": r.mac,
            "device_type": r.device_type,
            "nickname": r.nickname,
            "pinned_at": r.pinned_at.isoformat() if r.pinned_at else None,
            "last_seen_ip": r.last_seen_ip,
        }
        for r in records
    ]


def _unpin_device_impl(target: str, db: Session) -> dict[str, Any]:
    record = None
    if target.isdigit():
        record = db.query(TrustedDevice).filter(TrustedDevice.id == int(target)).first()
    if not record:
        record = db.query(TrustedDevice).filter(TrustedDevice.mac == target.upper()).first()
    if not record:
        record = db.query(TrustedDevice).filter(TrustedDevice.ip == target.strip()).first()

    if not record:
        raise HTTPException(status_code=404, detail=f"Trusted device '{target}' not found.")

    deleted_id = record.id
    deleted_ip = record.ip
    db.delete(record)
    db.commit()
    discovery_service.invalidate_cache()
    logger.info("Unpinned device id=%s", deleted_id)
    return {"status": "unpinned", "id": deleted_id, "ip": deleted_ip}


@router.delete("/trusted/{id}")
def unpin_device(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Unpin/remove a device from the trusted registry by numeric ID, MAC, or IP."""
    return _unpin_device_impl(id, db)


@router.delete("/pin/{target}")
def unpin_device_alias(
    target: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Compatibility alias for DELETE /devices/pin/{mac_or_ip}."""
    return _unpin_device_impl(target, db)


class UpdateTrustedDeviceRequest(BaseModel):
    device_type: str | None = None
    nickname: str | None = None
    ip: str | None = None


@router.patch("/trusted/{id}")
def update_trusted_device(
    id: str,
    payload: UpdateTrustedDeviceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Edit metadata (device_type, nickname, ip) on a pinned device."""
    record = None
    if id.isdigit():
        record = db.query(TrustedDevice).filter(TrustedDevice.id == int(id)).first()
    if not record:
        record = db.query(TrustedDevice).filter(TrustedDevice.mac == id.upper()).first()
    if not record:
        raise HTTPException(status_code=404, detail=f"Trusted device '{id}' not found.")

    if payload.device_type is not None and payload.device_type.strip():
        record.device_type = payload.device_type.strip()
    if payload.nickname is not None:
        record.nickname = payload.nickname.strip() or None
    if payload.ip is not None and payload.ip.strip():
        record.ip = payload.ip.strip()
        record.last_seen_ip = record.ip
    db.commit()
    db.refresh(record)
    discovery_service.invalidate_cache()
    return {
        "status": "updated",
        "device": {
            "id": record.id,
            "ip": record.ip,
            "mac": record.mac,
            "device_type": record.device_type,
            "nickname": record.nickname,
            "last_seen_ip": record.last_seen_ip,
        },
    }


# ── Remote IoT Device Pairing & Telemetry Ingestion ────────────────────────────

_pairing_lock = threading.Lock()
_MAX_PAIRING_CODES = 100
_MAX_ACTIVE_SESSIONS = 100
_SESSION_IDLE_TTL_SECONDS = 3600.0
_pairing_codes: dict[str, dict[str, Any]] = {}
_active_sessions: dict[str, dict[str, Any]] = {}


def _prune_stale_pairing_state_unlocked(now: float) -> None:
    """Purge expired pairing codes and idle remote sessions to keep memory bounded."""
    for c in [code for code, data in _pairing_codes.items() if data["expires_at"] < now]:
        del _pairing_codes[c]
    for tok in [
        token
        for token, sess in _active_sessions.items()
        if (now - float(sess.get("last_seen", now))) > _SESSION_IDLE_TTL_SECONDS
    ]:
        del _active_sessions[tok]


class CreatePairingRequest(BaseModel):
    label: str | None = "Remote IoT Station"
    expected_ip: str | None = None


class PairHandshakeRequest(BaseModel):
    pairing_code: str
    hostname: str | None = "remote-node"
    agent_version: str | None = "1.0.0"
    simulated_devices: list[dict[str, Any]] = []
    source_ip: str | None = None


class RemoteHeartbeatRequest(BaseModel):
    session_token: str
    devices: list[dict[str, Any]] | None = None


class RemoteTelemetryRequest(BaseModel):
    session_token: str
    device_id: str
    features: dict[str, Any]
    metadata: dict[str, Any] | None = None


@router.post("/pairing/create")
def create_pairing_code(
    payload: CreatePairingRequest,
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Generate a secure, time-bound pairing code for an external IoT station or remote lab."""
    from app.services.network_safety import is_forbidden_cloud_target

    expected_ip = payload.expected_ip.strip() if payload.expected_ip else None
    forbidden, reason = is_forbidden_cloud_target(expected_ip)
    if forbidden:
        raise HTTPException(status_code=403, detail=reason)

    suffix = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(4))
    code = f"KRN-{suffix}"
    now = time.time()
    expires_at = now + 900.0  # 15 minutes

    with _pairing_lock:
        _prune_stale_pairing_state_unlocked(now)
        if len(_pairing_codes) >= _MAX_PAIRING_CODES:
            oldest_code = min(_pairing_codes, key=lambda k: _pairing_codes[k]["created_at"])
            del _pairing_codes[oldest_code]

        _pairing_codes[code] = {
            "code": code,
            "label": payload.label or "Remote IoT Station",
            "expected_ip": expected_ip,
            "created_at": now,
            "expires_at": expires_at,
            "status": "pending",
            "session_token": None,
            "node_info": None,
        }

    return {
        "pairing_code": code,
        "expires_in_seconds": 900,
        "expected_ip": expected_ip,
        "status": "pending",
        "instructions": "Run the Remote IoT Lab agent on your external workstation and enter this pairing code + server URL to link devices.",
    }


@router.post("/pairing/{code}/revoke")
def revoke_pairing_code(
    code: str,
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Revoke a pending pairing code so it can no longer be redeemed."""
    clean_code = code.strip().upper()
    with _pairing_lock:
        data = _pairing_codes.get(clean_code)
        if not data:
            raise HTTPException(status_code=404, detail="Pairing code not found.")
        data["status"] = "revoked"
        data["expires_at"] = 0
    return {"code": clean_code, "status": "revoked"}


@router.get("/pairing/status/{code}")
def get_pairing_status(
    code: str,
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Check whether a remote device has completed pairing with the given code."""
    clean_code = code.strip().upper()
    now = time.time()

    with _pairing_lock:
        data = _pairing_codes.get(clean_code)
        if not data:
            raise HTTPException(status_code=404, detail="Pairing code not found or expired.")
        if data["expires_at"] < now and data["status"] == "pending":
            data["status"] = "expired"

        return {
            "code": clean_code,
            "status": data["status"],
            "label": data["label"],
            "node_info": data.get("node_info"),
            "expires_in_seconds": max(0, int(data["expires_at"] - now)),
        }


@router.post("/pairing/pair")
def pair_remote_agent(payload: PairHandshakeRequest) -> dict[str, Any]:
    """Called by Laptop B remote IoT agent to pair with this KRONOS server."""
    from app.services.network_safety import is_forbidden_cloud_target

    forbidden, reason = is_forbidden_cloud_target(payload.source_ip)
    if forbidden:
        raise HTTPException(status_code=403, detail=reason)

    clean_code = payload.pairing_code.strip().upper()
    now = time.time()

    with _pairing_lock:
        _prune_stale_pairing_state_unlocked(now)
        data = _pairing_codes.get(clean_code)
        if not data:
            raise HTTPException(status_code=404, detail="Invalid pairing code.")
        if data["status"] == "revoked":
            raise HTTPException(status_code=400, detail="Pairing code has been revoked.")
        if data["expires_at"] < now:
            data["status"] = "expired"
            raise HTTPException(status_code=400, detail="Pairing code has expired. Generate a new code.")
        if data.get("expected_ip") and payload.source_ip and payload.source_ip.strip() != data["expected_ip"]:
            raise HTTPException(status_code=403, detail=f"Host IP mismatch (expected {data['expected_ip']}).")
        if data["status"] == "paired":
            token = data["session_token"]
        else:
            if len(_active_sessions) >= _MAX_ACTIVE_SESSIONS:
                oldest_tok = min(_active_sessions, key=lambda k: _active_sessions[k]["last_seen"])
                del _active_sessions[oldest_tok]
            token = str(uuid4())
            data["status"] = "paired"
            data["session_token"] = token
            data["node_info"] = {
                "hostname": payload.hostname,
                "agent_version": payload.agent_version,
                "paired_at": datetime.now(timezone.utc).isoformat(),
                "device_count": len(payload.simulated_devices),
                "devices": payload.simulated_devices,
            }

            _active_sessions[token] = {
                "token": token,
                "pairing_code": clean_code,
                "hostname": payload.hostname,
                "source_ip": payload.source_ip or data.get("expected_ip"),
                "last_seen": now,
                "monitoring_enabled": True,
                "devices": payload.simulated_devices,
            }

    # Broadcast real-time SSE event to notify analyst UI
    publish_event("system", {
        "action": "remote_iot_paired",
        "code": clean_code,
        "hostname": payload.hostname,
        "device_count": len(payload.simulated_devices),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })

    logger.info("Successfully paired remote IoT node '%s' with code %s", payload.hostname, clean_code)

    return {
        "status": "paired",
        "session_token": token,
        "server_time": datetime.now(timezone.utc).isoformat(),
        "heartbeat_interval_seconds": 10,
        "message": f"Successfully paired with KRONOS Command Center. Node '{payload.hostname}' authorized.",
    }


@router.post("/remote/telemetry")
def ingest_remote_telemetry(payload: RemoteTelemetryRequest) -> dict[str, Any]:
    """Ingest network flow telemetry streamed from a paired remote IoT station."""
    with _pairing_lock:
        session = _active_sessions.get(payload.session_token)
        if not session:
            raise HTTPException(status_code=401, detail="Unauthorized: invalid or expired session token.")
        session["last_seen"] = time.time()

    metadata = payload.metadata or {}
    metadata.setdefault("source", "remote_iot_lab")
    metadata.setdefault("source_ip", metadata.get("source_ip") or session.get("source_ip") or "127.0.0.1")
    metadata.setdefault("device_id", payload.device_id)

    if not session.get("monitoring_enabled", True):
        return {
            "status": "paused",
            "prediction": "Paused",
            "is_attack": False,
            "confidence": 0.0,
            "latency_ms": 0.0,
        }

    # Process through detection pipeline
    pipeline = get_detection_pipeline()
    result = pipeline.process_flow(
        features=payload.features,
        metadata=metadata,
        wait_for_agents=False,
    )

    try:
        from app.routers.monitoring import record_observed_telemetry
        pred = result.get("prediction", "Unknown")
        pkts = int(float(payload.features.get("Number", 1.0) or 1.0))
        byt = int(float(payload.features.get("Tot sum", 0.0) or 0.0))
        record_observed_telemetry(
            "remote_iot",
            packets=pkts,
            bytes_count=byt,
            flows_count=1,
            attacks=0 if pred == "Benign" else 1,
            metrics={
                "rate_pps": round(float(payload.features.get("Rate", 0.0) or 0.0), 2),
                "iat_seconds": round(float(payload.features.get("IAT", 0.0) or 0.0), 5),
                "avg_packet_bytes": round(float(payload.features.get("AVG", 0.0) or 0.0), 1),
                "syn_flag_indicator": round(float(payload.features.get("syn_flag_number", 0.0) or 0.0), 2),
                "prediction": pred,
                "confidence": round(float(result.get("confidence", 0.0) or 0.0), 4),
                "source_ip": metadata.get("source_ip"),
            },
        )
    except Exception:
        pass

    return {
        "status": "accepted",
        "prediction": result.get("prediction", "Unknown"),
        "is_attack": result.get("is_attack", False),
        "confidence": result.get("confidence", 0.0),
        "latency_ms": result.get("latency_ms", 0.0),
    }


@router.post("/remote/heartbeat")
def remote_node_heartbeat(payload: RemoteHeartbeatRequest) -> dict[str, Any]:
    """Update last-seen heartbeat and simulated device list for a paired remote node."""
    now = time.time()
    with _pairing_lock:
        session = _active_sessions.get(payload.session_token)
        if not session:
            raise HTTPException(status_code=401, detail="Unauthorized: invalid or disconnected session token.")
        session["last_seen"] = now
        if payload.devices is not None:
            session["devices"] = payload.devices
    return {
        "status": "alive",
        "server_time": datetime.now(timezone.utc).isoformat(),
        "monitoring_enabled": bool(session.get("monitoring_enabled", True)),
    }


@router.post("/remote/{target}/monitor")
def set_remote_node_monitoring(
    target: str,
    enabled: bool = Query(default=True),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Enable or pause telemetry ingestion for a paired remote IoT node."""
    with _pairing_lock:
        session = _active_sessions.get(target) or next(
            (s for s in _active_sessions.values() if s.get("pairing_code") == target.upper()),
            None,
        )
        if not session:
            raise HTTPException(status_code=404, detail="Remote node session not found.")
        session["monitoring_enabled"] = bool(enabled)
        return {"token": session["token"], "monitoring_enabled": session["monitoring_enabled"]}


@router.post("/remote/{target}/disconnect")
def disconnect_remote_node(
    target: str,
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Disconnect a paired remote IoT session and invalidate its token."""
    with _pairing_lock:
        session = _active_sessions.get(target)
        token_key = target
        if not session:
            for k, s in _active_sessions.items():
                if s.get("pairing_code") == target.upper():
                    session = s
                    token_key = k
                    break
        if not session:
            raise HTTPException(status_code=404, detail="Remote node session not found.")
        code = session.get("pairing_code")
        if code and code in _pairing_codes:
            _pairing_codes[code]["status"] = "disconnected"
        del _active_sessions[token_key]
    return {"status": "disconnected", "token": token_key}


@router.get("/remote/nodes")
def list_remote_nodes(
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Return all currently paired and active remote IoT nodes."""
    now = time.time()
    with _pairing_lock:
        return [
            {
                "token": s["token"],
                "pairing_code": s["pairing_code"],
                "hostname": s["hostname"],
                "source_ip": s.get("source_ip"),
                "last_seen_seconds_ago": round(now - s["last_seen"], 1),
                "is_active": (now - s["last_seen"]) < 60.0,
                "monitoring_enabled": bool(s.get("monitoring_enabled", True)),
                "devices": s.get("devices", []),
            }
            for s in _active_sessions.values()
        ]
