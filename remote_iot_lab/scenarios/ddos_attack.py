"""
Scenario: Distributed Denial of Service (DDoS-ICMP & DDoS-UDP Flood).
Simulates compromised camera saturating network link.
"""

import time
from typing import Callable
from remote_iot_lab.telemetry_collector import generate_flow_features


def run_ddos_scenario(
    send_fn: Callable[[str, dict, dict], None],
    device_id: str = "cam-01",
    attack_subtype: str = "ddos_icmp",
    burst_count: int = 15,
    interval_seconds: float = 0.2,
) -> None:
    print(f"\n[ATTACK] Injecting {attack_subtype.upper()} attack burst from {device_id}...")
    for i in range(1, burst_count + 1):
        features = generate_flow_features(attack_subtype)
        metadata = {
            "source": "remote_iot_lab",
            "device_id": device_id,
            "scenario": attack_subtype,
            "protocol": "ICMP" if "icmp" in attack_subtype else "UDP",
            "source_ip": "192.168.1.105",
        }
        res = send_fn(device_id, features, metadata)
        pred = res.get("prediction", "Unknown") if res else "Pending"
        print(f"  [{i}/{burst_count}] Flow sent -> KRONOS Detection: {pred}")
        time.sleep(interval_seconds)
    print(f"[ATTACK] Completed {attack_subtype.upper()} attack scenario.\n")
