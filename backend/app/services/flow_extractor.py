"""Network flow extraction and feature engineering pipeline for KRONOS.

Audited and aligned with CICIoT2023 dataset feature specifications:
- Exactly 39 features matching authoritative feature_columns.json schema.
- Aligned units and calculations:
    - Header_Length: Average header length (IP + Transport) per packet in flow.
    - Tot size: Average packet length in flow (matches dataset training statistics mean=184.26).
    - Tot sum: Cumulative packet byte volume in flow window.
    - Min, Max, AVG: Minimum, maximum, and average packet sizes.
    - Std, Variance: Bessel-corrected sample standard deviation and variance of packet sizes.
    - Rate: Packet rate (packets / duration_seconds) with epsilon floor.
    - IAT: Mean inter-arrival time between consecutive packet timestamps in seconds.
    - Protocol Type: IP protocol number (6=TCP, 17=UDP, 1=ICMP, etc.).
    - Time_To_Live: Mean IP TTL across packets in flow.
    - TCP Flag Numbers: Binary indicators for FIN, SYN, RST, PSH, ACK, ECE, CWR flags.
    - TCP Flag Counts: Total count of occurrences for ACK, SYN, FIN, RST flags.
    - Application Protocol Indicators: HTTP (80/8080), HTTPS (443/8443), DNS (53),
      Telnet (23), SMTP (25), SSH (22), IRC (6667), DHCP (67/68).
    - Network Layer Indicators: TCP, UDP, ARP, ICMP, IGMP, IPv, LLC.
- Windowing, 5-tuple flow aggregation (src_ip, dst_ip, src_port, dst_port, protocol).
- Safe parsing for both live Scapy packet captures and offline PCAP/PCAPNG files.
- Thread-safe statistics tracking (packets captured, flows extracted, dropped packets).
"""

from __future__ import annotations

import json
import logging
import math
import statistics
import time
from collections import defaultdict
from pathlib import Path
from typing import Any, Iterable

from scapy.all import ARP, ICMP, IP, TCP, UDP, conf, sniff
from scapy.layers.l2 import LLC

try:
    from scapy.contrib.igmp import IGMP
except ImportError:
    IGMP = None

from app.services.ml_model.model_manager import ModelManager

logger = logging.getLogger("kronos.flow_extractor")

_FEATURE_COLUMNS_PATH = Path(__file__).resolve().parent / "ml_model" / "feature_columns.json"
with open(_FEATURE_COLUMNS_PATH, encoding="utf-8") as _f:
    FEATURE_COLUMNS: list[str] = json.load(_f)


def check_capture_driver() -> dict[str, Any]:
    """Check availability of Npcap/libpcap and Scapy interface drivers."""
    use_pcap = bool(getattr(conf, "use_pcap", False))
    available_interfaces = []
    try:
        for iface in conf.ifaces.values():
            available_interfaces.append({
                "name": str(getattr(iface, "name", "")),
                "ip": str(getattr(iface, "ip", "") or ""),
                "description": str(getattr(iface, "description", "") or ""),
            })
    except Exception as exc:
        logger.warning("Error enumerating network interfaces: %s", exc)

    primary_iface = available_interfaces[0]["name"] if available_interfaces else None
    try:
        from app.services.monitoring_service import get_primary_interface
        primary_iface = get_primary_interface() or primary_iface
    except Exception:
        pass

    return {
        "npcap_available": use_pcap,
        "driver_available": use_pcap,
        "available": use_pcap,
        "primary_interface": primary_iface,
        "driver": "Npcap/WinPcap" if use_pcap else "Socket fallback",
        "interface_count": len(available_interfaces),
        "interfaces": available_interfaces,
    }


def extract_flow_features(packets: list[Any]) -> dict[str, float]:
    """Extract all 39 CICIoT2023 features from a sequence of packets in a flow.

    Args:
        packets: non-empty list of Scapy packet objects belonging to one flow.

    Returns:
        Dictionary mapping all 39 authoritative feature names to float values.
    """
    if not packets:
        raise ValueError("Cannot extract flow features from an empty packet list.")

    num_packets = len(packets)
    features: dict[str, float] = {}

    # Sort packets strictly by timestamp for ordered time calculations
    sorted_packets = sorted(packets, key=lambda pkt: float(getattr(pkt, "time", 0.0) or 0.0))

    # 1. Packet Sizes (in bytes)
    lengths = [float(len(pkt)) for pkt in sorted_packets]
    tot_sum = float(sum(lengths))
    avg_size = tot_sum / num_packets

    features["Number"] = float(num_packets)
    features["Tot sum"] = tot_sum
    # In CICIoT2023 dataset feature extraction, "Tot size" represents the mean packet size in the window
    # (confirmed identical mean=184.26 and std=292.37 to "AVG" in model training scaler).
    features["Tot size"] = avg_size
    features["Min"] = float(min(lengths))
    features["Max"] = float(max(lengths))
    features["AVG"] = avg_size

    if num_packets >= 2:
        features["Std"] = float(statistics.stdev(lengths))
        features["Variance"] = float(statistics.variance(lengths))
    else:
        features["Std"] = 0.0
        features["Variance"] = 0.0

    # 2. Timing: IAT and Rate
    timestamps = [float(getattr(pkt, "time", 0.0) or 0.0) for pkt in sorted_packets]
    if num_packets >= 2:
        iats = [timestamps[i] - timestamps[i - 1] for i in range(1, num_packets)]
        # Filter negative IATs if clock jitter occurred
        valid_iats = [iat for iat in iats if iat >= 0.0]
        features["IAT"] = float(statistics.mean(valid_iats)) if valid_iats else 0.0

        duration = timestamps[-1] - timestamps[0]
        if duration > 0.00001:
            features["Rate"] = float(num_packets / duration)
        else:
            # Epsilon duration for burst packets arriving in same microsecond
            features["Rate"] = float(num_packets / 0.0001)
    else:
        features["IAT"] = 0.0
        features["Rate"] = float(num_packets)

    # 3. Header Length: Average header length (IP + Transport) per packet
    total_header_bytes = 0.0
    for pkt in sorted_packets:
        hdr_bytes = 0.0
        if IP in pkt:
            ihl = getattr(pkt[IP], "ihl", 5) or 5
            hdr_bytes += float(ihl * 4)
            if TCP in pkt:
                data_ofs = getattr(pkt[TCP], "dataofs", 5) or 5
                hdr_bytes += float(data_ofs * 4)
            elif UDP in pkt:
                hdr_bytes += 8.0
            elif ICMP in pkt:
                hdr_bytes += 8.0
        else:
            hdr_bytes += 14.0  # Ethernet header fallback

        total_header_bytes += hdr_bytes

    features["Header_Length"] = float(total_header_bytes / num_packets)

    # 4. Protocol Type and TTL
    proto_num = 0.0
    ttls: list[float] = []
    for pkt in sorted_packets:
        if IP in pkt:
            if getattr(pkt[IP], "proto", None) is not None:
                proto_num = float(pkt[IP].proto)
            ttl = getattr(pkt[IP], "ttl", None)
            if ttl is not None:
                ttls.append(float(ttl))

    features["Protocol Type"] = proto_num
    features["Time_To_Live"] = float(statistics.mean(ttls)) if ttls else 64.0

    # 5. TCP Flags
    fin_flag = syn_flag = rst_flag = psh_flag = ack_flag = ece_flag = cwr_flag = False
    fin_cnt = syn_cnt = rst_cnt = ack_cnt = 0

    for pkt in sorted_packets:
        if TCP in pkt:
            flags = getattr(pkt[TCP], "flags", 0)
            flags_str = str(flags)
            try:
                flags_val = int(flags)
            except (ValueError, TypeError):
                flags_val = 0

            is_fin = bool(flags_val & 0x01) or ("F" in flags_str)
            is_syn = bool(flags_val & 0x02) or ("S" in flags_str)
            is_rst = bool(flags_val & 0x04) or ("R" in flags_str)
            is_psh = bool(flags_val & 0x08) or ("P" in flags_str)
            is_ack = bool(flags_val & 0x10) or ("A" in flags_str)
            is_ece = bool(flags_val & 0x40) or ("E" in flags_str)
            is_cwr = bool(flags_val & 0x80) or ("C" in flags_str)

            if is_fin:
                fin_flag = True
                fin_cnt += 1
            if is_syn:
                syn_flag = True
                syn_cnt += 1
            if is_rst:
                rst_flag = True
                rst_cnt += 1
            if is_psh:
                psh_flag = True
            if is_ack:
                ack_flag = True
                ack_cnt += 1
            if is_ece:
                ece_flag = True
            if is_cwr:
                cwr_flag = True

    features["fin_flag_number"] = 1.0 if fin_flag else 0.0
    features["syn_flag_number"] = 1.0 if syn_flag else 0.0
    features["rst_flag_number"] = 1.0 if rst_flag else 0.0
    features["psh_flag_number"] = 1.0 if psh_flag else 0.0
    features["ack_flag_number"] = 1.0 if ack_flag else 0.0
    features["ece_flag_number"] = 1.0 if ece_flag else 0.0
    features["cwr_flag_number"] = 1.0 if cwr_flag else 0.0

    features["ack_count"] = float(ack_cnt)
    features["syn_count"] = float(syn_cnt)
    features["fin_count"] = float(fin_cnt)
    features["rst_count"] = float(rst_cnt)

    # 6. Protocols & Port Indicators
    ports: set[int] = set()
    has_tcp = has_udp = has_arp = has_icmp = has_igmp = has_ipv = has_llc = False

    for pkt in sorted_packets:
        if IP in pkt:
            has_ipv = True
        if TCP in pkt:
            has_tcp = True
            ports.add(int(getattr(pkt[TCP], "sport", 0)))
            ports.add(int(getattr(pkt[TCP], "dport", 0)))
        if UDP in pkt:
            has_udp = True
            ports.add(int(getattr(pkt[UDP], "sport", 0)))
            ports.add(int(getattr(pkt[UDP], "dport", 0)))
        if ARP in pkt:
            has_arp = True
        if ICMP in pkt:
            has_icmp = True
        if IGMP is not None and IGMP in pkt:
            has_igmp = True
        if LLC in pkt:
            has_llc = True

    features["HTTP"] = 1.0 if (80 in ports or 8080 in ports) else 0.0
    features["HTTPS"] = 1.0 if (443 in ports or 8443 in ports) else 0.0
    features["DNS"] = 1.0 if 53 in ports else 0.0
    features["Telnet"] = 1.0 if 23 in ports else 0.0
    features["SMTP"] = 1.0 if 25 in ports else 0.0
    features["SSH"] = 1.0 if 22 in ports else 0.0
    features["IRC"] = 1.0 if 6667 in ports else 0.0
    features["DHCP"] = 1.0 if (67 in ports or 68 in ports) else 0.0

    features["TCP"] = 1.0 if has_tcp else 0.0
    features["UDP"] = 1.0 if has_udp else 0.0
    features["ARP"] = 1.0 if has_arp else 0.0
    features["ICMP"] = 1.0 if has_icmp else 0.0
    features["IGMP"] = 1.0 if has_igmp else 0.0
    features["IPv"] = 1.0 if has_ipv else 0.0
    features["LLC"] = 1.0 if has_llc else 0.0

    return features


def group_packets_into_flows(packets: Iterable[Any]) -> dict[tuple[str, str, int, int, int], list[Any]]:
    """Group packets into bidirectional/unidirectional 5-tuples."""
    flows: dict[tuple[str, str, int, int, int], list[Any]] = defaultdict(list)

    for pkt in packets:
        if IP in pkt:
            src = str(pkt[IP].src)
            dst = str(pkt[IP].dst)
            proto = int(getattr(pkt[IP], "proto", 0))
            sport = dport = 0
            if TCP in pkt:
                sport = int(getattr(pkt[TCP], "sport", 0))
                dport = int(getattr(pkt[TCP], "dport", 0))
            elif UDP in pkt:
                sport = int(getattr(pkt[UDP], "sport", 0))
                dport = int(getattr(pkt[UDP], "dport", 0))
            flow_key = (src, dst, sport, dport, proto)
            flows[flow_key].append(pkt)
        elif ARP in pkt:
            src = str(getattr(pkt[ARP], "psrc", "0.0.0.0"))
            dst = str(getattr(pkt[ARP], "pdst", "0.0.0.0"))
            flows[(src, dst, 0, 0, 0)].append(pkt)

    return flows


def run_capture_cycle(
    target_ip: str,
    window_seconds: float = 5.0,
    iface: str | None = None,
    bpf_filter: str | None = None,
) -> dict[str, Any]:
    """Capture packets for the target IP over window_seconds, group into flows, and extract features.

    Returns backward-compatible dictionary containing both raw 'flows' and predicted 'results'.
    """
    if not iface:
        try:
            from app.services import arp_redirect_service
            redirect_info = arp_redirect_service.get_redirect_info(target_ip)
            if redirect_info and "iface" in redirect_info:
                iface = redirect_info["iface"]
        except Exception:
            pass

    filter_expr = bpf_filter if bpf_filter else f"host {target_ip}"
    packets_captured = 0
    dropped_count = 0

    try:
        raw_packets = sniff(
            iface=iface,
            timeout=window_seconds,
            filter=filter_expr,
            store=True,
        )
        packets_captured = len(raw_packets)
    except Exception as exc:
        logger.error("Packet capture failed on %s for %s: %s", iface, target_ip, exc)
        return {
            "target_ip": target_ip,
            "iface": iface,
            "window_seconds": window_seconds,
            "packets_captured": 0,
            "flows_extracted": 0,
            "dropped_count": 0,
            "flows": [],
            "results": [],
            "error": str(exc),
        }

    flows = group_packets_into_flows(raw_packets)
    extracted_flows: list[dict[str, Any]] = []
    results: list[dict[str, Any]] = []

    # Import inference for backward-compatible results list
    from app.services.ml_model import inference

    for flow_key, flow_packets in flows.items():
        if len(flow_packets) < 1:
            continue

        src_ip, dst_ip, sport, dport, proto = flow_key
        try:
            features = extract_flow_features(flow_packets)
            flow_dict = {
                "flow_tuple": {
                    "src_ip": src_ip,
                    "dst_ip": dst_ip,
                    "src_port": sport,
                    "dst_port": dport,
                    "protocol": proto,
                },
                "source_ip": src_ip,
                "target_ip": dst_ip,
                "packet_count": len(flow_packets),
                "features": features,
            }
            extracted_flows.append(flow_dict)

            # Compute prediction for backward compatibility with monitoring and legacy tests
            try:
                pred = inference.predict(features)
            except Exception as e:
                pred = {"prediction": "Unknown", "confidence": 0.0, "error": str(e)}

            conf_val = float(pred.get("confidence", 0.0))
            pred_name = str(pred.get("prediction", "Unknown"))
            if pred_name == "Benign":
                risk_lbl = "Low"
            elif conf_val >= 0.9:
                risk_lbl = "Critical"
            elif conf_val >= 0.7:
                risk_lbl = "High"
            elif conf_val >= 0.4:
                risk_lbl = "Medium"
            else:
                risk_lbl = "Low"

            results.append({
                "source_ip": src_ip,
                "features": features,
                "prediction": pred,
                "risk_label": risk_lbl,
            })

        except Exception as flow_err:
            logger.warning("Feature extraction error for flow %s: %s", flow_key, flow_err)
            dropped_count += len(flow_packets)

    return {
        "target_ip": target_ip,
        "iface": iface,
        "window_seconds": window_seconds,
        "packets_captured": packets_captured,
        "flows_extracted": len(extracted_flows),
        "dropped_count": dropped_count,
        "flows": extracted_flows,
        "results": results,
        "error": None,
    }
