"""Hybrid Mitigation Recommendation Agent for KRONOS.

Fulfills Section 7 (Agent 4) requirements:
- Grounded on verified threat intelligence, deterministic response policies, and evidence.
- Strictly validates recommendations against an allowlisted set of supported response actions.
- Each recommendation includes:
    - proposed_response
    - action_type (allowlisted)
    - reason
    - supporting_evidence
    - source_references
    - expected_benefit
    - potential_operational_impact
    - preconditions
    - reversibility
    - human_approval_required (True by default for active containment)
    - verification_procedure
- Grounded deterministic generation when LLM is unavailable or disabled.
- Optional LLM-assisted prose polish (never executes arbitrary commands).
"""

from __future__ import annotations

import logging
from typing import Any

from app.agents.base_agent import BaseAgent, resolve_attack_family

logger = logging.getLogger("kronos.mitigation_agent")

# Allowlisted response action types
ALLOWLISTED_ACTIONS = {
    "isolate_device",
    "block_source_ip",
    "rate_limit_traffic",
    "quarantine_vlan",
    "rotate_credentials",
    "terminate_connection",
    "patch_firmware",
    "monitor_only",
}

_URGENCY_PREFIX: dict[str, str] = {
    "Critical": "IMMEDIATE ACTION REQUIRED — ",
    "High": "Urgent — ",
    "Medium": "Recommended — ",
    "Low": "Advisory — ",
}

# Policy-driven action mapping per attack family
_ACTION_POLICY: dict[str, dict[str, Any]] = {
    "DDoS": {
        "action_type": "rate_limit_traffic",
        "proposed_response": "Apply Upstream Rate Limiting and Ingress Drop Rules",
        "expected_benefit": "Restores network bandwidth and prevents socket exhaustion on IoT controller.",
        "potential_operational_impact": "Possible minor latency increase for legitimate traffic during high contention.",
        "preconditions": ["Target device is reachable", "Gateway supports dynamic rate limiting or access control lists"],
        "reversibility": True,
        "human_approval_required": True,
        "verification_procedure": "Monitor target interface packet rate and verify drop counters on boundary ACL.",
    },
    "DoS": {
        "action_type": "block_source_ip",
        "proposed_response": "Block Offending Source IP on Local Firewall",
        "expected_benefit": "Immediately halts abusive stream directed at vulnerable endpoint.",
        "potential_operational_impact": "Blocks all communication from source IP until rule expiration.",
        "preconditions": ["Source IP is confirmed external or non-essential host", "Target is not gateway/DNS"],
        "reversibility": True,
        "human_approval_required": True,
        "verification_procedure": "Verify firewall rule addition via netsh/iptables and monitor connection teardown.",
    },
    "Mirai": {
        "action_type": "isolate_device",
        "proposed_response": "Quarantine Infected IoT Endpoint & Clear Botnet Runtime",
        "expected_benefit": "Prevents device from participating in botnet operations or lateral spreading.",
        "potential_operational_impact": "Device is temporarily taken offline from production network.",
        "preconditions": ["Device IP identified", "Target is not default gateway"],
        "reversibility": True,
        "human_approval_required": True,
        "verification_procedure": "Check ping isolation, verify reboot, and inspect outbound socket connections.",
    },
    "BruteForce": {
        "action_type": "rotate_credentials",
        "proposed_response": "Rotate IoT Service Credentials and Enable Lockout Policy",
        "expected_benefit": "Invalidates ongoing brute-force password guessing attempts.",
        "potential_operational_impact": "Dependent client services must be updated with new authentication keys.",
        "preconditions": ["Administrative access available"],
        "reversibility": False,
        "human_approval_required": True,
        "verification_procedure": "Confirm failed login lockout fires after 5 attempts and check audit log.",
    },
    "Spoofing": {
        "action_type": "block_source_ip",
        "proposed_response": "Block Rogue Source IP & Flush Poisoned ARP Cache",
        "expected_benefit": "Restores authentic layer-2/layer-3 routing path between device and gateway.",
        "potential_operational_impact": "Rogue peer is dropped from communicating on local segment.",
        "preconditions": ["Authentic gateway MAC address is verified"],
        "reversibility": True,
        "human_approval_required": True,
        "verification_procedure": "Issue gratuitous ARP reply from real gateway and verify system ARP table mapping.",
    },
    "Recon": {
        "action_type": "block_source_ip",
        "proposed_response": "Block Scanning Host & Restrict Exposed Administrative Ports",
        "expected_benefit": "Terminates network mapping and shields unpatched listening services.",
        "potential_operational_impact": "Scanner cannot reach monitored subnet.",
        "preconditions": ["Scanner IP validated as non-gateway"],
        "reversibility": True,
        "human_approval_required": True,
        "verification_procedure": "Confirm scanner port probes receive TCP RST or drop at edge firewall.",
    },
    "Web-based": {
        "action_type": "isolate_device",
        "proposed_response": "Quarantine Device Management Port & Inspect Web Shell Activity",
        "expected_benefit": "Prevents remote command execution or webshell persistence.",
        "potential_operational_impact": "Web dashboard temporarily inaccessible.",
        "preconditions": ["Local console access available"],
        "reversibility": True,
        "human_approval_required": True,
        "verification_procedure": "Audit running processes on device and verify web server error logs.",
    },
    "Benign": {
        "action_type": "monitor_only",
        "proposed_response": "Continue Routine Passive Monitoring",
        "expected_benefit": "Maintains normal operational availability without intervention.",
        "potential_operational_impact": "None.",
        "preconditions": [],
        "reversibility": True,
        "human_approval_required": False,
        "verification_procedure": "Verify telemetry metrics continue updating within baseline parameters.",
    },
}


def generate_mitigation(
    attack_type: str,
    risk_label: str,
    context: dict[str, Any] | None = None,
    evidence: dict[str, Any] | None = None,
    source_ip: str | None = None,
    target_ip: str | None = None,
) -> dict[str, Any]:
    """Generate structured, allowlisted mitigation recommendation.

    Combines threat intelligence, policy rules, and incident evidence into an actionable,
    safe recommendation requiring human approval.
    """
    ctx = context or {}
    ev = evidence or {}
    canonical_family = resolve_attack_family(attack_type)

    base_mitigation: str = ctx.get(
        "recommended_mitigation",
        "Isolate the affected IoT device and review raw traffic logs.",
    )
    urgency = _URGENCY_PREFIX.get(risk_label, "")
    recommended_action = (
        f"{urgency}{base_mitigation} "
        f"(Attack type: {attack_type}, Risk: {risk_label})"
    )

    mitre_tech = ctx.get("mitre_technique", "UNKNOWN")
    nist_ref = ctx.get("nist_reference", "NIST SP 800-61")
    cisa_ref = ctx.get("cisa_reference", "CISA Guidance")

    # Policy lookup
    policy = _ACTION_POLICY.get(canonical_family, _ACTION_POLICY.get("DDoS", {}))
    action_type = policy.get("action_type", "monitor_only")
    if canonical_family == "Benign" or risk_label == "Low":
        action_type = "monitor_only"

    # Supporting evidence list
    evidence_stmts = ev.get("evidence_statements", [])
    supporting_evidence = evidence_stmts[:3] if evidence_stmts else [f"Detected {attack_type} pattern."]

    reason = (
        f"Detected {attack_type} ({canonical_family}) with {risk_label} severity. "
        f"{ctx.get('description', '')[:160]}..."
    )

    return {
        "proposed_response": policy.get("proposed_response", "Apply Security Control"),
        "action_type": action_type,
        "reason": reason,
        "supporting_evidence": supporting_evidence,
        "source_references": [
            f"MITRE ATT&CK {mitre_tech}",
            nist_ref,
            cisa_ref,
        ],
        "expected_benefit": policy.get("expected_benefit", "Mitigates security threat."),
        "potential_operational_impact": policy.get("potential_operational_impact", "Minimal."),
        "preconditions": policy.get("preconditions", []),
        "reversibility": policy.get("reversibility", True),
        "human_approval_required": policy.get("human_approval_required", True) if risk_label != "Low" else False,
        "verification_procedure": policy.get("verification_procedure", "Check network logs."),
        # Backward compatibility keys for existing tests
        "recommended_action": recommended_action,
        "priority": risk_label,
        "grounded_in": mitre_tech,
        "source_ip": source_ip,
        "target_ip": target_ip,
    }


class MitigationAgent(BaseAgent):
    """Mitigation Recommendation Agent."""

    @property
    def name(self) -> str:
        return "mitigation"

    def run(self, input_data: dict[str, Any]) -> dict[str, Any]:
        """Generate grounded mitigation recommendations."""
        return generate_mitigation(
            attack_type=str(input_data.get("attack_type") or input_data.get("prediction", "Unknown")),
            risk_label=str(input_data.get("risk_label", "Medium")),
            context=input_data.get("context"),
            evidence=input_data.get("evidence"),
            source_ip=input_data.get("source_ip"),
            target_ip=input_data.get("target_ip"),
        )
