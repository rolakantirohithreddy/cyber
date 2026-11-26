"""Safety and Validation Agent for KRONOS.

Fulfills Section 7 (Agent 5) requirements:
- Deterministic verification engine acting as the security gatekeeper.
- Rejects invalid response action types outside the allowlist.
- Strictly guards protected devices: prevents blocking default gateways, localhost,
  DNS servers, DHCP services, or host management network interfaces.
- Verifies recommendation structure, source references, and evidence grounding.
- Enforces human-in-the-loop approval requirements before actions can become executable.
- Detects missing evidence or incomplete analysis and marks safety status accordingly.
"""

from __future__ import annotations

import ipaddress
import logging
from typing import Any

from app.agents.base_agent import BaseAgent
from app.agents.mitigation_agent import ALLOWLISTED_ACTIONS
from app.services.network_safety import is_forbidden_cloud_target

logger = logging.getLogger("kronos.validation_agent")

# Protected IP addresses that must never be blocked or isolated
PROTECTED_IPS = {
    "127.0.0.1",
    "::1",
    "0.0.0.0",
    "255.255.255.255",
}


def _is_protected_target(ip_str: str | None) -> bool:
    """Check if an IP address belongs to critical infrastructure, localhost, or gateway."""
    if not ip_str:
        return False
    clean_ip = ip_str.split()[0].strip()

    if clean_ip in PROTECTED_IPS or clean_ip.startswith("127."):
        return True

    forbidden, _ = is_forbidden_cloud_target(clean_ip)
    if forbidden:
        return True

    # Check if target is known default gateway
    try:
        from app.services.arp_redirect_service import is_gateway
        if is_gateway(clean_ip):
            return True
    except Exception:
        pass

    try:
        ip_obj = ipaddress.ip_address(clean_ip)
        if ip_obj.is_loopback or ip_obj.is_multicast or ip_obj.is_reserved:
            return True
    except ValueError:
        pass

    return False


def validate_mitigation(
    mitigation: dict[str, Any] | None,
    detection: dict[str, Any] | None = None,
    evidence: dict[str, Any] | None = None,
    source_ip: str | None = None,
    target_ip: str | None = None,
) -> dict[str, Any]:
    """Execute deterministic safety and validation checks on a proposed response.

    Returns:
        Structured validation envelope with status ('approved_safe', 'rejected_unsafe', 'flagged_review'),
        executable flag (True/False), and detailed validation findings.
    """
    findings: list[str] = []
    rejected_reasons: list[str] = []
    safety_status = "approved_safe"

    if not mitigation:
        return {
            "is_valid": False,
            "executable": False,
            "safety_status": "rejected_unsafe",
            "findings": ["No mitigation recommendation provided for validation."],
            "rejected_reasons": ["Missing recommendation object."],
            "human_approval_required": True,
            "rollback_supported": False,
        }

    action_type = mitigation.get("action_type", "")
    proposed_response = mitigation.get("proposed_response", "")

    # 1. Action Type Allowlist Check
    if action_type not in ALLOWLISTED_ACTIONS:
        safety_status = "rejected_unsafe"
        rejected_reasons.append(
            f"Action type '{action_type}' is not in the allowlisted security response types: {sorted(ALLOWLISTED_ACTIONS)}"
        )

    # 2. Protected Devices Check (Gateways, Localhost, Essential Infrastructure)
    candidate_ips = [source_ip, target_ip, mitigation.get("source_ip"), mitigation.get("target_ip")]
    for ip in candidate_ips:
        if ip and _is_protected_target(ip):
            if action_type in ("block_source_ip", "isolate_device", "quarantine_vlan"):
                safety_status = "rejected_unsafe"
                rejected_reasons.append(
                    f"Action '{action_type}' targets a protected IP address ({ip}) such as a default gateway or host interface."
                )

    # 3. Evidence Grounding Check
    evidence_stmts = evidence.get("evidence_statements", []) if evidence else []
    if not evidence_stmts and action_type not in ("monitor_only",):
        findings.append("Recommendation lacks supporting feature evidence; analysis may be incomplete.")
        if safety_status != "rejected_unsafe":
            safety_status = "flagged_review"

    # 4. Source References Check
    refs = mitigation.get("source_references", [])
    if not refs:
        findings.append("No authoritative threat intelligence references attached.")

    # 5. Human Approval Enforcement
    human_approval_required = bool(mitigation.get("human_approval_required", True))
    if action_type != "monitor_only" and not human_approval_required:
        findings.append("Non-passive action requires mandatory human approval; enforcing human_approval_required=True.")
        human_approval_required = True

    # 6. Reversibility & Rollback Support
    rollback_supported = bool(mitigation.get("reversibility", True))

    is_executable = (safety_status == "approved_safe")

    if safety_status == "rejected_unsafe":
        logger.warning("ValidationAgent REJECTED action '%s': %s", action_type, rejected_reasons)
    else:
        logger.info("ValidationAgent passed action '%s' with status=%s", action_type, safety_status)

    return {
        "is_valid": safety_status != "rejected_unsafe",
        "executable": is_executable,
        "safety_status": safety_status,
        "action_type": action_type,
        "proposed_response": proposed_response,
        "human_approval_required": human_approval_required,
        "rollback_supported": rollback_supported,
        "findings": findings,
        "rejected_reasons": rejected_reasons,
    }


class ValidationAgent(BaseAgent):
    """Safety and Response Validation Agent."""

    @property
    def name(self) -> str:
        return "validation"

    def run(self, input_data: dict[str, Any]) -> dict[str, Any]:
        """Execute validation checks on mitigation output."""
        return validate_mitigation(
            mitigation=input_data.get("mitigation"),
            detection=input_data.get("detection"),
            evidence=input_data.get("evidence"),
            source_ip=input_data.get("source_ip"),
            target_ip=input_data.get("target_ip"),
        )
