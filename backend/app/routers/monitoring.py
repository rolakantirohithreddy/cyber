"""Monitoring endpoints – wire traffic visibility via arp_redirect_service."""

import logging
import threading
import time
import traceback
from collections import deque
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.config import get_settings
from app.services import arp_redirect_service
from app.services.auth_service import get_current_user, require_role
from app.services.network_safety import is_forbidden_cloud_target
from app.services.monitoring_service import (
    get_host_lan_ip,
    get_host_local_ips,
    get_loopback_interface,
    get_primary_interface,
    is_local_target,
    list_capture_interfaces,
)
from app.services.incident_service import save_incident
from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.events import publish_event
from app.models.user import SessionLocal, TrafficSample, User

logger = logging.getLogger("kronos.monitoring")

router = APIRouter(prefix="/monitoring", tags=["monitoring"])

# ---------- module-level state ----------
_current_target_ip: str | None = None
_current_mode: str | None = None  # "local" | "arp_redirect" | None
_current_iface: str | None = None
_state_lock = threading.Lock()
_lifecycle_lock = threading.Lock()

_log_buffer: deque = deque(maxlen=200)

_last_cycle_at: datetime | None = None
_packets_last_window: int = 0
_packets_captured_total: int = 0
_bytes_captured_total: int = 0
_attacks_detected_total: int = 0
_active_flows_count: int = 0
_latest_flow_metrics: dict[str, Any] = {}
_capture_stop_event: threading.Event | None = None
_capture_thread: threading.Thread | None = None


def _log(level: str, message: str) -> None:
    """Simultaneously logs to Python logging AND appends to _log_buffer."""
    if level.upper() == "ERROR":
        logger.error(message)
    elif level.upper() == "WARNING":
        logger.warning(message)
    else:
        logger.info(message)
        
    _log_buffer.append({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "level": level.upper(),
        "message": message
    })


def record_observed_telemetry(
    source_label: str,
    packets: int = 0,
    bytes_count: int = 0,
    flows_count: int = 1,
    attacks: int = 0,
    metrics: dict[str, Any] | None = None,
) -> None:
    """Thread-safe counter hook for real observed local/remote/lab telemetry."""
    global _packets_captured_total, _bytes_captured_total, _attacks_detected_total, _active_flows_count, _latest_flow_metrics
    with _state_lock:
        _packets_captured_total += max(0, int(packets))
        _bytes_captured_total += max(0, int(bytes_count))
        _attacks_detected_total += max(0, int(attacks))
        _active_flows_count = max(0, int(flows_count))
        if metrics:
            _latest_flow_metrics = {**metrics, "source_mode": source_label}


# ---------- request / response models ----------
class MonitorStartRequest(BaseModel):
    target_ip: str
    gateway_ip: str | None = None
    interface: str | None = None


class MonitorStopRequest(BaseModel):
    target_ip: str | None = None  # optional – defaults to current target


# ---------- capture loop ----------
def _capture_loop(
    target_ip: str,
    iface: str | None,
    stop_event: threading.Event,
    mode: str | None,
) -> None:
    global _last_cycle_at, _packets_last_window, _packets_captured_total
    global _bytes_captured_total, _attacks_detected_total, _active_flows_count, _latest_flow_metrics

    from app.services.flow_extractor import run_capture_cycle  # lazy import
    
    _log("INFO", f"Capture loop started for target {target_ip} (iface: {iface})")
    last_mac_check = time.time()
    
    while not stop_event.is_set():
        # Mode B MAC change detection every ~10s
        if mode in ("external", "arp_redirect") and (time.time() - last_mac_check >= 10.0):
            last_mac_check = time.time()
            try:
                if arp_redirect_service.check_and_restart_on_mac_change(target_ip):
                    _log("WARNING", f"Target {target_ip} MAC changed; redirect loop restarted.")
            except Exception as e:
                _log("WARNING", f"MAC change verification failed: {e}")
        try:
            result = run_capture_cycle(target_ip, window_seconds=5.0, iface=iface)
            
            packets = int(result.get('packets_captured', 0) or 0)
            flows_count = int(result.get('flows_extracted', 0) or 0)
            _log("INFO", f"Cycle complete: {packets} packets, {flows_count} flows (iface: {result.get('iface')})")
            
            pipeline = get_detection_pipeline()
            cycle_bytes = 0
            cycle_attacks = 0
            highest_risk = 0.0
            dominant_prediction = "Benign"
            latest_telemetry: dict[str, Any] = {}

            for flow in result.get('results', []):
                source_ip = flow.get('source_ip', target_ip)
                features = flow.get('features', {})
                if not features:
                    continue

                cycle_bytes += int(float(features.get("Tot sum", 0.0) or 0.0))

                # Process through the unified detection pipeline (asynchronous multi-agent escalation)
                pipeline_result = pipeline.process_flow(
                    features=features,
                    metadata={
                        "source": "live",
                        "source_ip": source_ip,
                        "target_ip": target_ip,
                    },
                    wait_for_agents=False,
                )
                pred_label = pipeline_result.get('prediction', 'Benign')
                confidence = float(pipeline_result.get('confidence', 0.0))
                status = pipeline_result.get('status', 'Processed')

                if pred_label != 'Benign':
                    cycle_attacks += 1
                    r_score = confidence * 100.0
                    if r_score >= highest_risk:
                        highest_risk = r_score
                        dominant_prediction = pred_label

                latest_telemetry = {
                    "rate_pps": round(float(features.get("Rate", 0.0) or 0.0), 2),
                    "iat_seconds": round(float(features.get("IAT", 0.0) or 0.0), 5),
                    "avg_packet_bytes": round(float(features.get("AVG", 0.0) or 0.0), 1),
                    "syn_flag_indicator": round(float(features.get("syn_flag_number", 0.0) or 0.0), 2),
                    "prediction": pred_label,
                    "confidence": round(confidence, 4),
                    "source_ip": source_ip,
                    "source_mode": "packet_capture",
                }
                
                # Log telemetry
                _log("INFO",
                     f"  Flow src={source_ip} | prediction={pred_label} "
                     f"confidence={confidence:.4f} status={status}")

            # Record traffic sample for timeline visualization on EVERY cycle (including benign)
            try:
                cycle_time = datetime.now(timezone.utc).replace(tzinfo=None)
                window_duration = 5.0
                packet_rate = round(float(packets) / window_duration, 2)

                db_sample = SessionLocal()
                try:
                    ts_entry = TrafficSample(
                        timestamp=cycle_time,
                        source_ip=target_ip,
                        packet_rate=packet_rate,
                        risk_score=round(highest_risk, 2),
                        prediction=dominant_prediction,
                    )
                    db_sample.add(ts_entry)
                    db_sample.commit()
                finally:
                    db_sample.close()

                publish_event("traffic_telemetry", {
                    "timestamp": cycle_time.isoformat(),
                    "source_ip": target_ip,
                    "packet_rate": packet_rate,
                    "packets_captured": packets,
                    "flows_extracted": flows_count,
                    "risk_score": round(highest_risk, 2),
                    "prediction": dominant_prediction,
                })
            except Exception as e_sample:
                _log("WARNING", f"Failed to record traffic sample: {e_sample}")
            
            with _state_lock:
                _last_cycle_at = datetime.now(timezone.utc)
                _packets_last_window = packets
                _packets_captured_total += packets
                _bytes_captured_total += cycle_bytes
                _attacks_detected_total += cycle_attacks
                _active_flows_count = flows_count
                if latest_telemetry:
                    _latest_flow_metrics = latest_telemetry
                
        except Exception as exc:
            err_msg = f"Error in capture cycle: {exc}\n{traceback.format_exc()}"
            _log("ERROR", err_msg)
            
        stop_event.wait(1.0)
            
    _log("INFO", f"Capture loop stopped for target {target_ip}")


# ---------- endpoints ----------

@router.post("/start")
async def start_monitoring(
    payload: MonitorStartRequest,
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    global _current_target_ip, _current_mode, _current_iface, _capture_stop_event, _capture_thread

    for candidate in (payload.target_ip, payload.gateway_ip):
        forbidden, reason = is_forbidden_cloud_target(candidate)
        if forbidden:
            raise HTTPException(status_code=403, detail=reason)

    with _lifecycle_lock:
        with _state_lock:
            if _current_target_ip and _current_target_ip != payload.target_ip:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Already monitoring {_current_target_ip}. "
                        f"Stop it first before starting a new target."
                    ),
                )

            existing_target = _current_target_ip
            existing_mode = _current_mode
            existing_iface = _current_iface
            existing_stop_event = _capture_stop_event
            existing_thread = _capture_thread

        if existing_target == payload.target_ip:
            if existing_thread and existing_thread.is_alive():
                return {
                    "status": "monitoring_started",
                    "target_ip": payload.target_ip,
                    "mode": existing_mode,
                    "redirect": {
                        "status": "already_active",
                        "target_ip": payload.target_ip,
                    },
                }
            mode = existing_mode or "external"
            selected_iface = existing_iface
            redirect_result = {
                "status": "already_active",
                "target_ip": payload.target_ip,
            }
        else:
            local_mode = is_local_target(payload.target_ip)
            selected_iface = None

            if local_mode:
                _log("INFO", f"Local host target detected: {payload.target_ip}. Skipping ARP redirect and sniffing host interface directly.")
                is_loop = payload.target_ip.strip().lower() in ("127.0.0.1", "localhost", "::1")
                selected_iface = payload.interface or (get_loopback_interface() if is_loop else None) or get_primary_interface()
                mode = "local"
                redirect_result = {
                    "status": "local_mode_active",
                    "target_ip": payload.target_ip,
                    "mode": "local",
                    "iface": selected_iface,
                    "message": "Local host target; ARP redirect skipped.",
                }
            else:
                if not get_settings().arp_redirect_enabled:
                    raise HTTPException(
                        status_code=403,
                        detail=(
                            "Active LAN ARP redirection is disabled in cloud deployment mode. "
                            "Use the Virtual IoT Lab (127.0.0.1) or paired Remote IoT Station instead."
                        ),
                    )
                mode = "external"
                try:
                    redirect_result = arp_redirect_service.start_redirect(
                        target_ip=payload.target_ip,
                        gateway_ip=payload.gateway_ip,
                    )
                    info = arp_redirect_service.get_redirect_info(payload.target_ip)
                    if payload.interface:
                        selected_iface = payload.interface
                    elif info and "iface" in info:
                        selected_iface = info["iface"]
                except RuntimeError as exc:
                    _log("ERROR", f"start_redirect failed for {payload.target_ip}: {exc}")
                    raise HTTPException(status_code=422, detail=str(exc))
                except Exception as exc:
                    _log("ERROR", f"Unexpected error in start_redirect for {payload.target_ip}: {exc}")
                    raise HTTPException(
                        status_code=422,
                        detail=f"Failed to start traffic visibility: {exc}",
                    )

        stop_event = threading.Event()
        capture_thread = threading.Thread(
            target=_capture_loop,
            args=(payload.target_ip, selected_iface, stop_event, mode),
            daemon=True,
        )
        with _state_lock:
            _current_target_ip = payload.target_ip
            _current_mode = mode
            _current_iface = selected_iface
            _capture_stop_event = stop_event
            _capture_thread = capture_thread

        try:
            capture_thread.start()
        except Exception as exc:
            stop_event.set()
            with _state_lock:
                if existing_target:
                    _current_target_ip = existing_target
                    _current_mode = existing_mode
                    _current_iface = existing_iface
                    _capture_stop_event = existing_stop_event
                    _capture_thread = existing_thread
                else:
                    _current_target_ip = None
                    _current_mode = None
                    _current_iface = None
                    _capture_stop_event = None
                    _capture_thread = None
            if not existing_target and mode != "local":
                arp_redirect_service.stop_redirect(payload.target_ip)
            _log("ERROR", f"Failed to start capture loop for {payload.target_ip}: {exc}")
            raise HTTPException(
                status_code=500,
                detail=f"Failed to start traffic capture: {exc}",
            ) from exc

    _log("INFO", f"Monitoring started for {payload.target_ip} in {mode} mode (iface: {selected_iface})")
    return {
        "status": "monitoring_started",
        "target_ip": payload.target_ip,
        "mode": mode,
        "redirect": redirect_result,
    }


@router.post("/stop")
async def stop_monitoring(
    payload: MonitorStopRequest | None = None,
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    global _current_target_ip, _current_mode, _current_iface
    global _capture_stop_event, _capture_thread, _last_cycle_at, _packets_last_window

    with _lifecycle_lock:
        with _state_lock:
            current_target = _current_target_ip
            if not current_target:
                raise HTTPException(
                    status_code=404,
                    detail="No device is currently being monitored.",
                )
            if payload and payload.target_ip and payload.target_ip != current_target:
                raise HTTPException(
                    status_code=409,
                    detail=f"Currently monitoring {current_target}, not {payload.target_ip}.",
                )

            target = current_target
            mode = _current_mode
            stop_event = _capture_stop_event
            capture_thread = _capture_thread

        if stop_event:
            stop_event.set()
        if capture_thread:
            capture_thread.join(timeout=10)
            if capture_thread.is_alive():
                raise HTTPException(
                    status_code=503,
                    detail="Traffic capture is still stopping. Retry the stop request.",
                )

        if mode == "local":
            _log("INFO", f"Stopping local monitoring for {target}. No ARP restore needed.")
            redirect_result = {
                "status": "stopped",
                "target_ip": target,
                "mode": "local",
                "message": "Local host monitoring stopped cleanly.",
            }
        else:
            redirect_result = arp_redirect_service.stop_redirect(target)

        with _state_lock:
            _current_target_ip = None
            _current_mode = None
            _current_iface = None
            _capture_thread = None
            _capture_stop_event = None

            _last_cycle_at = None
            _packets_last_window = 0

    _log("INFO", f"Monitoring stopped for {target}")
    return {
        "status": "monitoring_stopped",
        "target_ip": target,
        "mode": mode,
        "redirect": redirect_result,
    }


@router.get("/interfaces")
async def monitoring_interfaces(
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Enumerate available Npcap/OS packet capture interfaces."""
    return list_capture_interfaces()


def get_monitoring_status_snapshot() -> dict[str, Any]:
    """Thread-safe snapshot of current monitoring status and observed counters."""
    with _state_lock:
        target = _current_target_ip
        mode = _current_mode
        selected_iface = _current_iface
        last_cycle = _last_cycle_at
        packets_last_window = _packets_last_window
        packets_total = _packets_captured_total
        bytes_total = _bytes_captured_total
        attacks_total = _attacks_detected_total
        active_flows = _active_flows_count
        latest_metrics = dict(_latest_flow_metrics) if _latest_flow_metrics else None
        capture_thread = _capture_thread
        stop_event = _capture_stop_event

    arp_status = arp_redirect_service.get_status()

    arp_redirect_active = False
    if mode in ("external", "arp_redirect"):
        if isinstance(arp_status, dict):
            if "targets" in arp_status:
                arp_redirect_active = bool(arp_status["targets"])
            elif "active_targets" in arp_status:
                arp_redirect_active = bool(arp_status["active_targets"])
            else:
                arp_redirect_active = target is not None
        elif isinstance(arp_status, list):
            arp_redirect_active = len(arp_status) > 0
        else:
            arp_redirect_active = bool(arp_status)
    elif mode == "local":
        arp_redirect_active = False

    capture_loop_alive = bool(
        capture_thread
        and capture_thread.is_alive()
        and not (stop_event and stop_event.is_set())
    )

    return {
        "monitoring_active": target is not None,
        "active": target is not None,
        "is_capturing": capture_loop_alive or (target is not None),
        "current_target_ip": target,
        "target_ip": target,
        "mode": mode,
        "selected_interface": selected_iface,
        "host_ip": get_host_lan_ip(),
        "local_ips": sorted(list(get_host_local_ips())),
        "arp_redirect": arp_status,
        "arp_redirect_active": arp_redirect_active,
        "redirect_active": arp_redirect_active,
        "capture_loop_alive": capture_loop_alive,
        "last_cycle_at": last_cycle.isoformat() if last_cycle else None,
        "packets_seen_last_window": packets_last_window,
        "packets_captured": packets_total,
        "bytes_captured": bytes_total,
        "attacks_detected": attacks_total,
        "active_flows_count": active_flows,
        "latest_flow_metrics": latest_metrics,
    }


@router.get("/status")
async def monitoring_status(
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return current monitoring, ARP redirect status, and observed packet/flow counters."""
    return get_monitoring_status_snapshot()


@router.get("/logs")
async def monitoring_logs(
    current_user: User = Depends(get_current_user),
) -> list[dict[str, str]]:
    """Return the recent in-memory logs."""
    return list(_log_buffer)
