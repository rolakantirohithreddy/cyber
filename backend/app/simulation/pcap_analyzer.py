"""
Offline PCAP and PCAPNG Analysis Engine for KRONOS.

Features:
- Validates file size (max 50 MB) and extension (.pcap, .pcapng).
- Safe parsing via Scapy with packet bounds (up to 10,000 packets).
- Extracts flow features using the validated flow_extractor.
- Feeds extracted flows through the Unified Detection Pipeline.
- Creates incidents for detected attacks and returns a complete analysis report.
"""

import logging
import os
import time
from pathlib import Path
from typing import Any

from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.events import publish_event
from app.services.flow_extractor import extract_flow_features, group_packets_into_flows

logger = logging.getLogger("kronos.simulation.pcap")

MAX_PCAP_SIZE_BYTES = 50 * 1024 * 1024  # 50 MB
MAX_PACKETS_TO_PROCESS = 10000


def analyze_pcap_file(
    file_path: Path | str,
    original_filename: str | None = None,
) -> dict[str, Any]:
    """
    Safely parse and analyze an offline PCAP/PCAPNG capture file.

    Args:
        file_path: Path to the .pcap or .pcapng file on disk.
        original_filename: Optional display name of the uploaded file.

    Returns:
        Structured analysis summary report.
    """
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"PCAP file not found: {file_path}")

    file_size = path.stat().st_size
    if file_size > MAX_PCAP_SIZE_BYTES:
        raise ValueError(f"File size exceeds maximum allowed 50 MB limit: {file_size / (1024*1024):.1f} MB")

    filename = original_filename or path.name
    ext = path.suffix.lower()
    if ext not in (".pcap", ".pcapng", ".cap"):
        raise ValueError(f"Unsupported packet capture file extension: {ext}. Expected .pcap or .pcapng.")

    start_time = time.perf_counter()
    logger.info("Starting offline PCAP analysis for %s (%d bytes)", filename, file_size)

    try:
        from scapy.utils import rdpcap
        packets = rdpcap(str(path), count=MAX_PACKETS_TO_PROCESS)
    except Exception as e:
        logger.error("Failed to parse PCAP file with Scapy: %s", e)
        raise ValueError(f"Corrupted or invalid packet capture file: {e}")

    packet_count = len(packets)
    logger.info("Successfully read %d packets from %s", packet_count, filename)

    duration_seconds = 0.0
    if packet_count >= 2:
        try:
            times = [float(getattr(p, "time", 0.0)) for p in packets if hasattr(p, "time")]
            if len(times) >= 2:
                duration_seconds = round(max(0.0, max(times) - min(times)), 3)
        except Exception:
            duration_seconds = 0.0

    if packet_count == 0:
        return {
            "filename": filename,
            "file_size_bytes": file_size,
            "packet_count": 0,
            "total_packets": 0,
            "flows_extracted": 0,
            "total_flows": 0,
            "benign_flows": 0,
            "attack_flows": 0,
            "attacks_detected": 0,
            "duration_seconds": 0.0,
            "unique_attack_types": [],
            "incidents_created": [],
            "incidents": [],
            "analysis_time_ms": round((time.perf_counter() - start_time) * 1000, 2),
        }

    # Group packets into bidirectional network flows and extract 39 CICIoT2023 features per flow
    grouped_flows = group_packets_into_flows(packets)
    flows_count = len(grouped_flows)

    pipeline = get_detection_pipeline()
    benign_count = 0
    attack_count = 0
    created_incidents = []
    attacks_found = set()

    _proto_names = {6: "TCP", 17: "UDP", 1: "ICMP", 0: "ARP"}

    for (src_ip, dst_ip, _sport, _dport, proto_num), flow_pkts in grouped_flows.items():
        if not flow_pkts:
            continue
        features = extract_flow_features(flow_pkts)
        if not features:
            continue

        proto = _proto_names.get(int(proto_num or 0), f"IP/{proto_num}")
        report = pipeline.process_flow(
            features=features,
            metadata={
                "source": "pcap_offline",
                "source_ip": src_ip,
                "destination_ip": dst_ip or None,
                "protocol": proto,
                "pcap_file": filename,
            },
            wait_for_agents=True,
        )

        det = report.get("detection", {}) if isinstance(report.get("detection"), dict) else {}
        pred = det.get("prediction") or report.get("prediction", "Unknown")
        conf = float(det.get("confidence", report.get("confidence", 0.0)) or 0.0)
        risk_lbl = (
            report.get("risk_assessment", {}).get("risk_label")
            if isinstance(report.get("risk_assessment"), dict)
            else None
        ) or report.get("risk_label", "High")

        if pred == "Benign":
            benign_count += 1
        else:
            attack_count += 1
            attacks_found.add(pred)
            inc_id = report.get("id") or report.get("incident_id")
            if inc_id:
                created_incidents.append({
                    "id": inc_id,
                    "incident_id": inc_id,
                    "request_id": report.get("request_id", ""),
                    "attack_type": pred,
                    "source_ip": src_ip,
                    "destination_ip": dst_ip,
                    "protocol": proto,
                    "confidence": conf,
                    "risk_label": risk_lbl,
                })

    elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

    summary = {
        "filename": filename,
        "file_size_bytes": file_size,
        "packet_count": packet_count,
        "total_packets": packet_count,
        "flows_extracted": flows_count,
        "total_flows": flows_count,
        "benign_flows": benign_count,
        "attack_flows": attack_count,
        "attacks_detected": attack_count,
        "duration_seconds": duration_seconds,
        "unique_attack_types": list(attacks_found),
        "incidents_created": created_incidents,
        "incidents": created_incidents,
        "analysis_time_ms": elapsed_ms,
    }

    publish_event("pcap_analysis_complete", {
        "filename": filename,
        "packets": packet_count,
        "flows": flows_count,
        "attacks_detected": attack_count,
    })

    return summary
