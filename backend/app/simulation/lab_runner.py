"""Real subprocess lifecycle manager and WebSocket output streamer for KRONOS Virtual IoT Lab."""

from __future__ import annotations

import asyncio
from collections import deque
from datetime import datetime, timezone
import json
import logging
import os
import re
import secrets
import shlex
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import WebSocket

from app.config import get_settings
from app.services.events import publish_event
from app.services.ml_model import inference
from app.simulation.processes.security_test_proc import ALLOWED_SCENARIOS

logger = logging.getLogger("kronos.lab_runner")

_PROCESSES_DIR = Path(__file__).resolve().parent / "processes"
_DEVICE_PROC_SCRIPT = _PROCESSES_DIR / "virtual_iot_devices_proc.py"
_CAMERA_PROC_SCRIPT = _PROCESSES_DIR / "virtual_camera_proc.py"
_TEST_PROC_SCRIPT = _PROCESSES_DIR / "security_test_proc.py"

_SHELL_META_RE = re.compile(r"[;&|`$><\\()\n\r]")

LAB_TERMINAL_COMMANDS: list[dict[str, str]] = [
    {"command": "kronos-lab help", "description": "Display allowed Virtual Camera Lab commands"},
    {"command": "kronos-lab status", "description": "Inspect Virtual Camera process and test pipeline status"},
    {"command": "kronos-lab camera start", "description": "Start the Virtual IP Security Camera process"},
    {"command": "kronos-lab camera stop", "description": "Stop the Virtual IP Security Camera process"},
    {"command": "kronos-lab camera traffic", "description": "Send normal HTTP snapshot requests to the running camera"},
    {"command": "kronos-lab baseline camera", "description": "Run benign baseline camera flow through the AI pipeline"},
    {"command": "kronos-lab replay ddos", "description": "Replay bounded DDoS SYN flood scenario against camera"},
    {"command": "kronos-lab replay udp-flood", "description": "Replay bounded UDP flood scenario against camera"},
    {"command": "kronos-lab replay mirai", "description": "Replay bounded Mirai botnet scenario against camera"},
    {"command": "kronos-lab replay recon", "description": "Replay bounded port scan reconnaissance against camera"},
    {"command": "kronos-lab replay pcap", "description": "Generate and inspect a 16-packet loopback PCAP capture"},
    {"command": "kronos-lab stop", "description": "Stop the active security test process"},
    {"command": "kronos-lab clear", "description": "Clear security test terminal output"},
]

_REPLAY_SCENARIO_MAP = {
    "ddos": "ddos_syn_burst",
    "ddos-syn": "ddos_syn_burst",
    "udp-flood": "udp_flood_test",
    "udp": "udp_flood_test",
    "mirai": "mirai_c2_simulation",
    "recon": "port_scan_probe",
    "portscan": "port_scan_probe",
    "pcap": "pcap_scenario_replay",
}


class _ManagedChannel:
    """Thread-safe container for one real managed subprocess and its terminal buffer."""

    def __init__(self, channel: str) -> None:
        self.channel = channel
        self.lock = threading.Lock()
        self.proc: subprocess.Popen[str] | None = None
        self.pid: int | None = None
        self.status: str = "stopped"  # stopped | running | completed | error
        self.started_at: str | None = None
        self.stopped_at: str | None = None
        self.exit_code: int | None = None
        self.scenario: str | None = None
        self.lines: deque[str] = deque(maxlen=2000)
        self.subscribers: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]] = set()

    def append_line(self, line: str) -> None:
        clean = line.rstrip("\r\n")
        if not clean:
            return
        with self.lock:
            self.lines.append(clean)
            subs = list(self.subscribers)
        for loop, q in subs:
            try:
                loop.call_soon_threadsafe(q.put_nowait, clean)
            except Exception:
                pass


class LabProcessManager:
    """Manages real virtual IoT simulator & security test processes with live terminal streaming."""

    def __init__(self) -> None:
        self.session_id: str = str(uuid4())
        self.internal_token: str = secrets.token_urlsafe(24)
        self.camera_only: bool = False
        self.device_channel = _ManagedChannel("device")
        self.test_channel = _ManagedChannel("test")
        self.endpoints: list[dict[str, Any]] = []
        self.counters: dict[str, Any] = {"heartbeats": 0, "tx_bytes": 0, "rx_bytes": 0}
        self.live_detections: deque[dict[str, Any]] = deque(maxlen=100)
        self._meta_lock = threading.Lock()

    def _handle_meta(self, channel: str, payload: dict[str, Any]) -> None:
        msg_type = payload.get("type")
        with self._meta_lock:
            if msg_type == "endpoints":
                self.endpoints = payload.get("endpoints", [])
            elif msg_type == "counters":
                self.counters = {
                    "heartbeats": payload.get("heartbeats", 0),
                    "tx_bytes": payload.get("tx_bytes", 0),
                    "rx_bytes": payload.get("rx_bytes", 0),
                }
            elif msg_type == "detection" and isinstance(payload.get("detection"), dict):
                self.live_detections.appendleft(payload["detection"])

    def _spawn_process(
        self,
        ch: _ManagedChannel,
        cmd: list[str],
        *,
        scenario: str | None = None,
        extra_env: dict[str, str] | None = None,
        max_runtime_seconds: int | None = None,
    ) -> dict[str, Any]:
        env = os.environ.copy()
        env["PYTHONUNBUFFERED"] = "1"
        if extra_env:
            env.update(extra_env)

        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
            env=env,
        )

        with ch.lock:
            ch.proc = proc
            ch.pid = proc.pid
            ch.status = "running"
            ch.started_at = datetime.now(timezone.utc).isoformat()
            ch.stopped_at = None
            ch.exit_code = None
            ch.scenario = scenario

        watchdog_timer: threading.Timer | None = None
        if max_runtime_seconds and max_runtime_seconds > 0:
            def _enforce_runtime_limit() -> None:
                if proc.poll() is None:
                    ch.append_line(
                        f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] "
                        f"[WATCHDOG] Terminating '{scenario or ch.channel}' after {max_runtime_seconds}s execution cap."
                    )
                    try:
                        proc.terminate()
                        proc.wait(timeout=3.0)
                    except Exception:
                        try:
                            proc.kill()
                        except Exception:
                            pass

            watchdog_timer = threading.Timer(float(max_runtime_seconds), _enforce_runtime_limit)
            watchdog_timer.daemon = True
            watchdog_timer.start()

        def _reader() -> None:
            assert proc.stdout is not None
            try:
                for raw_line in proc.stdout:
                    line = raw_line.rstrip("\r\n")
                    if line.startswith("@@META@@"):
                        try:
                            meta = json.loads(line[len("@@META@@"):])
                            self._handle_meta(ch.channel, meta)
                        except Exception:
                            pass
                        continue
                    ch.append_line(line)
            except Exception as exc:
                ch.append_line(f"[SYSTEM ERROR] Stream read error: {exc}")
            finally:
                if watchdog_timer is not None:
                    watchdog_timer.cancel()
                rc = proc.wait()
                with ch.lock:
                    ch.exit_code = rc
                    ch.stopped_at = datetime.now(timezone.utc).isoformat()
                    if ch.status == "running":
                        ch.status = "completed" if rc == 0 else "error"
                    ch.proc = None
                ch.append_line(f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] [SYSTEM] Process exited with code {rc}.")
                publish_event("lab_status", self.get_state())

        t = threading.Thread(target=_reader, daemon=True)
        t.start()
        publish_event("lab_status", self.get_state())
        return self.get_state()

    def start_device_simulator(self, camera_only: bool = False) -> dict[str, Any]:
        with self.device_channel.lock:
            alive = bool(self.device_channel.proc and self.device_channel.proc.poll() is None)
        if alive and self.camera_only == bool(camera_only):
            return {"already_running": True, **self.get_state()}
        if alive:
            self.stop_device_simulator()
            time.sleep(0.15)

        with self._meta_lock:
            self.session_id = str(uuid4())
            self.camera_only = bool(camera_only)
            self.endpoints = []
            self.counters = {"heartbeats": 0, "tx_bytes": 0, "rx_bytes": 0, "requests_served": 0}

        max_device_ttl = get_settings().lab_max_device_runtime_seconds
        if self.camera_only:
            self.device_channel.append_line(
                f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] [SYSTEM] Booting Virtual IP Security Camera (iot-cam-01)..."
            )
            cmd = [sys.executable, "-u", str(_CAMERA_PROC_SCRIPT), "--host", "127.0.0.1"]
            state = self._spawn_process(
                self.device_channel,
                cmd,
                scenario="virtual_camera",
                max_runtime_seconds=max_device_ttl,
            )
            # Wait briefly so initial loopback port binding & endpoint metadata are immediately visible
            for _ in range(10):
                with self._meta_lock:
                    if self.endpoints:
                        break
                time.sleep(0.08)
            return self.get_state()

        self.device_channel.append_line(
            f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] [SYSTEM] Launching real Virtual IoT Device Simulator process..."
        )
        cmd = [sys.executable, "-u", str(_DEVICE_PROC_SCRIPT), "--host", "127.0.0.1"]
        return self._spawn_process(
            self.device_channel,
            cmd,
            scenario="virtual_iot_devices",
            max_runtime_seconds=max_device_ttl,
        )

    def stop_device_simulator(self) -> dict[str, Any]:
        proc = None
        with self.device_channel.lock:
            proc = self.device_channel.proc
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=4.0)
            except subprocess.TimeoutExpired:
                proc.kill()
        with self.device_channel.lock:
            self.device_channel.status = "stopped"
        with self._meta_lock:
            self.endpoints = []
        publish_event("lab_status", self.get_state())
        return self.get_state()

    def restart_device_simulator(self, camera_only: bool | None = None) -> dict[str, Any]:
        target_mode = self.camera_only if camera_only is None else bool(camera_only)
        self.stop_device_simulator()
        time.sleep(0.2)
        return self.start_device_simulator(camera_only=target_mode)

    def _resolve_camera_port(self) -> int | None:
        with self._meta_lock:
            for ep in self.endpoints:
                if ep.get("device_id") == "iot-cam-01" and ep.get("bind_address"):
                    return int(str(ep["bind_address"]).split(":")[-1])
        return None

    def get_camera_snapshot(self) -> dict[str, Any]:
        with self.device_channel.lock:
            alive = bool(self.device_channel.proc and self.device_channel.proc.poll() is None)
        port = self._resolve_camera_port()
        if not alive or not port:
            return {
                "online": False,
                "device_id": "iot-cam-01",
                "label": "Virtual IP Security Camera",
                "bind_address": None,
                "info": None,
            }
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/info", timeout=1.5) as resp:
                info = json.loads(resp.read().decode("utf-8"))
            return {
                "online": True,
                "device_id": "iot-cam-01",
                "label": "Virtual IP Security Camera",
                "bind_address": f"127.0.0.1:{port}",
                "info": info,
            }
        except Exception as exc:
            return {
                "online": False,
                "device_id": "iot-cam-01",
                "label": "Virtual IP Security Camera",
                "bind_address": f"127.0.0.1:{port}",
                "info": None,
                "error": str(exc),
            }

    def get_camera_frame(self) -> tuple[bytes | None, str]:
        port = self._resolve_camera_port()
        if not port:
            return None, "application/json"
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/frame.svg", timeout=1.5) as resp:
                return resp.read(), "image/svg+xml"
        except Exception:
            return None, "application/json"

    def trigger_camera_normal_traffic(self, count: int = 4) -> dict[str, Any]:
        with self.device_channel.lock:
            alive = bool(self.device_channel.proc and self.device_channel.proc.poll() is None)
        port = self._resolve_camera_port()
        if not alive or not port:
            raise RuntimeError("Virtual IP Security Camera is offline. Start the camera before sending HTTP traffic.")

        safe_count = max(1, min(20, int(count)))
        total_rx = 0
        for idx in range(1, safe_count + 1):
            path = "/shot.jpg" if idx % 2 == 1 else "/info"
            with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=1.5) as resp:
                body = resp.read()
            total_rx += len(body)
            ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            line = f"[{ts}] [NORMAL-HTTP #{idx}/{safe_count}] iot-cam-01 GET 127.0.0.1:{port}{path} -> 200 OK ({len(body)}B)"
            self.device_channel.append_line(line)
            self.test_channel.append_line(line)

        from app.services.detection.pipeline_service import get_detection_pipeline
        from app.simulation.processes.security_test_proc import _calibrate_benign_features
        from app.services.ml_model import inference
        from app.routers.monitoring import record_observed_telemetry

        mgr = inference.get_model_manager()
        features = _calibrate_benign_features(mgr)
        report = get_detection_pipeline().process_flow(
            features=features,
            metadata={
                "source": "virtual_lab",
                "scenario": "benign_baseline",
                "selected_scenario": "benign_baseline",
                "device_id": "iot-cam-01",
                "source_ip": "127.0.0.1 (iot-cam-01)",
                "destination_ip": f"127.0.0.1:{port}",
                "protocol": "TCP",
            },
            wait_for_agents=True,
        )
        det = report.get("detection", {}) if isinstance(report.get("detection"), dict) else {}
        risk = report.get("risk_assessment", {}) if isinstance(report.get("risk_assessment"), dict) else {}
        pred = det.get("prediction") or report.get("prediction", "Unknown")
        conf = float(det.get("confidence", report.get("confidence", 0.0)) or 0.0)
        s1 = float(det.get("stage1_probability", conf) or 0.0)
        s2 = float(det.get("stage2_probability", conf) or 0.0)
        risk_lbl = risk.get("risk_label") or report.get("risk_label") or "Low"
        risk_score = float(risk.get("risk_score", report.get("risk_score", 0.0)) or 0.0)
        result = {
            "incident_id": report.get("id") or report.get("incident_id"),
            "prediction": pred,
            "stage1_probability": round(s1, 4),
            "stage2_probability": round(s2, 4),
            "confidence": round(conf, 4),
            "risk_label": risk_lbl,
            "risk_score": round(risk_score, 2),
            "scenario": "benign_baseline",
            "selected_scenario": "benign_baseline",
            "device_id": "iot-cam-01",
            "source_ip": "127.0.0.1 (iot-cam-01)",
            "timestamp": report.get("timestamp"),
        }
        self.record_detection(result)
        record_observed_telemetry(
            "virtual_lab",
            packets=safe_count * 2,
            bytes_count=total_rx,
            flows_count=1,
            attacks=0 if pred == "Benign" else 1,
            metrics={
                "rate_pps": round(float(features.get("Rate", 0.0) or 0.0), 2),
                "prediction": pred,
                "confidence": round(conf, 4),
                "source_ip": "127.0.0.1 (iot-cam-01)",
            },
        )
        self.test_channel.append_line(
            f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] [CAMERA-FLOW] "
            f"Normal HTTP traffic evaluated -> ML={pred} (S1={s1:.2f}, Conf={conf:.2f}, Risk={risk_lbl})"
        )
        publish_event("lab_status", self.get_state())
        return {"requests_sent": safe_count, "bytes_received": total_rx, "detection": result}

    def start_security_test(
        self,
        scenario: str,
        count: int = 8,
        target_port: int | None = None,
        backend_url: str = "http://127.0.0.1:8000",
        target_device: str | None = None,
    ) -> dict[str, Any]:
        if scenario not in ALLOWED_SCENARIOS:
            raise ValueError(f"Scenario '{scenario}' is not allowlisted.")
        with self.test_channel.lock:
            if self.test_channel.proc and self.test_channel.proc.poll() is None:
                raise RuntimeError("A security test process is already running. Stop it first.")

        effective_device = target_device or ("iot-cam-01" if self.camera_only else "auto")

        # Resolve active simulator endpoint port if running, otherwise bounded loopback port
        resolved_port = target_port
        if not resolved_port:
            with self._meta_lock:
                if effective_device == "iot-cam-01":
                    for ep in self.endpoints:
                        if ep.get("device_id") == "iot-cam-01":
                            resolved_port = int(str(ep["bind_address"]).split(":")[-1])
                            break
                else:
                    for ep in self.endpoints:
                        if scenario in ("ddos_syn_burst", "port_scan_probe") and ep.get("device_id") == "iot-cam-01":
                            resolved_port = int(str(ep["bind_address"]).split(":")[-1])
                            break
                        if scenario in ("udp_flood_test", "mirai_c2_simulation") and ep.get("device_id") == "iot-plug-01":
                            resolved_port = int(str(ep["bind_address"]).split(":")[-1])
                            break
                        if scenario == "benign_baseline" and ep.get("device_id") == "iot-sensor-01":
                            resolved_port = int(str(ep["bind_address"]).split(":")[-1])
                            break
                if not resolved_port and self.endpoints:
                    resolved_port = int(str(self.endpoints[0]["bind_address"]).split(":")[-1])
        resolved_port = resolved_port or 18101

        safe_count = max(1, min(30, int(count)))
        self.test_channel.append_line(
            f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] [SYSTEM] Starting bounded test '{scenario}' (device={effective_device}, bursts={safe_count}, port={resolved_port})..."
        )
        cmd = [
            sys.executable,
            "-u",
            str(_TEST_PROC_SCRIPT),
            "--scenario", scenario,
            "--target-host", "127.0.0.1",
            "--target-port", str(resolved_port),
            "--target-device", effective_device,
            "--count", str(safe_count),
            "--backend-url", backend_url,
        ]
        return self._spawn_process(
            self.test_channel,
            cmd,
            scenario=scenario,
            extra_env={"KRONOS_LAB_INTERNAL_TOKEN": self.internal_token},
            max_runtime_seconds=get_settings().lab_max_test_runtime_seconds,
        )

    def execute_terminal_command(self, raw_command: str, backend_url: str = "http://127.0.0.1:8000") -> dict[str, Any]:
        """Parse and run a single strictly allowlisted kronos-lab CLI command cleanly."""
        cmd = (raw_command or "").strip()
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.test_channel.append_line(f"operator@kronos-lab:~$ {cmd}")

        if not cmd or len(cmd) > 160 or _SHELL_META_RE.search(cmd):
            msg = "[BLOCKED] Rejected syntax. Only single allowlisted 'kronos-lab' commands without shell operators are permitted."
            self.test_channel.append_line(f"[{ts}] {msg}")
            return {
                "accepted": False,
                "exit_code": 126,
                "command": cmd,
                "error": "Unsupported command syntax or forbidden shell metacharacters.",
                "output": [msg],
            }

        try:
            tokens = shlex.split(cmd, posix=True)
        except ValueError as err:
            msg = f"[BLOCKED] Invalid command quoting: {err}"
            self.test_channel.append_line(f"[{ts}] {msg}")
            return {
                "accepted": False,
                "exit_code": 126,
                "command": cmd,
                "error": msg,
                "output": [msg],
            }

        if not tokens:
            return {
                "accepted": False,
                "exit_code": 127,
                "command": cmd,
                "error": "Empty command.",
                "output": [],
            }

        # Normalize optional help / clear shortcuts
        if tokens == ["help"] or tokens == ["kronos-lab", "help"] or tokens == ["kronos-lab"]:
            lines = [
                "KRONOS PRISM Security Laboratory Shell (Restricted Allowlist)",
                "  kronos-lab help                   Show allowed laboratory commands",
                "  kronos-lab status                 Show live Virtual Camera & test status",
                "  kronos-lab camera start|stop|restart|traffic",
                "  kronos-lab baseline camera        Send normal camera baseline flow to ML",
                "  kronos-lab replay ddos            Bounded DDoS SYN flood scenario",
                "  kronos-lab replay udp-flood       Bounded UDP flood scenario",
                "  kronos-lab replay mirai           Bounded Mirai botnet scenario",
                "  kronos-lab replay recon           Bounded port-scan reconnaissance",
                "  kronos-lab replay pcap            16-packet loopback PCAP analysis",
                "  kronos-lab stop                   Stop active security test process",
                "  kronos-lab clear                  Clear terminal output",
            ]
            for line in lines:
                self.test_channel.append_line(line)
            return {"accepted": True, "exit_code": 0, "command": cmd, "output": lines, "state": self.get_state()}

        if tokens == ["clear"] or tokens == ["kronos-lab", "clear"]:
            self.clear_logs("test")
            return {"accepted": True, "exit_code": 0, "command": cmd, "action": "clear", "output": [], "state": self.get_state()}

        if tokens[0] != "kronos-lab":
            msg = f"[REJECTED] '{tokens[0]}' is not permitted. Only 'kronos-lab' lab commands are allowed (try 'kronos-lab help')."
            self.test_channel.append_line(f"[{ts}] {msg}")
            return {
                "accepted": False,
                "exit_code": 127,
                "command": cmd,
                "error": msg,
                "output": [msg],
            }

        sub = tokens[1] if len(tokens) > 1 else "help"
        rest = tokens[2:]

        if sub == "status" and not rest:
            st = self.get_state()
            cam = st["device_process"]
            tst = st["test_process"]
            cam_ep = st["endpoints"][0]["bind_address"] if st["endpoints"] else "offline"
            lines = [
                f"[STATUS] Camera: {cam['status']} | Endpoint: {cam_ep} | Heartbeats: {st['counters'].get('heartbeats', 0)}",
                f"[STATUS] Security Test: {tst['status']} (scenario={tst.get('scenario') or 'idle'}, exit={tst.get('exit_code')})",
                f"[STATUS] Recorded detections in session: {len(st.get('live_detections', []))}",
            ]
            for line in lines:
                self.test_channel.append_line(line)
            return {"accepted": True, "exit_code": 0, "command": cmd, "output": lines, "state": st}

        if sub == "stop" and not rest:
            st = self.stop_security_test()
            line = f"[{ts}] [STOP] Active security test process stopped cleanly."
            self.test_channel.append_line(line)
            return {"accepted": True, "exit_code": 0, "command": cmd, "output": [line], "state": st}

        if sub == "camera" and len(rest) == 1:
            op = rest[0]
            if op == "start":
                st = self.start_device_simulator(camera_only=True)
                line = f"[{ts}] [CAMERA] Virtual IP Security Camera started."
                self.test_channel.append_line(line)
                return {"accepted": True, "exit_code": 0, "command": cmd, "output": [line], "state": st}
            if op == "stop":
                st = self.stop_device_simulator()
                line = f"[{ts}] [CAMERA] Virtual IP Security Camera stopped."
                self.test_channel.append_line(line)
                return {"accepted": True, "exit_code": 0, "command": cmd, "output": [line], "state": st}
            if op == "restart":
                st = self.restart_device_simulator(camera_only=True)
                line = f"[{ts}] [CAMERA] Virtual IP Security Camera restarted."
                self.test_channel.append_line(line)
                return {"accepted": True, "exit_code": 0, "command": cmd, "output": [line], "state": st}
            if op == "traffic":
                try:
                    res = self.trigger_camera_normal_traffic(count=4)
                    return {"accepted": True, "exit_code": 0, "command": cmd, "output": ["Normal HTTP camera traffic processed."], "result": res, "state": self.get_state()}
                except RuntimeError as err:
                    msg = f"[ERROR] {err}"
                    self.test_channel.append_line(msg)
                    return {"accepted": False, "exit_code": 409, "command": cmd, "error": str(err), "output": [msg]}

        # Parse optional --count N for baseline / replay
        burst_count = 6
        target_arg = rest[0] if rest else ""
        if len(rest) == 3 and rest[1] == "--count":
            try:
                burst_count = max(1, min(30, int(rest[2])))
            except ValueError:
                msg = "[REJECTED] --count must be an integer between 1 and 30."
                self.test_channel.append_line(msg)
                return {"accepted": False, "exit_code": 2, "command": cmd, "error": msg, "output": [msg]}
        elif len(rest) not in (1,):
            msg = f"[REJECTED] Invalid arguments for 'kronos-lab {sub}'. Type 'kronos-lab help'."
            self.test_channel.append_line(msg)
            return {"accepted": False, "exit_code": 127, "command": cmd, "error": msg, "output": [msg]}

        scenario: str | None = None
        if sub == "baseline" and target_arg == "camera":
            scenario = "benign_baseline"
        elif sub == "replay" and target_arg in _REPLAY_SCENARIO_MAP:
            scenario = _REPLAY_SCENARIO_MAP[target_arg]

        if not scenario:
            msg = f"[REJECTED] Unrecognized command '{cmd}'. Type 'kronos-lab help' for allowed scenarios."
            self.test_channel.append_line(f"[{ts}] {msg}")
            return {"accepted": False, "exit_code": 127, "command": cmd, "error": msg, "output": [msg]}

        try:
            st = self.start_security_test(
                scenario=scenario,
                count=1 if scenario == "pcap_scenario_replay" else burst_count,
                backend_url=backend_url,
                target_device="iot-cam-01",
            )
            msg = f"[{ts}] [EXEC] Launched '{scenario}' against Virtual IP Camera (iot-cam-01)."
            return {"accepted": True, "exit_code": 0, "command": cmd, "scenario": scenario, "output": [msg], "state": st}
        except RuntimeError as err:
            msg = f"[BUSY] {err}"
            self.test_channel.append_line(msg)
            return {"accepted": False, "exit_code": 409, "command": cmd, "error": str(err), "output": [msg]}

    def stop_security_test(self) -> dict[str, Any]:
        with self.test_channel.lock:
            proc = self.test_channel.proc
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3.0)
            except subprocess.TimeoutExpired:
                proc.kill()
        with self.test_channel.lock:
            self.test_channel.status = "stopped"
        publish_event("lab_status", self.get_state())
        return self.get_state()

    def clear_logs(self, channel: str) -> None:
        ch = self.device_channel if channel == "device" else self.test_channel
        with ch.lock:
            ch.lines.clear()

    def get_logs(self, channel: str) -> list[str]:
        ch = self.device_channel if channel == "device" else self.test_channel
        with ch.lock:
            return list(ch.lines)

    def record_detection(self, item: dict[str, Any]) -> None:
        with self._meta_lock:
            self.live_detections.appendleft(item)

    def get_state(self) -> dict[str, Any]:
        def _ch_info(ch: _ManagedChannel) -> dict[str, Any]:
            with ch.lock:
                alive = bool(ch.proc and ch.proc.poll() is None)
                return {
                    "status": "running" if alive else ch.status,
                    "pid": ch.pid if alive else None,
                    "started_at": ch.started_at,
                    "stopped_at": ch.stopped_at,
                    "exit_code": ch.exit_code,
                    "scenario": ch.scenario,
                    "line_count": len(ch.lines),
                }

        with self._meta_lock:
            eps = list(self.endpoints)
            cnt = dict(self.counters)
            dets = list(self.live_detections)[:30]
            cam_only = self.camera_only

        return {
            "session_id": self.session_id,
            "camera_only": cam_only,
            "device_process": _ch_info(self.device_channel),
            "test_process": _ch_info(self.test_channel),
            "endpoints": eps,
            "counters": cnt,
            "live_detections": dets,
            "allowed_scenarios": list(ALLOWED_SCENARIOS),
            "allowed_commands": LAB_TERMINAL_COMMANDS,
        }

    async def stream_websocket(self, channel: str, websocket: WebSocket) -> None:
        ch = self.device_channel if channel == "device" else self.test_channel
        loop = asyncio.get_running_loop()
        q: asyncio.Queue[str] = asyncio.Queue(maxsize=1000)

        with ch.lock:
            history = list(ch.lines)[-250:]
            ch.subscribers.add((loop, q))

        try:
            for line in history:
                await websocket.send_text(line)
            while True:
                try:
                    line = await asyncio.wait_for(q.get(), timeout=15.0)
                    await websocket.send_text(line)
                except asyncio.TimeoutError:
                    # Keep WebSocket alive with clean heartbeat frame
                    await websocket.send_text("")
        finally:
            with ch.lock:
                ch.subscribers.discard((loop, q))


_LAB_MANAGER: LabProcessManager | None = None


def get_lab_process_manager() -> LabProcessManager:
    global _LAB_MANAGER
    if _LAB_MANAGER is None:
        _LAB_MANAGER = LabProcessManager()
    return _LAB_MANAGER
