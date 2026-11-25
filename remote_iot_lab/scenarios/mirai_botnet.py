"""
Scenario: Mirai Botnet Weaponization & C2 Propagation.
Simulates infected smart plug participating in botnet UDP flood and scan.
"""

import time
from typing import Callable
from remote_iot_lab.telemetry_collector import generate_flow_features


def run_mirai_scenario(
    send_fn: Callable[[str, dict, dict], None],
    device_id: str = "plug-01",
    burst_count: int = 12,
    interval_seconds: float = 0.25,
) -> None:
    print(f"\n[ATTACK] Injecting MIRAI BOTNET propagation and UDP flood from {device_id}...")
    for i in range(1, burst_count + 1):
        features = generate_flow_features("mirai_udp")
        metadata = {
            "source": "remote_iot_lab",
            "device_id": device_id,
            "scenario": "Mirai-UDP_Flood",
            "protocol": "UDP / 37215",
            "source_ip": "192.168.1.106",
        }
        res = send_fn(device_id, features, metadata)
        pred = res.get("prediction", "Unknown") if res else "Pending"
        print(f"  [{i}/{burst_count}] Mirai C2 packet dispatched -> KRONOS Alert: {pred}")
        time.sleep(interval_seconds)
    print(f"[ATTACK] Completed Mirai Botnet scenario.\n")
