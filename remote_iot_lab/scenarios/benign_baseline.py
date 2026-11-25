"""
Scenario: Baseline Benign IoT Telemetry.
Emits steady state sensor pings, MQTT heartbeats, and video stream frames.
"""

import time
from typing import Callable
from remote_iot_lab.telemetry_collector import generate_flow_features


def run_benign_scenario(
    send_fn: Callable[[str, dict, dict], None],
    device_id: str = "sensor-01",
    duration_seconds: float = 10.0,
    interval_seconds: float = 1.0,
) -> None:
    print(f"\n[SCENARIO] Running Benign IoT Baseline on {device_id} for {duration_seconds}s...")
    start = time.time()
    count = 0
    while time.time() - start < duration_seconds:
        features = generate_flow_features("benign")
        metadata = {
            "source": "remote_iot_lab",
            "device_id": device_id,
            "scenario": "benign_baseline",
            "protocol": "TCP / MQTT",
            "source_ip": "192.168.1.107",
        }
        send_fn(device_id, features, metadata)
        count += 1
        time.sleep(interval_seconds)
    print(f"[SCENARIO] Completed Benign Baseline: {count} flows sent.\n")
