"""
Scenario: Reconnaissance & Port Scanning.
Simulates infected host sweeping through TCP ports across local subnet.
"""

import time
from typing import Callable
from remote_iot_lab.telemetry_collector import generate_flow_features


def run_portscan_scenario(
    send_fn: Callable[[str, dict, dict], None],
    device_id: str = "light-01",
    scan_count: int = 10,
    interval_seconds: float = 0.3,
) -> None:
    print(f"\n[RECON] Simulating Reconnaissance Port Sweep from {device_id}...")
    for i in range(1, scan_count + 1):
        features = generate_flow_features("port_scan")
        target_port = 20 + i * 5
        metadata = {
            "source": "remote_iot_lab",
            "device_id": device_id,
            "scenario": "Recon-PortScan",
            "protocol": f"TCP / SYN sweep (port {target_port})",
            "source_ip": "192.168.1.108",
        }
        res = send_fn(device_id, features, metadata)
        pred = res.get("prediction", "Unknown") if res else "Pending"
        print(f"  [{i}/{scan_count}] SYN Probe to port {target_port} -> KRONOS: {pred}")
        time.sleep(interval_seconds)
    print(f"[RECON] Completed Port Scan reconnaissance sweep.\n")
