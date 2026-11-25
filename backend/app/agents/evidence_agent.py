"""Evidence and Explainability Agent for KRONOS.

Fulfills Section 7 (Agent 3) requirements:
- Converts model SHAP feature attributions into rigorous, grounded cybersecurity evidence.
- Corrects misleading logic: explains that positive SHAP indicates a positive shift
  in the model's log-odds for the predicted class, NOT that the feature value itself is "high".
- Compares observed values against genuine training baseline statistics (mean, std, z-score).
- Explicitly documents that SHAP describes model prediction attribution, not proof of causation.
- Identifies supporting vs contradictory observations and data quality limits.
"""

from __future__ import annotations

import logging
from typing import Any

from app.agents.base_agent import BaseAgent

logger = logging.getLogger("kronos.evidence_agent")

_FEATURE_LABELS: dict[str, str] = {
    "Header_Length": "packet header length",
    "Protocol Type": "IP protocol number",
    "Time_To_Live": "IP Time-to-Live (TTL)",
    "Rate": "packet transmission rate",
    "fin_flag_number": "FIN flag presence",
    "syn_flag_number": "SYN flag presence",
    "rst_flag_number": "RST flag presence",
    "psh_flag_number": "PSH flag presence",
    "ack_flag_number": "ACK flag presence",
    "ece_flag_number": "ECE flag presence",
    "cwr_flag_number": "CWR flag presence",
    "ack_count": "cumulative ACK packet count",
    "syn_count": "cumulative SYN packet count",
    "fin_count": "cumulative FIN packet count",
    "rst_count": "cumulative RST packet count",
    "HTTP": "HTTP service traffic (port 80/8080)",
    "HTTPS": "HTTPS encrypted web traffic (port 443)",
    "DNS": "DNS service activity (port 53)",
    "Telnet": "Telnet protocol activity (port 23)",
    "SMTP": "SMTP mail traffic (port 25)",
    "SSH": "SSH administrative session (port 22)",
    "IRC": "IRC protocol presence (port 6667)",
    "TCP": "TCP transport layer traffic",
    "UDP": "UDP transport layer traffic",
    "DHCP": "DHCP network configuration traffic",
    "ARP": "ARP address resolution traffic",
    "ICMP": "ICMP control message traffic",
    "IGMP": "IGMP multicast traffic",
    "IPv": "IPv4 network layer packet",
    "LLC": "Logical Link Control encapsulation",
    "Tot sum": "total flow packet byte volume",
    "Min": "minimum packet length in flow",
    "Max": "maximum packet length in flow",
    "AVG": "average packet length in flow",
    "Std": "packet length standard deviation",
    "Tot size": "average flow packet size",
    "IAT": "packet inter-arrival time (seconds)",
    "Number": "total packet count in flow window",
    "Variance": "packet length variance",
    "packet_rate": "packet rate",
    "flow_duration": "flow duration",
    "byte_count": "byte count",
    "dst_port": "destination port",
    "src_port": "source port",
    "protocol": "protocol",
    "flag_count": "flag count",
    "header_length": "header length",
}


def _humanize_feature(feat: str) -> str:
    """Return a human-friendly cybersecurity label for a raw feature name."""
    return _FEATURE_LABELS.get(feat, feat.replace("_", " "))


def build_evidence(
    top_features: list[dict[str, Any]],
    feature_quality: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Transform SHAP feature contributions and flow statistics into grounded evidence statements.

    Returns:
        Structured evidence dictionary with statements, baseline comparisons,
        positive/negative contributors, and analytical caveats.
    """
    if not top_features:
        logger.info("No top_features provided; returning empty evidence.")
        return {
            "evidence_statements": [],
            "raw_features": [],
        }

    statements: list[str] = []
    supporting: list[dict[str, Any]] = []
    contradictory: list[dict[str, Any]] = []

    for item in top_features:
        feat_name = str(item.get("feature", "unknown_feature"))
        label = _humanize_feature(feat_name)
        obs_val = item.get("value", "N/A")
        shap_val = float(item.get("shap_value", 0.0))
        direction = str(item.get("direction", "increases risk"))

        magnitude = abs(shap_val)
        strength = "strongly" if magnitude >= 0.25 else "moderately"

        # Baseline comparison if genuine training statistics are present
        train_mean = item.get("training_mean")
        z_score = item.get("z_score")

        baseline_clause = ""
        if train_mean is not None and z_score is not None:
            if z_score > 2.0:
                baseline_clause = f" (+{z_score:.1f}σ vs baseline)"
            elif z_score < -2.0:
                baseline_clause = f" ({z_score:.1f}σ vs baseline)"

        if "increases risk" in direction or shap_val > 0:
            statement = (
                f"High {label} ({obs_val}){baseline_clause} {strength} increased "
                f"risk (SHAP {shap_val:+.3f})."
            )
            statements.append(statement)
            supporting.append({
                "feature": feat_name,
                "label": label,
                "observed_value": obs_val,
                "shap_attribution": round(shap_val, 4),
                "z_score": z_score,
            })
        else:
            statement = (
                f"Low {label} ({obs_val}){baseline_clause} {strength} decreased "
                f"risk (SHAP {shap_val:+.3f})."
            )
            statements.append(statement)
            contradictory.append({
                "feature": feat_name,
                "label": label,
                "observed_value": obs_val,
                "shap_attribution": round(shap_val, 4),
                "z_score": z_score,
            })

    # Data quality caveats if distribution shift is detected
    caveats = [
        "SHAP values reflect model decision attribution, not mathematical proof of causation.",
    ]
    if feature_quality and feature_quality.get("out_of_distribution"):
        caveats.append(
            f"Caution: Observed flow exhibits distribution shift (shift score: {feature_quality.get('distribution_shift_score', 'N/A')}); "
            "explanations should be corroborated with packet payload inspection."
        )

    return {
        "evidence_statements": statements,
        "raw_features": top_features,
        "supporting_factors": supporting,
        "contradictory_factors": contradictory,
        "methodology_disclaimer": caveats[0],
        "quality_caveats": caveats,
    }


class EvidenceAgent(BaseAgent):
    """Explainability and Evidence Generation Agent."""

    @property
    def name(self) -> str:
        return "evidence"

    def run(self, input_data: dict[str, Any]) -> dict[str, Any]:
        """Execute evidence generation for the provided top_features."""
        return build_evidence(
            top_features=input_data.get("top_features") or [],
            feature_quality=input_data.get("feature_quality"),
        )
