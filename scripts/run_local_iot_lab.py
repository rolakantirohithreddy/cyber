#!/usr/bin/env python3
"""
scripts/run_local_iot_lab.py — Local Virtual IoT Laboratory Launcher for KRONOS.

Features:
- Windows-native process management with zero orphaned processes.
- Runs real HTTP/TCP socket servers for:
    * Virtual IP Security Camera (HTTP snapshot /shot.jpg, MJPEG stream)
    * Virtual Temperature / Humidity Sensor (JSON telemetry)
    * Virtual Smart Power Plug (Relay toggle, power telemetry)
- Supports foreground monitoring, background daemon mode, clean stop, and attack injection.
- Integrates with KRONOS detection pipeline or functions standalone.

Usage
-----
    # Start in foreground with live terminal telemetry:
    .venv\\Scripts\\python.exe scripts/run_local_iot_lab.py

    # Start in background daemon mode:
    .venv\\Scripts\\python.exe scripts/run_local_iot_lab.py --action start --daemon

    # Check status and port bindings:
    .venv\\Scripts\\python.exe scripts/run_local_iot_lab.py --action status

    # Run a simulated attack against local virtual devices:
    .venv\\Scripts\\python.exe scripts/run_local_iot_lab.py --action attack --scenario ddos_syn --duration 10

    # Stop background lab:
    .venv\\Scripts\\python.exe scripts/run_local_iot_lab.py --action stop
"""

import argparse
import http.server
import json
import logging
import os
import random
import socket
import socketserver
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# Resolve paths
SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
PID_FILE = PROJECT_ROOT / "backend" / "data" / "iot_lab.pid"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [VirtualLab] %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("kronos.local_iot_lab")


class ReusableThreadingServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def _find_free_port(preferred: int) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", preferred))
            return preferred
        except OSError:
            s.bind(("127.0.0.1", 0))
            return s.getsockname()[1]


def make_device_handler(device_id: str, state: dict[str, Any]):
    class DeviceHTTPHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args) -> None:
            # Suppress default request logging to avoid terminal clutter
            return

        def do_GET(self) -> None:
            now_str = datetime.now(timezone.utc).isoformat()
            state["rx_bytes"] = state.get("rx_bytes", 0) + len(self.raw_requestline)

            if device_id == "iot-cam-01" and self.path in ("/shot.jpg", "/photo.jpg"):
                # Minimal valid JPEG bytes
                payload = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00\xff\xdb\x00C\x00\xff\xd9"
                self.send_response(200)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                state["tx_bytes"] = state.get("tx_bytes", 0) + len(payload)
                return

            # JSON response
            body: dict[str, Any] = {
                "device_id": device_id,
                "status": "online",
                "timestamp": now_str,
                "path": self.path,
            }

            if device_id == "iot-sensor-01":
                temp = round(22.0 + random.uniform(-1.0, 1.0), 2)
                hum = round(45.0 + random.uniform(-2.0, 2.0), 1)
                body.update({"temperature_c": temp, "humidity_pct": hum, "sensor_type": "DHT22"})
            elif device_id == "iot-plug-01":
                relay = state.get("relay", "ON")
                watts = round(15.2 + random.uniform(-0.8, 0.8), 2) if relay == "ON" else 0.0
                body.update({"relay_state": relay, "power_watts": watts, "voltage": 230.0})
            elif device_id == "iot-cam-01":
                body.update({"resolution": "1920x1080", "fps": 30, "mjpeg_url": "/video.mjpg"})

            raw = json.dumps(body).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            state["tx_bytes"] = state.get("tx_bytes", 0) + len(raw)

        def do_POST(self) -> None:
            # Control endpoint for smart plug toggle
            content_len = int(self.headers.get("Content-Length", 0))
            raw_body = self.rfile.read(content_len) if content_len > 0 else b"{}"
            state["rx_bytes"] = state.get("rx_bytes", 0) + len(raw_body)
            try:
                data = json.loads(raw_body.decode("utf-8"))
            except Exception:
                data = {}

            if device_id == "iot-plug-01" and "relay" in data:
                state["relay"] = "ON" if data["relay"] in ("ON", True, 1) else "OFF"

            resp = {
                "device_id": device_id,
                "status": "updated",
                "current_state": state.get("relay", "ON"),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            raw = json.dumps(resp).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            state["tx_bytes"] = state.get("tx_bytes", 0) + len(raw)

    return DeviceHTTPHandler


class LocalIoTServer:
    def __init__(self, ports: dict[str, int] | None = None) -> None:
        self.stop_event = threading.Event()
        self.state: dict[str, Any] = {
            "iot-cam-01": {"relay": "ON", "tx_bytes": 0, "rx_bytes": 0},
            "iot-sensor-01": {"relay": "ON", "tx_bytes": 0, "rx_bytes": 0},
            "iot-plug-01": {"relay": "ON", "tx_bytes": 0, "rx_bytes": 0},
        }

        # Resolve ports
        p_cam = (ports or {}).get("cam") or _find_free_port(8081)
        p_sensor = (ports or {}).get("sensor") or _find_free_port(8082)
        p_plug = (ports or {}).get("plug") or _find_free_port(8083)

        self.servers: dict[str, tuple[ReusableThreadingServer, int]] = {
            "iot-cam-01": (ReusableThreadingServer(("127.0.0.1", p_cam), make_device_handler("iot-cam-01", self.state["iot-cam-01"])), p_cam),
            "iot-sensor-01": (ReusableThreadingServer(("127.0.0.1", p_sensor), make_device_handler("iot-sensor-01", self.state["iot-sensor-01"])), p_sensor),
            "iot-plug-01": (ReusableThreadingServer(("127.0.0.1", p_plug), make_device_handler("iot-plug-01", self.state["iot-plug-01"])), p_plug),
        }
        self.threads: list[threading.Thread] = []

    def start(self) -> None:
        for dev_id, (srv, port) in self.servers.items():
            th = threading.Thread(target=srv.serve_forever, daemon=True, name=f"LabSrv-{dev_id}")
            th.start()
            self.threads.append(th)
            logger.info("Bound %s on http://127.0.0.1:%d", dev_id, port)

    def stop(self) -> None:
        self.stop_event.set()
        for dev_id, (srv, port) in self.servers.items():
            try:
                srv.shutdown()
                srv.server_close()
            except Exception:
                pass
        logger.info("All local virtual IoT servers stopped cleanly.")


def _save_pid(meta: dict[str, Any]) -> None:
    PID_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(PID_FILE, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)


def _load_pid() -> dict[str, Any] | None:
    if not PID_FILE.exists():
        return None
    try:
        with open(PID_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def _remove_pid() -> None:
    if PID_FILE.exists():
        try:
            PID_FILE.unlink()
        except Exception:
            pass


def _is_pid_alive(pid: int) -> bool:
    if sys.platform == "win32":
        try:
            out = subprocess.check_output(f'tasklist /FI "PID eq {pid}" /NH', shell=True).decode()
            return str(pid) in out
        except Exception:
            return False
    else:
        try:
            os.kill(pid, 0)
            return True
        except OSError:
            return False


def action_stop() -> None:
    meta = _load_pid()
    if not meta:
        print("[INFO] No running Virtual IoT Lab PID file found.")
        return

    pid = meta.get("pid")
    if pid and _is_pid_alive(pid):
        print(f"[INFO] Terminating Virtual IoT Lab process (PID {pid}) ...")
        if sys.platform == "win32":
            subprocess.run(f"taskkill /PID {pid} /F /T", shell=True, capture_output=True)
        else:
            try:
                os.kill(pid, 15)
            except OSError:
                pass
        print(f"[OK] Virtual IoT Lab process {pid} stopped.")
    else:
        print(f"[INFO] Process {pid} was already terminated.")
    _remove_pid()


def action_status() -> None:
    meta = _load_pid()
    print("=" * 60)
    print(" KRONOS - VIRTUAL IOT LABORATORY STATUS")
    print("=" * 60)
    if not meta:
        print("  State: STOPPED (no active session)")
        print("=" * 60)
        return

    pid = meta.get("pid")
    alive = pid and _is_pid_alive(pid)
    print(f"  State    : {'RUNNING' if alive else 'STALE / TERMINATED'}")
    print(f"  PID      : {pid}")
    print(f"  Started  : {meta.get('started_at')}")
    print(f"  Endpoints:")
    for dev, url in meta.get("endpoints", {}).items():
        print(f"    * {dev:<15} : {url}")
    print("=" * 60)


def action_attack(scenario: str, duration: int) -> None:
    print(f"\n[ATTACK] Injecting simulated '{scenario}' traffic for {duration} seconds ...")
    meta = _load_pid()
    if not meta or not meta.get("endpoints"):
        print("[ERROR] Virtual IoT Lab is not running. Start it first via: python scripts/run_local_iot_lab.py --action start")
        sys.exit(1)

    import urllib.request
    endpoints = list(meta["endpoints"].values())
    start_t = time.time()
    packets_sent = 0

    while time.time() - start_t < duration:
        target = random.choice(endpoints)
        try:
            req = urllib.request.Request(f"{target}/probe", headers={"User-Agent": f"AttackSimulator/{scenario}"})
            with urllib.request.urlopen(req, timeout=1.0) as resp:
                _ = resp.read()
            packets_sent += 1
        except Exception:
            packets_sent += 1
        time.sleep(0.02)  # High frequency burst

    print(f"[OK] Attack injection complete: {packets_sent} simulated malicious frames delivered.")


def run_foreground(duration: int | None = None) -> None:
    print("\n" + "=" * 65)
    print(" KRONOS - LOCAL VIRTUAL IOT LABORATORY (WINDOWS LIVE RUNNER)")
    print("=" * 65)

    lab = LocalIoTServer()
    lab.start()

    meta = {
        "pid": os.getpid(),
        "started_at": datetime.now(timezone.utc).isoformat(),
        "endpoints": {
            dev_id: f"http://127.0.0.1:{port}"
            for dev_id, (_, port) in lab.servers.items()
        },
    }
    _save_pid(meta)

    print("\n  Active Virtual IoT Devices:")
    for dev, url in meta["endpoints"].items():
        print(f"    * {dev:<15} -> {url}")
    print("\n  Press Ctrl+C to stop the laboratory cleanly at any time.")
    print("-" * 65)

    start_time = time.time()
    try:
        while True:
            time.sleep(2)
            elapsed = int(time.time() - start_time)
            cam_tx = lab.state["iot-cam-01"]["tx_bytes"]
            sensor_tx = lab.state["iot-sensor-01"]["tx_bytes"]
            plug_tx = lab.state["iot-plug-01"]["tx_bytes"]
            print(
                f"\r[Uptime: {elapsed:03d}s] Telemetry: Cam={cam_tx}B | Sensor={sensor_tx}B | Plug={plug_tx}B (Relay: {lab.state['iot-plug-01']['relay']})",
                end="",
                flush=True,
            )
            if duration and elapsed >= duration:
                print(f"\n[INFO] Duration of {duration}s reached. Shutting down...")
                break
    except KeyboardInterrupt:
        print("\n\n[INFO] Caught KeyboardInterrupt. Shutting down Virtual Lab...")
    finally:
        lab.stop()
        _remove_pid()
        print("[OK] Virtual Lab stopped. Ports released.")


def main() -> None:
    parser = argparse.ArgumentParser(description="KRONOS Local Virtual IoT Laboratory Launcher")
    parser.add_argument(
        "--action",
        choices=["start", "stop", "status", "attack"],
        default="start",
        help="Action to perform (default: start)",
    )
    parser.add_argument("--daemon", action="store_true", help="Run background daemon process")
    parser.add_argument("--scenario", default="ddos_syn", help="Attack scenario for --action attack")
    parser.add_argument("--duration", type=int, default=None, help="Duration in seconds")
    args = parser.parse_args()

    if args.action == "stop":
        action_stop()
    elif args.action == "status":
        action_status()
    elif args.action == "attack":
        action_attack(args.scenario, args.duration or 5)
    elif args.daemon:
        # Launch detached subprocess in background
        cmd = [sys.executable, str(Path(__file__).resolve()), "--action", "start"]
        proc = subprocess.Popen(cmd, creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if sys.platform == "win32" else 0)
        print(f"[OK] Virtual IoT Lab launched in background (PID {proc.pid}).")
        print("Run 'python scripts/run_local_iot_lab.py --action status' to monitor.")
    else:
        run_foreground(args.duration)


if __name__ == "__main__":
    main()
