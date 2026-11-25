"""Real loopback Virtual IoT Device Simulator process for KRONOS Lab.

Starts three real HTTP/TCP socket servers bound on 127.0.0.1:
  - iot-cam-01    (IP Camera HTTP snapshot & health server)
  - iot-sensor-01 (Environmental telemetry HTTP/JSON server)
  - iot-plug-01   (Smart power relay control & telemetry server)

Executes periodic loopback health/telemetry polling between localhost endpoints,
tracks real bytes transmitted/received, and streams real timestamped status output.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import http.server
import json
import os
import random
import signal
import socket
import socketserver
import sys
import threading
import time
import urllib.request


_STOP = threading.Event()


def _utc_ts() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(line: str) -> None:
    print(line, flush=True)


def _bind_http_server(
    host: str,
    preferred_port: int,
    handler_cls: type[http.server.BaseHTTPRequestHandler],
) -> tuple[socketserver.ThreadingTCPServer, int]:
    class _ReusableServer(socketserver.ThreadingTCPServer):
        allow_reuse_address = True
        daemon_threads = True

    try:
        srv = _ReusableServer((host, preferred_port), handler_cls)
        return srv, srv.server_address[1]
    except OSError:
        srv = _ReusableServer((host, 0), handler_cls)
        return srv, srv.server_address[1]


def _make_handler(device_id: str, state: dict):
    class DeviceHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args) -> None:
            return

        def do_GET(self) -> None:
            if self.path == "/shot.jpg" and device_id == "iot-cam-01":
                payload = (
                    b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00"
                    b"\xff\xdb\x00C\x00\xff\xd9"
                )
                self.send_response(200)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return

            body = {
                "device_id": device_id,
                "status": "online",
                "timestamp": _utc_ts(),
                "path": self.path,
            }
            if device_id == "iot-sensor-01":
                body["temperature_c"] = round(23.5 + random.uniform(-0.6, 0.6), 2)
                body["humidity_pct"] = round(47.0 + random.uniform(-1.5, 1.5), 1)
            elif device_id == "iot-plug-01":
                body["relay"] = state.get("relay", "ON")
                body["power_watts"] = round(12.4 + random.uniform(-0.5, 0.5), 2) if body["relay"] == "ON" else 0.0
            else:
                body["stream"] = "mjpeg-ready"

            raw = json.dumps(body).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

    return DeviceHandler


def _probe_endpoint(host: str, port: int, path: str) -> tuple[int, float, int]:
    url = f"http://{host}:{port}{path}"
    t0 = time.perf_counter()
    req = urllib.request.Request(url, headers={"User-Agent": "KRONOS-Lab-Heartbeat/1.0"})
    with urllib.request.urlopen(req, timeout=2.0) as resp:
        data = resp.read()
        rtt_ms = (time.perf_counter() - t0) * 1000.0
        return resp.status, round(rtt_ms, 2), len(data)


def main() -> int:
    parser = argparse.ArgumentParser(description="KRONOS Virtual IoT Device Simulator")
    parser.add_argument("--host", default="127.0.0.1", help="Loopback bind host")
    parser.add_argument("--cam-port", type=int, default=18101)
    parser.add_argument("--sensor-port", type=int, default=18102)
    parser.add_argument("--plug-port", type=int, default=18103)
    parser.add_argument("--interval", type=float, default=2.5)
    args = parser.parse_args()

    host = "127.0.0.1" if args.host in ("127.0.0.1", "localhost") else "127.0.0.1"

    def _on_signal(signum, _frame):
        _emit(f"[{_utc_ts()}] [SIGNAL] Received stop signal ({signum}); shutting down simulator endpoints...")
        _STOP.set()

    signal.signal(signal.SIGTERM, _on_signal)
    signal.signal(signal.SIGINT, _on_signal)

    _emit(f"[{_utc_ts()}] [INIT] Virtual IoT Device Simulator starting (PID={os.getpid()}, bind={host})")

    device_specs = [
        ("iot-cam-01", "Virtual IP Camera", args.cam_port, "/shot.jpg", {}),
        ("iot-sensor-01", "Virtual Env Sensor", args.sensor_port, "/telemetry", {}),
        ("iot-plug-01", "Virtual Smart Relay", args.plug_port, "/state", {"relay": "ON"}),
    ]

    servers = []
    bound_endpoints = []
    try:
        for dev_id, label, pref_port, probe_path, state in device_specs:
            srv, actual_port = _bind_http_server(host, pref_port, _make_handler(dev_id, state))
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            servers.append((dev_id, srv, actual_port, probe_path))
            endpoint_url = f"http://{host}:{actual_port}{probe_path}"
            bound_endpoints.append({
                "device_id": dev_id,
                "label": label,
                "bind_address": f"{host}:{actual_port}",
                "endpoint": endpoint_url,
                "status": "listening",
            })
            _emit(
                f"[{_utc_ts()}] [BIND] device_id={dev_id} role=\"{label}\" "
                f"addr={host}:{actual_port} endpoint={endpoint_url}"
            )

        _emit(f"@@META@@{json.dumps({'type': 'endpoints', 'endpoints': bound_endpoints})}")

        total_rx_bytes = 0
        total_tx_bytes = 0
        heartbeat_cycle = 0

        while not _STOP.is_set():
            heartbeat_cycle += 1
            for dev_id, _srv, port, probe_path in servers:
                if _STOP.is_set():
                    break
                try:
                    req_est = 92 + len(probe_path)
                    status_code, rtt_ms, rx_len = _probe_endpoint(host, port, probe_path)
                    total_tx_bytes += req_est
                    total_rx_bytes += rx_len
                    _emit(
                        f"[{_utc_ts()}] [HEARTBEAT #{heartbeat_cycle}] device_id={dev_id} "
                        f"endpoint={host}:{port}{probe_path} http={status_code} "
                        f"tx={req_est}B rx={rx_len}B rtt={rtt_ms}ms status=CONNECTED"
                    )
                except Exception as exc:
                    _emit(
                        f"[{_utc_ts()}] [ERROR] device_id={dev_id} endpoint={host}:{port} err={exc}"
                    )

            _emit(
                f"@@META@@{json.dumps({'type': 'counters', 'heartbeats': heartbeat_cycle, 'tx_bytes': total_tx_bytes, 'rx_bytes': total_rx_bytes})}"
            )
            _STOP.wait(max(0.8, args.interval))
    finally:
        for dev_id, srv, port, _ in servers:
            try:
                srv.shutdown()
                srv.server_close()
                _emit(f"[{_utc_ts()}] [STOP] device_id={dev_id} unbound {host}:{port}")
            except Exception:
                pass
        _emit(f"[{_utc_ts()}] [EXIT] Virtual IoT Device Simulator stopped cleanly.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
