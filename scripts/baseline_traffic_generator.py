"""
baseline_traffic_generator.py — Generate benign baseline traffic against fake_iot_camera.py.

Simulates normal camera viewing clients requesting snapshots and web pages
at realistic intervals (0.5 - 1.0s), generating benign HTTP/TCP packets.
"""

import argparse
import logging
import time
import urllib.request

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("baseline_generator")


def generate_baseline(target_ip: str = "127.0.0.1", port: int = 8080, interval: float = 0.8):
    url = f"http://{target_ip}:{port}/shot.jpg"
    log.info("Starting baseline benign traffic generation against %s (interval: %.2fs)...", url, interval)
    cycle = 0
    while True:
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KRONOS-Client/1.0"},
            )
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                data = resp.read()
                cycle += 1
                if cycle % 10 == 0:
                    log.info("Baseline traffic: %d benign requests completed (status: %d, bytes: %d)", cycle, resp.status, len(data))
        except Exception as exc:
            log.warning("Request failed: %s", exc)
        time.sleep(interval)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate benign baseline traffic against IoT camera")
    parser.add_argument("--target", default="127.0.0.1", help="Target IP address (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8080, help="Camera port (default: 8080)")
    parser.add_argument("--interval", type=float, default=0.8, help="Request interval seconds (default: 0.8)")
    args = parser.parse_args()
    try:
        generate_baseline(args.target, args.port, args.interval)
    except KeyboardInterrupt:
        log.info("Baseline traffic generation stopped.")
