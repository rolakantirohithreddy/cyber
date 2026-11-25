#!/usr/bin/env python3
"""
scripts/verify_live_packet_capture.py

Validates genuine live packet capture on Windows using Npcap and Scapy
without ARP spoofing.
1. Checks Npcap driver and available interfaces.
2. Spawns an ephemeral local loopback HTTP server.
3. Sniffs packets live while generating genuine traffic.
4. Feeds captured packets into flow_extractor.extract_flow_features().
5. Executes real ML inference on the extracted 39-feature flow.
"""

import http.server
import json
import logging
import socket
import socketserver
import sys
import threading
import time
import urllib.request
from pathlib import Path

# Add backend to path
BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from scapy.all import conf, sniff, IP, TCP
from app.services.flow_extractor import check_capture_driver, extract_flow_features
from app.services.ml_model import inference

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("kronos.verify_capture")


class EphemeralServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def run_capture_test():
    print("=" * 70)
    print(" KRONOS - GENUINE LIVE PACKET CAPTURE VALIDATION (NPCAP)")
    print("=" * 70)

    # 1. Driver check
    driver_info = check_capture_driver()
    print(f"Driver Available     : {driver_info['driver_available']}")
    print(f"Driver Engine        : {driver_info['driver']}")
    print(f"Primary Interface    : {driver_info['primary_interface']}")
    print(f"Interface Count      : {driver_info['interface_count']}")

    if not driver_info["driver_available"]:
        print("[FAIL] Npcap driver is not available.")
        return False

    # Find loopback interface
    loopback_iface = None
    for name, iface in conf.ifaces.items():
        desc = getattr(iface, "description", "").lower()
        if "loopback" in desc or "loopback" in str(name).lower() or getattr(iface, "ip", "") == "127.0.0.1":
            loopback_iface = iface
            break

    if not loopback_iface:
        loopback_iface = conf.iface

    iface_name = getattr(loopback_iface, "name", str(loopback_iface))
    print(f"Selected Sniff Iface : {iface_name} ({getattr(loopback_iface, 'description', '')})")

    # 2. Ephemeral test server
    port = 8899
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", port))
        except OSError:
            port = 0

    class TestHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(b"KRONOS_CAPTURE_TEST_PAYLOAD")

    server = EphemeralServer(("127.0.0.1", port), TestHandler)
    actual_port = server.server_address[1]
    th = threading.Thread(target=server.serve_forever, daemon=True)
    th.start()
    print(f"Ephemeral HTTP Server: http://127.0.0.1:{actual_port}")

    # 3. Background traffic generator
    def send_traffic():
        time.sleep(0.5)
        for i in range(5):
            try:
                req = urllib.request.Request(f"http://127.0.0.1:{actual_port}/test_flow_{i}")
                with urllib.request.urlopen(req, timeout=1.0) as resp:
                    _ = resp.read()
            except Exception as e:
                logger.debug("Traffic request: %s", e)
            time.sleep(0.1)

    gen_th = threading.Thread(target=send_traffic, daemon=True)

    # 4. Sniff packets live
    print(f"Starting Scapy sniff on {iface_name} (filter='tcp and port {actual_port}')...")
    gen_th.start()
    start_t = time.perf_counter()

    captured_packets = []
    try:
        captured_packets = sniff(
            iface=loopback_iface,
            filter=f"tcp and port {actual_port}",
            count=10,
            timeout=5,
        )
    except Exception as sniff_exc:
        print(f"[WARN] Sniff with specific filter failed: {sniff_exc}. Retrying without BPF filter...")
        captured_packets = sniff(
            iface=loopback_iface,
            count=10,
            timeout=5,
        )

    sniff_duration_ms = (time.perf_counter() - start_t) * 1000
    server.shutdown()
    server.server_close()

    print(f"Packets Captured     : {len(captured_packets)} packets in {sniff_duration_ms:.1f} ms")

    if not captured_packets:
        print("[FAIL] No packets captured during test.")
        return False

    # 5. Extract 39 flow features
    print("Extracting 39 CICIoT2023 flow features from genuine captured packets...")
    features = extract_flow_features(list(captured_packets))
    print(f"Extracted Features   : {len(features)}/39 features present")
    print(f"  * Protocol Type    : {features.get('Protocol Type')} (TCP=6)")
    print(f"  * Header_Length    : {features.get('Header_Length'):.1f} bytes")
    print(f"  * Rate             : {features.get('Rate'):.2f} pkts/s")
    print(f"  * Tot size         : {features.get('Tot size'):.1f} bytes")
    print(f"  * TCP flag SYN/ACK : SYN={features.get('syn_count')}, ACK={features.get('ack_count')}")

    # 6. Execute ML Inference
    print("\nExecuting KRONOS two-stage ML inference on extracted live flow...")
    mgr = inference.get_model_manager()
    pred = mgr.predict(features, explain=False, input_source="live")

    print(f"ML Prediction Result : {pred['prediction']} (Category: {pred['attack_category']})")
    print(f"Stage 1 Prob(Attack) : {pred['stage1_probability']:.4f}")
    print(f"Confidence           : {pred['confidence']:.2%}")
    print(f"Inference Latency    : {pred['inference_latency_ms']:.2f} ms")

    print("\n" + "=" * 70)
    print(" LIVE CAPTURE & FLOW EXTRACTION VALIDATION: PASS")
    print("=" * 70)
    return True


if __name__ == "__main__":
    success = run_capture_test()
    sys.exit(0 if success else 1)
