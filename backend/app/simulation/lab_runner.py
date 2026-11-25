"""Real subprocess lifecycle manager and WebSocket output streamer for KRONOS Virtual IoT Lab."""

from __future__ import annotations

import asyncio
from collections import deque
from datetime import datetime, timezone
import json
import logging
import os
import secrets
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import WebSocket

from app.services.events import publish_event
from app.simulation.processes.security_test_proc import ALLOWED_SCENARIOS

logger = logging.getLogger("kronos.lab_runner")

_PROCESSES_DIR = Path(__file__).resolve().parent / "processes"
_DEVICE_PROC_SCRIPT = _PROCESSES_DIR / "virtual_iot_devices_proc.py"
_TEST_PROC_SCRIPT = _PROCESSES_DIR / "security_test_proc.py"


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

    def start_device_simulator(self) -> dict[str, Any]:
        with self.device_channel.lock:
            if self.device_channel.proc and self.device_channel.proc.poll() is None:
                return {"already_running": True, **self.get_state()}
        with self._meta_lock:
            self.session_id = str(uuid4())
            self.endpoints = []
            self.counters = {"heartbeats": 0, "tx_bytes": 0, "rx_bytes": 0}

        self.device_channel.append_line(
            f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] [SYSTEM] Launching real Virtual IoT Device Simulator process..."
        )
        cmd = [sys.executable, "-u", str(_DEVICE_PROC_SCRIPT), "--host", "127.0.0.1"]
        return self._spawn_process(self.device_channel, cmd, scenario="virtual_iot_devices")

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

    def restart_device_simulator(self) -> dict[str, Any]:
        self.stop_device_simulator()
        time.sleep(0.2)
        return self.start_device_simulator()

    def start_security_test(
        self,
        scenario: str,
        count: int = 8,
        target_port: int | None = None,
        backend_url: str = "http://127.0.0.1:8000",
    ) -> dict[str, Any]:
        if scenario not in ALLOWED_SCENARIOS:
            raise ValueError(f"Scenario '{scenario}' is not allowlisted.")
        with self.test_channel.lock:
            if self.test_channel.proc and self.test_channel.proc.poll() is None:
                raise RuntimeError("A security test process is already running. Stop it first.")

        # Resolve active simulator endpoint port if running, otherwise bounded loopback port
        resolved_port = target_port
        if not resolved_port:
            with self._meta_lock:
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
            f"[{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}] [SYSTEM] Starting bounded test '{scenario}' (bursts={safe_count}, port={resolved_port})..."
        )
        cmd = [
            sys.executable,
            "-u",
            str(_TEST_PROC_SCRIPT),
            "--scenario", scenario,
            "--target-host", "127.0.0.1",
            "--target-port", str(resolved_port),
            "--count", str(safe_count),
            "--backend-url", backend_url,
        ]
        return self._spawn_process(
            self.test_channel,
            cmd,
            scenario=scenario,
            extra_env={"KRONOS_LAB_INTERNAL_TOKEN": self.internal_token},
        )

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

        return {
            "session_id": self.session_id,
            "device_process": _ch_info(self.device_channel),
            "test_process": _ch_info(self.test_channel),
            "endpoints": eps,
            "counters": cnt,
            "live_detections": dets,
            "allowed_scenarios": list(ALLOWED_SCENARIOS),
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
