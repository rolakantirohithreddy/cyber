"""
remote_iot_lab/telemetry_collector.py

Generates 39-feature network flow dictionaries strictly conforming to the
CICIoT2023 schema expected by the KRONOS two-stage XGBoost detection engine.
Supports realistic benign baseline traffic as well as active attack scenarios.
"""

import random

# Exact 39 features aligned with backend/app/services/ml_model/feature_columns.json
FEATURE_COLUMNS = [
    "Header_Length", "Protocol Type", "Time_To_Live", "Rate",
    "fin_flag_number", "syn_flag_number", "rst_flag_number", "psh_flag_number",
    "ack_flag_number", "ece_flag_number", "cwr_flag_number",
    "ack_count", "syn_count", "fin_count", "rst_count",
    "HTTP", "HTTPS", "DNS", "Telnet", "SMTP", "SSH", "IRC",
    "TCP", "UDP", "DHCP", "ARP", "ICMP", "IGMP", "IPv", "LLC",
    "Tot sum", "Min", "Max", "AVG", "Std", "Tot size", "IAT", "Number", "Variance",
]


def generate_flow_features(scenario: str = "benign", jitter: float = 0.1) -> dict[str, float]:
    """
    Generate an authentic 39-feature dictionary matching the CICIoT2023 schema.

    Scenarios supported:
    - 'benign': Normal smart home / IoT sensor traffic
    - 'ddos_icmp': High-rate ICMP flood
    - 'ddos_udp': Massive UDP saturation
    - 'mirai_udp': Mirai botnet UDP flood
    - 'ddos_syn': TCP SYN flood with high syn_count
    - 'port_scan': Rapid port reconnaissance sweep
    - 'brute_force': Repeated authentication attempts
    """
    def _j(val: float, spread: float = jitter) -> float:
        return max(0.0, val * (1.0 + random.uniform(-spread, spread)))

    base: dict[str, float] = {col: 0.0 for col in FEATURE_COLUMNS}
    base["IPv"] = 1.0
    base["LLC"] = 1.0
    base["Time_To_Live"] = 64.0

    if scenario == "benign":
        # Normal IoT telemetry / HTTPS baseline aligned with trained baseline
        base["Header_Length"] = _j(31.8, 0.05)
        base["Protocol Type"] = 21.0
        base["Time_To_Live"] = _j(87.0, 0.05)
        base["Rate"] = _j(21300.0, 0.05)
        base["fin_flag_number"] = 0.32
        base["syn_flag_number"] = 0.20
        base["psh_flag_number"] = 1.0
        base["ack_flag_number"] = 1.0
        base["ack_count"] = 10.0
        base["syn_count"] = 20.0
        base["fin_count"] = 7.0
        base["rst_count"] = 8.0
        base["HTTP"] = 0.56
        base["HTTPS"] = 1.0
        base["DNS"] = 0.12
        base["TCP"] = 0.80
        base["UDP"] = 0.23
        base["Tot sum"] = _j(14590.0, 0.05)
        base["Min"] = _j(93.6, 0.05)
        base["Max"] = _j(4093.0, 0.05)
        base["AVG"] = _j(1646.0, 0.05)
        base["Std"] = _j(775.6, 0.05)
        base["Tot size"] = _j(769.0, 0.05)
        base["IAT"] = 0.0238
        base["Number"] = 1.0
        base["Variance"] = 60187.0

    elif scenario == "ddos_icmp":
        base["Header_Length"] = 28.0
        base["Protocol Type"] = 1.0
        base["Time_To_Live"] = 64.0
        base["Rate"] = _j(35000.0, 0.1)
        base["ICMP"] = 1.0
        base["Min"] = 42.0
        base["Max"] = 64.0
        base["AVG"] = 58.0
        base["Std"] = 4.2
        base["Variance"] = 17.64
        base["Tot size"] = 58.0
        base["Number"] = 2500.0
        base["Tot sum"] = base["Number"] * 58.0
        base["IAT"] = 0.00003

    elif scenario in ("ddos_udp", "mirai_udp"):
        base["Header_Length"] = 8.0
        base["Protocol Type"] = 17.0
        base["Time_To_Live"] = 128.0
        base["Rate"] = _j(45000.0, 0.1)
        base["UDP"] = 1.0
        base["Min"] = 1420.0
        base["Max"] = 1420.0
        base["AVG"] = 1420.0
        base["Std"] = 0.0
        base["Variance"] = 0.0
        base["Tot size"] = 1420.0
        base["Number"] = 4500.0
        base["Tot sum"] = base["Number"] * 1420.0
        base["IAT"] = 0.00002

    elif scenario == "ddos_syn":
        base["Header_Length"] = 20.0
        base["Protocol Type"] = 6.0
        base["Time_To_Live"] = 64.0
        base["Rate"] = _j(50000.0, 0.1)
        base["TCP"] = 1.0
        base["syn_flag_number"] = 1.0
        base["syn_count"] = _j(1500.0, 0.05)
        base["Min"] = 60.0
        base["Max"] = 60.0
        base["AVG"] = 60.0
        base["Std"] = 0.0
        base["Variance"] = 0.0
        base["Tot size"] = 60.0
        base["Number"] = 1500.0
        base["Tot sum"] = 90000.0
        base["IAT"] = 0.00002

    elif scenario == "port_scan":
        base["Header_Length"] = 20.0
        base["Protocol Type"] = 6.0
        base["Time_To_Live"] = 64.0
        base["Rate"] = _j(220.0, 0.15)
        base["TCP"] = 1.0
        base["syn_flag_number"] = 1.0
        base["rst_flag_number"] = 1.0
        base["syn_count"] = _j(180.0, 0.1)
        base["rst_count"] = _j(160.0, 0.1)
        base["Min"] = 54.0
        base["Max"] = 60.0
        base["AVG"] = 58.0
        base["Std"] = 3.0
        base["Variance"] = 9.0
        base["Tot size"] = 58.0
        base["Number"] = 180.0
        base["Tot sum"] = base["Number"] * 58.0
        base["IAT"] = 0.0045

    elif scenario == "brute_force":
        base["Header_Length"] = 32.0
        base["Protocol Type"] = 6.0
        base["Time_To_Live"] = 64.0
        base["Rate"] = _j(120.0, 0.15)
        base["TCP"] = 1.0
        base["SSH"] = 1.0
        base["syn_count"] = 15.0
        base["ack_count"] = 85.0
        base["Min"] = 54.0
        base["Max"] = 850.0
        base["AVG"] = 180.0
        base["Std"] = 95.0
        base["Variance"] = 9025.0
        base["Tot size"] = 180.0
        base["Number"] = 120.0
        base["Tot sum"] = 21600.0
        base["IAT"] = 0.015

    else:
        return generate_flow_features(scenario="benign", jitter=jitter)

    return {k: round(float(v), 5) for k, v in base.items()}
