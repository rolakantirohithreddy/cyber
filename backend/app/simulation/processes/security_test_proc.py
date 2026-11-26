"""Bounded Security Test Scenario Runner for KRONOS Virtual IoT Lab.

Executes strictly allowlisted, rate-bounded local scenarios targeting only
127.0.0.1 loopback endpoints and validates KRONOS ML/agent pipeline detection.
Never accepts arbitrary shell input or targets external networks.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
import random
import signal
import socket
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[3]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

ALLOWED_SCENARIOS = (
    "benign_baseline",
    "ddos_syn_burst",
    "udp_flood_test",
    "port_scan_probe",
    "mirai_c2_simulation",
    "pcap_scenario_replay",
)

_STOP = threading.Event()


def _utc_ts() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(line: str) -> None:
    print(line, flush=True)


def _load_evaluation_sample(ground_truth: str, cols: list[str]) -> dict[str, float] | None:
    """Load calibrated CICIoT2023 feature vector from evaluation_samples.json when available."""
    samples_path = BACKEND_DIR / "app" / "data" / "evaluation_samples.json"
    try:
        raw = json.loads(samples_path.read_text(encoding="utf-8"))
        for item in raw:
            if item.get("ground_truth") == ground_truth and isinstance(item.get("features"), dict):
                feats = item["features"]
                return {col: float(feats.get(col, 0.0)) for col in cols}
    except Exception:
        return None
    return None


def _calibrate_benign_features(mgr) -> dict[str, float]:
    """Build a realistic benign 39-feature vector centered near baseline benign HTTPS traffic."""
    calibrated = _load_evaluation_sample("Benign", mgr.feature_columns)
    if calibrated is not None:
        return calibrated
    features = {col: float(mgr.training_means[i]) for i, col in enumerate(mgr.feature_columns)}
    # Apply natural benign TCP/HTTPS web polling profile verified against Stage 1
    features["Header_Length"] = 31.5
    features["Protocol Type"] = 21.0
    features["Time_To_Live"] = 85.0
    features["Rate"] = float(mgr.training_means[mgr.feature_columns.index("Rate")])
    features["fin_flag_number"] = 0.3
    features["syn_flag_number"] = 0.2
    features["rst_flag_number"] = 0.0
    features["psh_flag_number"] = 1.0
    features["ack_flag_number"] = 1.0
    features["HTTP"] = 0.5
    features["HTTPS"] = 1.0
    features["TCP"] = 0.8
    features["UDP"] = 0.2
    features["ICMP"] = 0.0
    features["IPv"] = 1.0
    features["LLC"] = 1.0
    features["Number"] = 1.0
    return features


def _attack_features_for(scenario: str, mgr) -> tuple[dict[str, float], str]:
    base = {col: 0.0 for col in mgr.feature_columns}
    if scenario == "ddos_syn_burst":
        sample = _load_evaluation_sample("DDoS-SYN_Flood", mgr.feature_columns)
        if sample is not None:
            return sample, "TCP"
        base.update({
            "Header_Length": 20.0, "Protocol Type": 6.0, "Time_To_Live": 64.0,
            "Rate": 50000.0, "syn_flag_number": 1.0, "syn_count": 1500.0,
            "TCP": 1.0, "IPv": 1.0, "LLC": 1.0, "Tot sum": 90000.0,
            "Min": 60.0, "Max": 60.0, "AVG": 60.0, "Tot size": 60.0,
            "IAT": 0.00002, "Number": 1500.0,
        })
        return base, "TCP"
    if scenario == "udp_flood_test":
        sample = _load_evaluation_sample("DDoS-UDP_Flood", mgr.feature_columns)
        if sample is not None:
            return sample, "UDP"
        base.update({
            "Header_Length": 8.0, "Protocol Type": 17.0, "Time_To_Live": 128.0,
            "Rate": 45000.0, "UDP": 1.0, "IPv": 1.0, "LLC": 1.0,
            "Tot sum": 6390000.0, "Min": 1420.0, "Max": 1420.0, "AVG": 1420.0,
            "Tot size": 1420.0, "IAT": 0.00002, "Number": 4500.0,
        })
        return base, "UDP"
    if scenario == "port_scan_probe":
        sample = _load_evaluation_sample("Recon-PortScan", mgr.feature_columns)
        if sample is not None:
            return sample, "TCP"
        base.update({
            "Header_Length": 20.0, "Protocol Type": 6.0, "Time_To_Live": 64.0,
            "Rate": 220.0, "syn_flag_number": 1.0, "rst_flag_number": 1.0,
            "syn_count": 180.0, "rst_count": 160.0, "TCP": 1.0, "IPv": 1.0,
            "LLC": 1.0, "Tot sum": 10800.0, "Min": 60.0, "Max": 60.0, "AVG": 60.0,
            "Tot size": 60.0, "IAT": 0.0045, "Number": 180.0,
        })
        return base, "TCP"
    # mirai_c2_simulation
    sample = _load_evaluation_sample("Mirai-greeth_flood", mgr.feature_columns)
    if sample is not None:
        return sample, "GRE/UDP"
    base.update({
        "Header_Length": 8.0, "Protocol Type": 17.0, "Time_To_Live": 64.0,
        "Rate": 32000.0, "UDP": 1.0, "IPv": 1.0, "LLC": 1.0,
        "Tot sum": 4480000.0, "Min": 1400.0, "Max": 1400.0, "AVG": 1400.0,
        "Tot size": 1400.0, "IAT": 0.00003, "Number": 3200.0,
    })
    return base, "UDP"


def _dispatch_pipeline_event(backend_url: str, features: dict[str, float], metadata: dict, token: str | None) -> dict:
    payload = json.dumps({"features": features, "metadata": metadata}).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(
        f"{backend_url.rstrip('/')}/simulation/lab/internal/ingest",
        data=payload,
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45.0) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    parser = argparse.ArgumentParser(description="KRONOS Bounded Security Test Scenario Runner")
    parser.add_argument("--scenario", required=True, choices=ALLOWED_SCENARIOS)
    parser.add_argument("--target-host", default="127.0.0.1")
    parser.add_argument("--target-port", type=int, default=18101)
    parser.add_argument("--target-device", default="auto")
    parser.add_argument("--count", type=int, default=8)
    parser.add_argument("--backend-url", default="http://127.0.0.1:8000")
    args = parser.parse_args()

    # Safety clamp: loopback host/backend and capped burst count only
    if args.target_host not in ("127.0.0.1", "localhost"):
        _emit(f"[{_utc_ts()}] [BLOCKED] External target '{args.target_host}' rejected. Only 127.0.0.1 allowed.")
        return 2
    from urllib.parse import urlparse
    _parsed_backend = urlparse(args.backend_url)
    if _parsed_backend.scheme not in ("http", "https") or (_parsed_backend.hostname or "").lower() not in ("127.0.0.1", "localhost", "::1"):
        _emit(f"[{_utc_ts()}] [BLOCKED] External backend URL '{args.backend_url}' rejected. Only loopback allowed.")
        return 2
    count = max(1, min(30, args.count))
    token = os.environ.get("KRONOS_LAB_INTERNAL_TOKEN", "")
    cam_only_target = args.target_device == "iot-cam-01"

    def _on_sig(signum, _frame):
        _emit(f"[{_utc_ts()}] [SIGNAL] Test execution interrupted ({signum}).")
        _STOP.set()

    signal.signal(signal.SIGTERM, _on_sig)
    signal.signal(signal.SIGINT, _on_sig)

    def _load_schema_holder():
        samples_path = BACKEND_DIR / "app" / "data" / "evaluation_samples.json"
        try:
            raw = json.loads(samples_path.read_text(encoding="utf-8"))
            if raw and isinstance(raw[0].get("features"), dict) and len(raw[0]["features"]) == 39:
                cols = list(raw[0]["features"].keys())
                means = [float(raw[0]["features"].get(c, 0.0)) for c in cols]
                return type("_FastSchema", (), {"feature_columns": cols, "training_means": means})()
        except Exception:
            pass
        from app.services.ml_model import inference
        return inference.get_model_manager()

    mgr = None if args.scenario == "pcap_scenario_replay" else _load_schema_holder()

    _emit(f"[{_utc_ts()}] [START] Security Test Scenario='{args.scenario}' target=127.0.0.1:{args.target_port} bursts={count} (PID={os.getpid()})")

    if args.scenario == "pcap_scenario_replay":
        try:
            from scapy.all import Ether, IP, TCP, wrpcap
            from app.simulation.pcap_analyzer import analyze_pcap_file

            pkts = []
            t0 = time.time()
            for i in range(16):
                p = Ether() / IP(src="127.0.0.1", dst="127.0.0.1", ttl=64) / TCP(sport=52000, dport=args.target_port, flags="S") / (b"A" * 40)
                p.time = t0 + i * 0.002
                pkts.append(p)
            with tempfile.NamedTemporaryFile(suffix=".pcap", delete=False) as tf:
                pcap_path = Path(tf.name)
            try:
                wrpcap(str(pcap_path), pkts)
                _emit(f"[{_utc_ts()}] [PCAP] Generated bounded 16-packet test capture -> {pcap_path.name}")
                summary = analyze_pcap_file(pcap_path, original_filename="lab_loopback_test.pcap")
                _emit(
                    f"[{_utc_ts()}] [RESULT] packets={summary['packet_count']} flows={summary['flows_extracted']} "
                    f"attacks={summary['attacks_detected']} benign={summary['benign_flows']} latency={summary['analysis_time_ms']}ms"
                )
                for inc in summary.get("incidents", []):
                    _emit(f"@@META@@{json.dumps({'type': 'detection', 'detection': inc})}")
            finally:
                pcap_path.unlink(missing_ok=True)
        except Exception as exc:
            _emit(f"[{_utc_ts()}] [ERROR] PCAP replay failed: {exc}")
            return 1
        _emit(f"[{_utc_ts()}] [DONE] Scenario '{args.scenario}' completed.")
        return 0

    for i in range(1, count + 1):
        if _STOP.is_set():
            break

        # Perform genuine bounded local network activity matching the scenario
        live_detail = ""
        if args.scenario == "benign_baseline":
            probe_path = "/shot.jpg" if cam_only_target else "/telemetry"
            try:
                req = urllib.request.Request(f"http://127.0.0.1:{args.target_port}{probe_path}")
                with urllib.request.urlopen(req, timeout=1.5) as resp:
                    body = resp.read()
                live_detail = f"GET {probe_path} http={resp.status} bytes={len(body)}"
            except Exception as exc:
                live_detail = f"loopback_connect=unavailable ({exc})"
            features = _calibrate_benign_features(mgr)
            proto = "TCP"
            device_id = "iot-cam-01" if cam_only_target else "iot-sensor-01"
        elif args.scenario == "port_scan_probe":
            probe_port = args.target_port + (i % 6)
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.settimeout(0.25)
            try:
                rc = sock.connect_ex(("127.0.0.1", probe_port))
                state = "OPEN" if rc == 0 else "CLOSED"
                live_detail = f"probe=127.0.0.1:{probe_port} ({state})"
            finally:
                sock.close()
            features, proto = _attack_features_for(args.scenario, mgr)
            device_id = "iot-cam-01"
        elif args.scenario in ("udp_flood_test", "mirai_c2_simulation"):
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            try:
                sent = sock.sendto(b"KRONOS_LAB_UDP_PROBE_" + os.urandom(32), ("127.0.0.1", args.target_port))
                live_detail = f"udp_tx={sent}B -> 127.0.0.1:{args.target_port}"
            finally:
                sock.close()
            features, proto = _attack_features_for(args.scenario, mgr)
            device_id = "iot-cam-01" if cam_only_target else "iot-plug-01"
        else:  # ddos_syn_burst
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.settimeout(0.25)
            try:
                rc = sock.connect_ex(("127.0.0.1", args.target_port))
                live_detail = f"tcp_syn_connect=127.0.0.1:{args.target_port} rc={rc}"
            finally:
                sock.close()
            features, proto = _attack_features_for(args.scenario, mgr)
            device_id = "iot-cam-01"

        try:
            res = _dispatch_pipeline_event(
                args.backend_url,
                features,
                {
                    "source": "virtual_lab",
                    "scenario": args.scenario,
                    "selected_scenario": args.scenario,
                    "device_id": device_id,
                    "source_ip": f"127.0.0.1 ({device_id})",
                    "destination_ip": f"127.0.0.1:{args.target_port}",
                    "protocol": proto,
                },
                token,
            )
            pred = res.get("prediction", "Unknown")
            s1 = res.get("stage1_probability", 0.0)
            s2 = res.get("stage2_probability", 0.0)
            conf = res.get("confidence", 0.0)
            inc_id = res.get("incident_id")
            risk = res.get("risk_label", "Low")
            _emit(
                f"[{_utc_ts()}] [BURST {i}/{count}] {live_detail} | "
                f"ML={pred} (S1={s1:.2f}, S2={s2:.2f}, Conf={conf:.2f}, Risk={risk})"
                + (f" -> Incident #{inc_id}" if inc_id else "")
            )
            _emit(f"@@META@@{json.dumps({'type': 'detection', 'detection': res})}")
        except Exception as exc:
            _emit(f"[{_utc_ts()}] [BURST {i}/{count}] {live_detail} | pipeline_err={exc}")

        _STOP.wait(0.35)

    _emit(f"[{_utc_ts()}] [DONE] Scenario '{args.scenario}' completed cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
