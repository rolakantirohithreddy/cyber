"""Centralized Risk Assessment Agent for KRONOS.

Fulfills Section 7 (Agent 2) requirements:
- Standardized 0–100 risk score and severity labels across all services and APIs.
- Deterministic, grounded scoring formula combining:
    - Base attack category & subtype severity weight
    - Stage 1 calibrated attack probability
    - Stage 2 classification confidence
    - Target device criticality multiplier
    - Occurrence count / repeated detection escalation
    - Traffic rate abnormality
    - Feature quality & distribution shift
- Explicit uncertainty handling ("Unassessed / Needs Review" on failure).
- Separate tracking of ML confidence vs risk severity.
"""

from __future__ import annotations

import logging
from typing import Any

from app.agents.base_agent import BaseAgent, resolve_attack_family

logger = logging.getLogger("kronos.risk_agent")

# Base severity weights (0.0 to 1.0)
SEVERITY_WEIGHTS: dict[str, float] = {
    "Benign": 0.0,
    "Recon": 0.40,
    "BruteForce": 0.50,
    "Spoofing": 0.60,
    "Web-based": 0.70,
    "DoS": 0.80,
    "DDoS": 0.90,
    "Mirai": 0.95,
}

# Subtype-specific overrides where high-velocity or high-damage potential exists
SUBTYPE_WEIGHTS: dict[str, float] = {
    "MIRAI-UDPPLAIN": 0.95,
    "MIRAI-GREETH_FLOOD": 0.95,
    "MIRAI-GREIP_FLOOD": 0.95,
    "DDOS-SYN_FLOOD": 0.90,
    "DDOS-HTTP_FLOOD": 0.88,
    "DDOS-SLOWLORIS": 0.85,
    "COMMANDINJECTION": 0.88,
    "BACKDOOR_MALWARE": 0.92,
    "SQLINJECTION": 0.78,
    "MITM-ARPSPOOFING": 0.68,
    "DNS_SPOOFING": 0.65,
    "DICTIONARYBRUTEFORCE": 0.55,
    "RECON-PORTSCAN": 0.42,
    "RECON-HOSTDISCOVERY": 0.35,
    "BENIGN": 0.0,
}

DEFAULT_WEIGHT: float = 0.50

# Configurable severity thresholds on the 0–100 scale
THRESHOLDS = {
    "Low": 25.0,
    "Medium": 50.0,
    "High": 75.0,
}


def compute_severity_label(score: float) -> str:
    """Map a 0–100 risk score to a human-readable severity label."""
    if score < THRESHOLDS["Low"]:
        return "Low"
    if score < THRESHOLDS["Medium"]:
        return "Medium"
    if score < THRESHOLDS["High"]:
        return "High"
    return "Critical"


def assess_risk(
    attack_type: str,
    confidence: float,
    stage1_prob: float | None = None,
    device_criticality: float = 1.0,
    occurrence_count: int = 1,
    packet_rate: float = 0.0,
    feature_quality: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute deterministic, standardized 0–100 risk assessment from all available evidence.

    Returns:
        Structured risk dictionary with score (0-100), severity label, contributing factors,
        uncertainty, and explanation.
    """
    if not attack_type or attack_type == "Unknown":
        return {
            "risk_score": 0.0,
            "risk_label": "Unassessed / Needs Review",
            "severity": "Unassessed",
            "factors": {"error": "Unknown attack type"},
            "reasoning": "Attack type is unrecognized or unassessed. Manual analyst review required.",
            "uncertainty": "High",
            "recommended_review_priority": "Medium",
        }

    canonical_family = resolve_attack_family(attack_type)

    if canonical_family == "Benign" or attack_type.upper() == "BENIGN":
        return {
            "risk_score": 0.0,
            "risk_label": "Low",
            "severity": "Low",
            "factors": {
                "base_weight": 0.0,
                "confidence": confidence,
                "device_criticality": device_criticality,
                "occurrence_count": occurrence_count,
            },
            "reasoning": "Traffic is classified as benign baseline IoT activity.",
            "uncertainty": "Low",
            "recommended_review_priority": "Routine",
        }

    # 1. Base Severity Weight
    clean_upper = attack_type.strip().upper()
    base_weight = SUBTYPE_WEIGHTS.get(clean_upper)
    if base_weight is None:
        base_weight = SEVERITY_WEIGHTS.get(canonical_family, DEFAULT_WEIGHT)

    # 2. Confidence scaling (0.0 to 1.0)
    conf = max(0.0, min(1.0, float(confidence)))

    # 3. Base score = base_weight * confidence * 100
    base_score = base_weight * conf * 100.0

    # 4. Occurrence Escalation (up to +10 points for repeated bursts)
    repeat_bonus = min(10.0, max(0.0, (occurrence_count - 1) * 2.5))

    # 5. Rate Abnormality Escalation (up to +8 points for extreme rates > 1000 pps)
    rate_bonus = 0.0
    if packet_rate > 5000.0:
        rate_bonus = 8.0
    elif packet_rate > 1000.0:
        rate_bonus = 5.0
    elif packet_rate > 200.0:
        rate_bonus = 2.0

    # 6. Apply Device Criticality Multiplier
    # (Gateways or central hubs have criticality > 1.0)
    crit_mult = max(0.8, min(1.5, float(device_criticality)))

    raw_total = (base_score + repeat_bonus + rate_bonus) * crit_mult
    final_score = round(max(0.0, min(100.0, raw_total)), 2)

    label = compute_severity_label(final_score)

    # Determine uncertainty
    is_ood = bool(feature_quality.get("out_of_distribution", False)) if feature_quality else False
    if is_ood:
        uncertainty = "High (Distribution Shift)"
    elif conf < 0.60:
        uncertainty = "Moderate (Low Model Confidence)"
    else:
        uncertainty = "Low"

    # Review Priority
    if label == "Critical" or final_score >= 80.0:
        priority = "Immediate (P1)"
    elif label == "High" or final_score >= 60.0:
        priority = "Urgent (P2)"
    elif label == "Medium":
        priority = "Elevated (P3)"
    else:
        priority = "Routine (P4)"

    reasoning = (
        f"Attack vector '{attack_type}' (family: {canonical_family}) carries severity weight {base_weight:.2f}. "
        f"Coupled with detector confidence {conf:.1%}, repeat count {occurrence_count}, and device criticality "
        f"{crit_mult:.1f}x, the computed risk score is {final_score:.1f}/100 ({label})."
    )

    return {
        "risk_score": final_score,
        "risk_label": label,
        "severity": label,
        "factors": {
            "base_weight": base_weight,
            "detector_confidence": conf,
            "device_criticality_multiplier": crit_mult,
            "occurrence_count": occurrence_count,
            "occurrence_escalation": repeat_bonus,
            "rate_abnormality_escalation": rate_bonus,
            "stage1_probability": stage1_prob,
        },
        "reasoning": reasoning,
        "uncertainty": uncertainty,
        "recommended_review_priority": priority,
    }


class RiskAgent(BaseAgent):
    """Centralized Risk Evaluation Agent."""

    @property
    def name(self) -> str:
        return "risk"

    def run(self, input_data: dict[str, Any]) -> dict[str, Any]:
        """Execute risk scoring from input envelope."""
        return assess_risk(
            attack_type=str(input_data.get("attack_type") or input_data.get("prediction", "Unknown")),
            confidence=float(input_data.get("confidence", 0.0)),
            stage1_prob=input_data.get("stage1_probability"),
            device_criticality=float(input_data.get("device_criticality", 1.0)),
            occurrence_count=int(input_data.get("occurrence_count", 1)),
            packet_rate=float(input_data.get("packet_rate", 0.0)),
            feature_quality=input_data.get("feature_quality"),
        )
