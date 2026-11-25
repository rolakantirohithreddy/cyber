"""
fake_iot_camera.py — Lightweight mock IoT Camera service for demo testing.

Runs an HTTP server on port 8080 simulating an Android phone running IP Webcam.
Responds to HTTP requests and streams mock MJPEG frames, providing real local
network traffic for KRONOS live capture and classification.

Usage:
    .venv\Scripts\python.exe scripts/fake_iot_camera.py
    # Or python scripts/fake_iot_camera.py --port 8080
"""

import argparse
import http.server
import logging
import socketserver
import time

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("fake_camera")

HTML_PAGE = """<!DOCTYPE html>
<html>
<head>
    <title>IP Webcam</title>
</head>
<body>
    <h1>IP Webcam Server</h1>
    <p>Device: Android Lab Camera</p>
    <p>Status: Streaming Active</p>
</body>
</html>
"""

class FakeCameraHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        log.info("%s - - [%s] %s", self.address_string(), self.log_date_time_string(), format % args)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Server", "IP Webcam Server 0.4")
            self.end_headers()
            self.wfile.write(HTML_PAGE.encode("utf-8"))
        elif self.path in ("/shot.jpg", "/photo.jpg"):
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Server", "IP Webcam Server 0.4")
            self.end_headers()
            # 1x1 blank JPEG header bytes
            self.wfile.write(b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00\xff\xdb\x00C\x00")
        elif self.path == "/video.mjpg":
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=--jpgboundary")
            self.send_header("Server", "IP Webcam Server 0.4")
            self.end_headers()
            try:
                for _ in range(5):
                    self.wfile.write(b"--jpgboundary\r\nContent-Type: image/jpeg\r\n\r\n")
                    self.wfile.write(b"\xff\xd8\xff\xd9")
                    self.wfile.write(b"\r\n")
                    time.sleep(0.5)
            except (BrokenPipeError, ConnectionResetError):
                pass
        else:
            self.send_response(404)
            self.end_headers()


def main():
    parser = argparse.ArgumentParser(description="Simulate an IP Webcam IoT Camera")
    parser.add_argument("--port", type=int, default=8080, help="Port to bind (default: 8080)")
    parser.add_argument("--host", type=str, default="0.0.0.0", help="Host interface (default: 0.0.0.0)")
    args = parser.parse_args()

    log.info("Starting Fake IoT Camera server on %s:%d ...", args.host, args.port)
    log.info("Access at: http://localhost:%d or http://<host-ip>:%d", args.port, args.port)

    class ReusableTCPServer(socketserver.TCPServer):
        allow_reuse_address = True

    with ReusableTCPServer((args.host, args.port), FakeCameraHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            log.info("Fake camera server stopped.")


if __name__ == "__main__":
    main()
