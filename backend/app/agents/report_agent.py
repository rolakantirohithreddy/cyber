"""Report Agent for KRONOS.

Fulfills Section 7 (Agent 6) requirements:
- Assembles complete, professional, structured incident reports from prior agent outputs.
- Maintains accuracy and resilience even when an individual agent fails or produces partial results.
- Produces:
    - executive_summary
    - incident_description
    - detection_confidence
    - evidence
    - risk_assessment
    - threat_intelligence_references
    - recommended_response
    - response_status
    - timeline
    - limitations
    - analyst_notes
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from app.agents.base_agent import BaseAgent, resolve_attack_family

logger = logging.getLogger("kronos.report_agent")


def generate_incident_report(
    detection: dict[str, Any],
    risk: dict[str, Any] | None = None,
    evidence: dict[str, Any] | None = None,
    context: dict[str, Any] | None = None,
    mitigation: dict[str, Any] | None = None,
    validation: dict[str, Any] | None = None,
    source_ip: str | None = None,
    target_ip: str | None = None,
    request_id: str | None = None,
    errors: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Assemble a structured incident summary report from available agent outputs."""
    errors_map = errors or {}

    pred = str(detection.get("prediction", "Unknown"))
    category = detection.get("attack_category") or resolve_attack_family(pred)
    conf = float(detection.get("confidence", 0.0))
    ts = detection.get("timestamp") or datetime.now(timezone.utc).isoformat()
    if isinstance(ts, datetime):
        ts = ts.isoformat()

    risk_data = risk or {}
    risk_score = risk_data.get("risk_score", 0.0)
    risk_label = risk_data.get("risk_label", "Low")

    ev_data = evidence or {}
    evidence_stmts = ev_data.get("evidence_statements", [])
    raw_feats = ev_data.get("raw_features", [])

    ctx_data = context or {}
    tech_id = ctx_data.get("mitre_technique", "UNKNOWN")
    tech_name = ctx_data.get("technique_name", "Uncategorized Activity")
    desc = ctx_data.get("description", "No threat context available.")

    mit_data = mitigation or {}
    proposed_resp = mit_data.get("proposed_response", "Monitor activity.")
    action_type = mit_data.get("action_type", "monitor_only")

    val_data = validation or {}
    safety_status = val_data.get("safety_status", "approved_safe")
    executable = val_data.get("executable", False)

    # 1. Executive Summary
    if pred == "Benign" or category == "Benign":
        exec_summary = (
            f"Routine baseline traffic observed for device {target_ip or 'monitored host'}. "
            f"Detection confidence is {conf:.1%} with risk level {risk_label} ({risk_score:.1f}/100). "
            "No active intervention is required."
        )
    else:
        exec_summary = (
            f"A security incident of type '{pred}' (Family: {category}) was detected targeting {target_ip or 'network endpoint'} "
            f"from source {source_ip or 'external IP'}. Risk level assessed as {risk_label} (Score: {risk_score:.1f}/100) "
            f"with model confidence {conf:.1%}. Recommended containment: {proposed_resp}."
        )

    # 2. Timeline
    timeline = [
        {"timestamp": ts, "event": "Network flow detected and classified by Stage 1 & Stage 2 models."},
        {"timestamp": ts, "event": f"Threat intelligence retrieved for MITRE technique {tech_id} ({tech_name})."},
        {"timestamp": ts, "event": f"Risk assessed as {risk_label} (Score {risk_score:.1f}/100)."},
        {"timestamp": ts, "event": f"Mitigation proposed: {proposed_resp} (Safety: {safety_status})."},
    ]

    # 3. Limitations & Disclaimers
    limitations = [
        "Classification is based on statistical flow features and SHAP tree attribution; it does not replace forensic packet payload analysis.",
        "Responses require authorized human approval before execution to prevent accidental disruption of critical IoT devices.",
    ]
    if errors_map:
        limitations.append(f"Partial analysis: Some agents encountered non-fatal errors during execution: {list(errors_map.keys())}.")
    if detection.get("feature_quality", {}).get("out_of_distribution"):
        limitations.append("Warning: Features exhibited distribution shift relative to training dataset.")

    # 4. Analyst Notes
    analyst_notes = [
        f"Grounded in MITRE ATT&CK {tech_id}: {desc[:200]}...",
        f"Action status: {'Executable (Approved Safe)' if executable else 'Pending Review / Guarded'}.",
    ]

    return {
        "report_id": f"RPT-{request_id or 'GEN'}",
        "request_id": request_id,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "executive_summary": exec_summary,
        "incident_description": f"Incident {pred} detected on {target_ip or 'monitored IoT host'} from {source_ip or 'remote host'}.",
        "detection_confidence": {
            "prediction": pred,
            "category": category,
            "confidence": conf,
            "stage1_probability": detection.get("stage1_probability", conf),
            "stage2_probability": detection.get("stage2_probability", conf),
            "interpretation": detection.get("confidence_interpretation", ""),
        },
        "evidence": {
            "evidence_statements": evidence_stmts,
            "top_features": raw_feats[:5],
            "methodology_disclaimer": ev_data.get("methodology_disclaimer", ""),
        },
        "risk_assessment": {
            "risk_score": risk_score,
            "risk_label": risk_label,
            "severity": risk_label,
            "factors": risk_data.get("factors", {}),
            "reasoning": risk_data.get("reasoning", ""),
            "review_priority": risk_data.get("recommended_review_priority", "Routine"),
        },
        "threat_intelligence_references": {
            "mitre_technique": tech_id,
            "technique_name": tech_name,
            "source_url": ctx_data.get("source_url", "https://attack.mitre.org/"),
            "nist_reference": ctx_data.get("nist_reference", "NIST SP 800-61"),
            "cisa_reference": ctx_data.get("cisa_reference", "CISA Guidance"),
        },
        "recommended_response": {
            "proposed_response": proposed_resp,
            "action_type": action_type,
            "safety_status": safety_status,
            "human_approval_required": val_data.get("human_approval_required", True),
            "rollback_supported": val_data.get("rollback_supported", True),
            "verification_procedure": mit_data.get("verification_procedure", ""),
        },
        "response_status": "Awaiting Review" if pred != "Benign" else "Resolved (Benign)",
        "timeline": timeline,
        "limitations": limitations,
        "analyst_notes": analyst_notes,
    }


class ReportAgent(BaseAgent):
    """Incident Report Synthesis Agent."""

    @property
    def name(self) -> str:
        return "report"

    def run(self, input_data: dict[str, Any]) -> dict[str, Any]:
        """Synthesize structured incident report from input bundle."""
        return generate_incident_report(
            detection=input_data.get("detection", {}),
            risk=input_data.get("risk_assessment"),
            evidence=input_data.get("evidence"),
            context=input_data.get("context"),
            mitigation=input_data.get("mitigation"),
            validation=input_data.get("validation"),
            source_ip=input_data.get("source_ip"),
            target_ip=input_data.get("target_ip"),
            request_id=input_data.get("request_id"),
            errors=input_data.get("errors"),
        )
