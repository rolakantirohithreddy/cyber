"""Real loopback Single-Device Virtual IP Security Camera process for KRONOS Lab.

Starts one real HTTP server bound on 127.0.0.1 representing the KRONOS Virtual
IP Security Camera (`iot-cam-01`):
  - GET /         -> Camera status & metadata JSON
  - GET /info     -> Camera status, firmware, FPS, request count & last client IP
  - GET /health   -> Readiness JSON probe
  - GET /shot.jpg -> Valid JPEG snapshot bytes
  - GET /frame.svg -> Live dynamic SVG preview frame showing camera clock & counter

Executes periodic loopback camera health & snapshot polling so real HTTP bytes
traverse 127.0.0.1 and appear cleanly in the Camera Console (`xterm.js`).
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import http.server
import json
import os
import signal
import socketserver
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


def _make_camera_handler(state: dict, lock: threading.Lock, started_monotonic: float):
    class VirtualCameraHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args) -> None:
            return

        def do_GET(self) -> None:
            client_ip = self.client_address[0] if self.client_address else "127.0.0.1"
            with lock:
                state["requests_served"] += 1
                state["last_client_ip"] = client_ip
                state["last_request_path"] = self.path
                req_no = state["requests_served"]

            path = self.path.split("?")[0]
            if path == "/shot.jpg":
                payload = (
                    b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00"
                    b"\xff\xdb\x00C\x00\xff\xd9"
                )
                self.send_response(200)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(payload)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(payload)
                return

            if path == "/health":
                raw = json.dumps({
                    "ok": True,
                    "device_id": "iot-cam-01",
                    "status": "online",
                    "timestamp": _utc_ts(),
                }).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return

            if path == "/frame.svg":
                uptime = round(time.monotonic() - started_monotonic, 1)
                ts_label = _utc_ts()
                svg = (
                    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">'
                    f'<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">'
                    f'<stop offset="0%" stop-color="#191923"/><stop offset="100%" stop-color="#29293D"/></linearGradient></defs>'
                    f'<rect width="640" height="360" fill="url(#bg)"/>'
                    f'<circle cx="520" cy="70" r="85" fill="#7038F5" fill-opacity="0.24"/>'
                    f'<circle cx="140" cy="290" r="95" fill="#50B5A4" fill-opacity="0.18"/>'
                    f'<rect x="28" y="28" width="584" height="304" rx="16" fill="none" stroke="#8657FF" stroke-opacity="0.45"/>'
                    f'<circle cx="56" cy="58" r="6" fill="#50B5A4"/>'
                    f'<text x="72" y="63" fill="#F5F3FF" font-family="sans-serif" font-size="14" font-weight="bold">CAM-01 LOOPBACK FEED // ONLINE</text>'
                    f'<text x="56" y="160" fill="#B6B5CC" font-family="monospace" font-size="15">Host: 127.0.0.1 | Model: KRONOS-CAM-HD1</text>'
                    f'<text x="56" y="190" fill="#50B5A4" font-family="monospace" font-size="15">Frames &amp; HTTP Requests Served: {req_no}</text>'
                    f'<text x="56" y="220" fill="#43AFE4" font-family="monospace" font-size="15">Uptime: {uptime}s | UTC: {ts_label}</text>'
                    f'</svg>'
                ).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "image/svg+xml")
                self.send_header("Content-Length", str(len(svg)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(svg)
                return

            uptime = round(time.monotonic() - started_monotonic, 1)
            body = {
                "device_id": "iot-cam-01",
                "label": "Virtual IP Security Camera",
                "model": "KRONOS-CAM-HD1",
                "firmware": "v2.4.1-lab",
                "status": "online",
                "stream": "mjpeg-ready",
                "stream_fps": 15,
                "uptime_seconds": uptime,
                "requests_served": req_no,
                "last_client_ip": state.get("last_client_ip", "127.0.0.1"),
                "last_path": path,
                "timestamp": _utc_ts(),
            }
            raw = json.dumps(body).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

    return VirtualCameraHandler


def _probe_endpoint(host: str, port: int, path: str) -> tuple[int, float, int]:
    url = f"http://{host}:{port}{path}"
    t0 = time.perf_counter()
    req = urllib.request.Request(url, headers={"User-Agent": "KRONOS-Camera-Daemon/2.0"})
    with urllib.request.urlopen(req, timeout=2.0) as resp:
        data = resp.read()
        rtt_ms = (time.perf_counter() - t0) * 1000.0
        return resp.status, round(rtt_ms, 2), len(data)


def main() -> int:
    parser = argparse.ArgumentParser(description="KRONOS Single-Device Virtual IP Camera")
    parser.add_argument("--host", default="127.0.0.1", help="Loopback bind host")
    parser.add_argument("--cam-port", type=int, default=18101)
    parser.add_argument("--interval", type=float, default=2.5)
    args = parser.parse_args()

    host = "127.0.0.1" if args.host in ("127.0.0.1", "localhost") else "127.0.0.1"

    def _on_signal(signum, _frame):
        _emit(f"[{_utc_ts()}] [SIGNAL] Camera daemon received stop ({signum}); releasing socket...")
        _STOP.set()

    signal.signal(signal.SIGTERM, _on_signal)
    signal.signal(signal.SIGINT, _on_signal)

    state = {"requests_served": 0, "last_client_ip": "127.0.0.1", "last_request_path": "/"}
    lock = threading.Lock()
    started_monotonic = time.monotonic()

    _emit(f"[{_utc_ts()}] [INIT] Virtual IP Security Camera booting (PID={os.getpid()}, bind={host})")

    srv, actual_port = _bind_http_server(
        host, args.cam_port, _make_camera_handler(state, lock, started_monotonic)
    )
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()

    shot_url = f"http://{host}:{actual_port}/shot.jpg"
    info_url = f"http://{host}:{actual_port}/info"
    health_url = f"http://{host}:{actual_port}/health"

    bound_endpoints = [
        {
            "device_id": "iot-cam-01",
            "label": "Virtual IP Security Camera",
            "bind_address": f"{host}:{actual_port}",
            "endpoint": shot_url,
            "info_url": info_url,
            "health_url": health_url,
            "status": "listening",
        }
    ]
    _emit(
        f"[{_utc_ts()}] [BIND] camera=iot-cam-01 addr={host}:{actual_port} "
        f"endpoints=[/shot.jpg, /info, /health, /frame.svg]"
    )
    _emit(f"@@META@@{json.dumps({'type': 'endpoints', 'endpoints': bound_endpoints})}")

    total_rx_bytes = 0
    total_tx_bytes = 0
    heartbeat_cycle = 0

    try:
        while not _STOP.is_set():
            heartbeat_cycle += 1
            for probe_path in ("/shot.jpg", "/info"):
                if _STOP.is_set():
                    break
                try:
                    req_est = 94 + len(probe_path)
                    status_code, rtt_ms, rx_len = _probe_endpoint(host, actual_port, probe_path)
                    total_tx_bytes += req_est
                    total_rx_bytes += rx_len
                    with lock:
                        req_served = state["requests_served"]
                    _emit(
                        f"[{_utc_ts()}] [CAMERA #{heartbeat_cycle}] iot-cam-01 "
                        f"GET {host}:{actual_port}{probe_path} http={status_code} "
                        f"tx={req_est}B rx={rx_len}B rtt={rtt_ms}ms total_reqs={req_served}"
                    )
                except Exception as exc:
                    _emit(
                        f"[{_utc_ts()}] [CAMERA ERROR] iot-cam-01 {host}:{actual_port}{probe_path} err={exc}"
                    )

            with lock:
                req_served = state["requests_served"]
            _emit(
                f"@@META@@{json.dumps({'type': 'counters', 'heartbeats': heartbeat_cycle, 'tx_bytes': total_tx_bytes, 'rx_bytes': total_rx_bytes, 'requests_served': req_served})}"
            )
            _STOP.wait(max(0.8, args.interval))
    finally:
        try:
            srv.shutdown()
            srv.server_close()
            _emit(f"[{_utc_ts()}] [STOP] camera=iot-cam-01 unbound {host}:{actual_port}")
        except Exception:
            pass
        _emit(f"[{_utc_ts()}] [EXIT] Virtual IP Security Camera stopped cleanly.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
