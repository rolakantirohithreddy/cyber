"""
Router for Virtual IoT Laboratory and Demonstration Engine.

Endpoints covering:
- Mode A: Live Virtual IoT Devices (Camera, Sensor, Smart Plug) & Lab Control
- Mode B: Labeled Evaluation Dataset Replay with Confusion Matrix & Accuracy
- Mode C: Offline PCAP / PCAPNG Upload & Analysis
- Scenario Session State Tracking
"""

import hmac
import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import (
    APIRouter,
    Depends,
    File,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from pydantic import BaseModel, Field

from app.models.user import SessionLocal, User, is_lab_enabled
from app.services.auth_service import (
    get_current_user,
    get_user_from_token,
    record_audit_event,
    require_lab_access,
    require_role,
)
from app.services.detection.pipeline_service import get_detection_pipeline
from app.simulation.dataset_replay import get_replay_engine
from app.simulation.lab_runner import get_lab_process_manager
from app.simulation.pcap_analyzer import MAX_PCAP_SIZE_BYTES, analyze_pcap_file
from app.simulation.virtual_devices import get_virtual_lab

router = APIRouter(prefix="/simulation", tags=["simulation"])


# ── Schemas ────────────────────────────────────────────────────────────────────


class AttackInjectRequest(BaseModel):
    target_device_id: str = Field(..., description="'cam-01', 'temp-01', or 'plug-01'")
    attack_type: str = Field(default="DDoS-SYN_Flood", description="Attack class name to simulate")


class PlugStateRequest(BaseModel):
    state: str = Field(..., description="'ON' or 'OFF'")


class ReplayStartRequest(BaseModel):
    speed_multiplier: float = Field(default=1.0, ge=0.1, le=10.0, description="Playback speed multiplier")


class LabTestStartRequest(BaseModel):
    scenario: str = Field(..., description="Allowlisted security test scenario identifier")
    count: int = Field(default=8, ge=1, le=30, description="Bounded scenario iteration count")
    target_port: int | None = Field(default=None, description="Optional localhost simulator port")


class LabTerminalCommandRequest(BaseModel):
    command: str = Field(..., min_length=1, max_length=160, description="Allowlisted kronos-lab CLI command")


class CameraTrafficRequest(BaseModel):
    count: int = Field(default=4, ge=1, le=20, description="Bounded benign HTTP snapshot request burst")


class LabInternalIngestRequest(BaseModel):
    features: dict[str, float]
    metadata: dict[str, Any] = Field(default_factory=dict)


# ── Mode A+: Authorized Terminal-First Virtual IoT Lab ─────────────────────────


def _audit_lab_action(user: User, action: str, target_id: str | None = None, details: dict | None = None) -> None:
    db = SessionLocal()
    try:
        record_audit_event(
            db,
            action=action,
            category="lab",
            actor_email=user.email,
            actor_role=user.role,
            target_type="virtual_lab",
            target_id=target_id,
            details=details,
        )
        db.commit()
    finally:
        db.close()


@router.get("/lab/session")
def get_lab_session_state(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Return live process state, bound local endpoints, counters, and detections."""
    return get_lab_process_manager().get_state()


@router.post("/lab/processes/start")
def start_lab_device_processes(
    camera_only: bool = Query(default=False),
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Start the real managed Virtual IoT Device Simulator (or single Virtual Camera)."""
    state = get_lab_process_manager().start_device_simulator(camera_only=camera_only)
    _audit_lab_action(
        current_user,
        "lab_camera_started" if camera_only else "lab_devices_started",
        target_id=state.get("session_id"),
    )
    return state


@router.post("/lab/processes/stop")
def stop_lab_device_processes(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Stop the Virtual IoT Device Simulator process."""
    state = get_lab_process_manager().stop_device_simulator()
    _audit_lab_action(current_user, "lab_devices_stopped", target_id=state.get("session_id"))
    return state


@router.post("/lab/processes/restart")
def restart_lab_device_processes(
    camera_only: bool | None = Query(default=None),
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Restart the Virtual IoT Device Simulator process."""
    state = get_lab_process_manager().restart_device_simulator(camera_only=camera_only)
    _audit_lab_action(current_user, "lab_devices_restarted", target_id=state.get("session_id"))
    return state


@router.post("/lab/camera/start")
def start_virtual_camera(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Start the dedicated Single-Device Virtual IP Security Camera process."""
    state = get_lab_process_manager().start_device_simulator(camera_only=True)
    _audit_lab_action(current_user, "lab_camera_started", target_id=state.get("session_id"))
    return state


@router.post("/lab/camera/stop")
def stop_virtual_camera(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Stop the Virtual IP Security Camera process."""
    state = get_lab_process_manager().stop_device_simulator()
    _audit_lab_action(current_user, "lab_camera_stopped", target_id=state.get("session_id"))
    return state


@router.post("/lab/camera/restart")
def restart_virtual_camera(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Restart the Virtual IP Security Camera process."""
    state = get_lab_process_manager().restart_device_simulator(camera_only=True)
    _audit_lab_action(current_user, "lab_camera_restarted", target_id=state.get("session_id"))
    return state


@router.get("/lab/camera/snapshot")
def get_virtual_camera_snapshot(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Fetch real HTTP metadata from the running Virtual IP Security Camera."""
    return get_lab_process_manager().get_camera_snapshot()


@router.get("/lab/camera/frame")
def get_virtual_camera_frame(current_user: User = Depends(require_lab_access)) -> Response:
    """Return the live SVG snapshot served directly by the Virtual IP Camera over 127.0.0.1."""
    content, media_type = get_lab_process_manager().get_camera_frame()
    if content is None:
        raise HTTPException(status_code=409, detail="Virtual IP Security Camera is offline.")
    return Response(content=content, media_type=media_type, headers={"Cache-Control": "no-store"})


@router.post("/lab/camera/traffic")
def trigger_virtual_camera_traffic(
    body: CameraTrafficRequest | None = None,
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Send bounded normal HTTP requests to the running camera and evaluate through ML pipeline."""
    req_count = body.count if body else 4
    try:
        result = get_lab_process_manager().trigger_camera_normal_traffic(count=req_count)
    except RuntimeError as err:
        raise HTTPException(status_code=409, detail=str(err))
    _audit_lab_action(
        current_user,
        "lab_camera_normal_traffic",
        target_id="iot-cam-01",
        details={"count": req_count},
    )
    return result


@router.post("/lab/terminal/exec")
def execute_lab_terminal_command(
    body: LabTerminalCommandRequest,
    request: Request,
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Execute one strictly allowlisted kronos-lab CLI command cleanly without any shell invocation."""
    mgr = get_lab_process_manager()
    base_url = str(request.base_url).rstrip("/")
    result = mgr.execute_terminal_command(
        body.command,
        backend_url=base_url if base_url.startswith("http") else "http://127.0.0.1:8000",
    )
    _audit_lab_action(
        current_user,
        "lab_terminal_command",
        target_id="terminal",
        details={"command": body.command, "accepted": result.get("accepted"), "exit_code": result.get("exit_code")},
    )
    if not result.get("accepted"):
        status_code = 409 if result.get("exit_code") == 409 else 400
        raise HTTPException(status_code=status_code, detail=result)
    return result


@router.post("/lab/tests/start")
def start_lab_security_test(
    body: LabTestStartRequest,
    request: Request,
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Launch an allowlisted, bounded security test scenario against the local simulator."""
    mgr = get_lab_process_manager()
    base_url = str(request.base_url).rstrip("/")
    try:
        state = mgr.start_security_test(
            scenario=body.scenario,
            count=body.count,
            target_port=body.target_port,
            backend_url=base_url if base_url.startswith("http") else "http://127.0.0.1:8000",
        )
    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))
    except RuntimeError as run_err:
        raise HTTPException(status_code=409, detail=str(run_err))

    _audit_lab_action(
        current_user,
        "lab_security_test_started",
        target_id=body.scenario,
        details={"count": body.count, "session_id": state.get("session_id")},
    )
    return state


@router.post("/lab/tests/stop")
def stop_lab_security_test(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Stop any currently running security test process."""
    state = get_lab_process_manager().stop_security_test()
    _audit_lab_action(current_user, "lab_security_test_stopped", target_id=state.get("session_id"))
    return state


@router.get("/lab/logs")
def get_lab_terminal_logs(
    channel: str = Query(default="device", pattern="^(device|test)$"),
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Return buffered stdout lines for the specified lab terminal channel."""
    lines = get_lab_process_manager().get_logs(channel)
    return {"channel": channel, "lines": lines}


@router.post("/lab/logs/clear")
def clear_lab_terminal_logs(
    channel: str = Query(default="device", pattern="^(device|test)$"),
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Clear the terminal buffer for the specified lab channel."""
    get_lab_process_manager().clear_logs(channel)
    return {"cleared": True, "channel": channel}


@router.get("/lab/logs/download")
def download_lab_terminal_logs(
    channel: str = Query(default="device", pattern="^(device|test)$"),
    current_user: User = Depends(require_lab_access),
) -> Response:
    """Download buffered terminal logs as plain text."""
    lines = get_lab_process_manager().get_logs(channel)
    body = "\n".join(lines) + ("\n" if lines else "")
    return Response(
        content=body,
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="kronos_{channel}_terminal.log"'},
    )


@router.post("/lab/internal/ingest")
def ingest_internal_lab_telemetry(
    body: LabInternalIngestRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    """Authenticated internal hook used by managed lab test subprocesses."""
    mgr = get_lab_process_manager()
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not token or not hmac.compare_digest(token, mgr.internal_token):
        raise HTTPException(status_code=401, detail="Invalid internal lab authorization token.")

    pipeline = get_detection_pipeline()
    report = pipeline.process_flow(
        features=body.features,
        metadata={**(body.metadata or {}), "source": "virtual_lab"},
        wait_for_agents=True,
    )
    det = report.get("detection", {}) if isinstance(report.get("detection"), dict) else {}
    risk = report.get("risk_assessment", {}) if isinstance(report.get("risk_assessment"), dict) else {}
    pred = det.get("prediction") or report.get("prediction", "Unknown")
    conf = float(det.get("confidence", report.get("confidence", 0.0)) or 0.0)
    s1 = float(det.get("stage1_probability", conf) or 0.0)
    s2 = float(det.get("stage2_probability", conf) or 0.0)
    risk_lbl = risk.get("risk_label") or report.get("risk_label") or ("Low" if pred == "Benign" else "High")
    risk_score = float(risk.get("risk_score", report.get("risk_score", 0.0)) or 0.0)
    inc_id = report.get("id") or report.get("incident_id")

    result = {
        "incident_id": inc_id,
        "prediction": pred,
        "stage1_probability": round(s1, 4),
        "stage2_probability": round(s2, 4),
        "confidence": round(conf, 4),
        "risk_label": risk_lbl,
        "risk_score": round(risk_score, 2),
        "scenario": body.metadata.get("scenario"),
        "selected_scenario": body.metadata.get("selected_scenario") or body.metadata.get("scenario"),
        "device_id": body.metadata.get("device_id", "iot-cam-01"),
        "source_ip": body.metadata.get("source_ip", "127.0.0.1"),
        "timestamp": report.get("timestamp") or datetime.now(timezone.utc).isoformat(),
    }
    mgr.record_detection(result)

    try:
        from app.routers.monitoring import record_observed_telemetry
        pkts = int(float(body.features.get("Number", 1.0) or 1.0))
        byt = int(float(body.features.get("Tot sum", 0.0) or 0.0))
        record_observed_telemetry(
            "virtual_lab",
            packets=pkts,
            bytes_count=byt,
            flows_count=1,
            attacks=0 if pred == "Benign" else 1,
            metrics={
                "rate_pps": round(float(body.features.get("Rate", 0.0) or 0.0), 2),
                "iat_seconds": round(float(body.features.get("IAT", 0.0) or 0.0), 5),
                "avg_packet_bytes": round(float(body.features.get("AVG", 0.0) or 0.0), 1),
                "syn_flag_indicator": round(float(body.features.get("syn_flag_number", 0.0) or 0.0), 2),
                "prediction": pred,
                "confidence": round(conf, 4),
                "source_ip": body.metadata.get("source_ip", "127.0.0.1"),
            },
        )
    except Exception:
        pass

    return result


@router.websocket("/ws/lab")
async def lab_terminal_websocket(
    websocket: WebSocket,
    channel: str = Query(default="device"),
    token: str | None = Query(default=None),
) -> None:
    """Authorized read-only live stdout stream for Virtual IoT Lab terminals."""
    if channel not in ("device", "test"):
        await websocket.close(code=1008)
        return

    db = SessionLocal()
    try:
        user = get_user_from_token(token, db)
        lab_ok = is_lab_enabled(db)
    finally:
        db.close()

    if not user or (user.role or "analyst").lower() not in ("admin", "analyst"):
        await websocket.close(code=4401)
        return
    if not lab_ok:
        await websocket.close(code=4403)
        return

    await websocket.accept()
    try:
        await get_lab_process_manager().stream_websocket(channel, websocket)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass


# ── Mode A: Virtual IoT Laboratory ─────────────────────────────────────────────


@router.get("/lab/devices")
def list_virtual_devices(current_user: User = Depends(require_lab_access)) -> list[dict[str, Any]]:
    """List all registered virtual IoT laboratory devices and their telemetry status."""
    lab = get_virtual_lab()
    return lab.list_devices()


@router.post("/lab/start")
def start_virtual_lab(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Start automatic benign background traffic generation for the virtual IoT lab."""
    lab = get_virtual_lab()
    return lab.start_lab()


@router.post("/lab/stop")
def stop_virtual_lab(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Stop automatic background traffic generation."""
    lab = get_virtual_lab()
    return lab.stop_lab()


@router.post("/lab/attack")
def inject_lab_attack(
    body: AttackInjectRequest,
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Inject a cyberattack targeting a virtual IoT device, triggering detection and agents."""
    lab = get_virtual_lab()
    result = lab.inject_attack(target_device_id=body.target_device_id, attack_type=body.attack_type)
    if not result.get("success"):
        raise HTTPException(status_code=400, detail=result.get("message"))
    return result


@router.get("/lab/camera/shot.jpg")
def get_camera_snapshot(current_user: User = Depends(require_lab_access)) -> Response:
    """Return a live JPEG snapshot from the virtual security camera."""
    lab = get_virtual_lab()
    jpeg_bytes = lab.camera.get_snapshot()
    return Response(content=jpeg_bytes, media_type="image/jpeg")


@router.post("/lab/plug/state")
def set_plug_state(
    body: PlugStateRequest,
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Control the virtual smart plug power relay (ON / OFF)."""
    lab = get_virtual_lab()
    return lab.smart_plug.set_state(body.state)


@router.get("/lab/sensor/telemetry")
def get_sensor_telemetry(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Read instant climate telemetry from the virtual sensor."""
    lab = get_virtual_lab()
    return lab.temp_sensor.read_telemetry()


# ── Mode B: Labeled Dataset Replay ─────────────────────────────────────────────


@router.post("/replay/start")
def start_dataset_replay(
    body: ReplayStartRequest = ReplayStartRequest(),
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Start or restart the labeled evaluation dataset replay engine."""
    engine = get_replay_engine()
    return engine.start_replay(speed_multiplier=body.speed_multiplier)


@router.post("/replay/pause")
def pause_dataset_replay(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Pause the running dataset replay."""
    engine = get_replay_engine()
    return engine.pause_replay()


@router.post("/replay/resume")
def resume_dataset_replay(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Resume the paused dataset replay."""
    engine = get_replay_engine()
    return engine.resume_replay()


@router.post("/replay/stop")
def stop_dataset_replay(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Stop the dataset replay session."""
    engine = get_replay_engine()
    return engine.stop_replay()


@router.post("/replay/reset")
def reset_dataset_replay(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Reset all replay metrics and rewind to the first sample."""
    engine = get_replay_engine()
    return engine.reset()


@router.get("/replay/status")
def get_replay_status(current_user: User = Depends(require_lab_access)) -> dict[str, Any]:
    """Get real-time evaluation metrics, accuracy, and confusion matrix."""
    engine = get_replay_engine()
    return engine.get_metrics()


# ── Mode C: Offline PCAP Analysis ──────────────────────────────────────────────


@router.post("/pcap/upload")
async def upload_and_analyze_pcap(
    file: UploadFile = File(...),
    current_user: User = Depends(require_lab_access),
) -> dict[str, Any]:
    """Upload and analyze a .pcap or .pcapng network capture file completely offline."""
    filename = file.filename or "uploaded_capture.pcap"
    ext = Path(filename).suffix.lower()
    if ext not in (".pcap", ".pcapng", ".cap"):
        raise HTTPException(status_code=400, detail="Only .pcap and .pcapng files are supported.")

    # Save to a temporary file
    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        tmp_path = Path(tmp.name)
        try:
            shutil.copyfileobj(file.file, tmp)
        finally:
            file.file.close()

    try:
        if tmp_path.stat().st_size > MAX_PCAP_SIZE_BYTES:
            raise HTTPException(
                status_code=400,
                detail=f"File exceeds maximum allowed size of 50 MB: {tmp_path.stat().st_size / (1024*1024):.1f} MB",
            )

        result = analyze_pcap_file(tmp_path, original_filename=filename)
        return result
    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PCAP analysis failed: {exc}")
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except Exception:
                pass
