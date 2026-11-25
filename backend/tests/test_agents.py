"""Unit tests for KRONOS incident-analysis agents."""

from typing import Any

import pytest

from app.agents import (
    evidence_agent,
    mitigation_agent,
    orchestrator,
    rag_agent,
    risk_agent,
)
from app.agents.base_agent import BaseAgent
from app.agents.evidence_agent import EvidenceAgent
from app.agents.mitigation_agent import MitigationAgent
from app.agents.rag_agent import RAGAgent
from app.agents.risk_agent import RiskAgent


# ---- RAG Agent ----


def test_rag_agent_retrieves_known_attack_context() -> None:
    """Retrieve a knowledge-base record for a supported attack type."""
    context = rag_agent.retrieve_context("Mirai")

    assert context["attack_type"] == "Mirai"
    assert context["mitre_technique"]
    assert context["recommended_mitigation"]


def test_rag_agent_returns_generic_unknown_fallback() -> None:
    """Return a manual-review recommendation for an unknown attack type."""
    context = rag_agent.retrieve_context("NovelAttack")

    assert context["attack_type"] == "NovelAttack"
    assert context["mitre_technique"] == "UNKNOWN"
    assert "manual review" in context["description"].lower()


def test_rag_agent_run_with_valid_input() -> None:
    """Verify RAGAgent.run() returns context for a known attack type."""
    agent = RAGAgent()
    result = agent.run({"attack_type": "DDoS"})

    assert result["attack_type"] == "DDoS"
    assert result["mitre_technique"] == "T1498"


def test_rag_agent_execute_catches_exception(monkeypatch: pytest.MonkeyPatch) -> None:
    """The execute() wrapper returns success=false instead of raising."""
    def broken_run(self: BaseAgent, input_data: dict[str, Any]) -> dict[str, Any]:
        raise RuntimeError("knowledge base corrupt")

    monkeypatch.setattr(RAGAgent, "run", broken_run)
    envelope = RAGAgent().execute({"attack_type": "DDoS"})

    assert envelope["agent"] == "rag"
    assert envelope["success"] is False
    assert envelope["output"] is None
    assert "knowledge base corrupt" in envelope["error"]
    assert isinstance(envelope["latency_ms"], float)


# ---- Risk Agent ----


def test_risk_agent_weights_confidence() -> None:
    """Increase the risk score when confidence increases for the same class."""
    lower_confidence = risk_agent.assess_risk("DDoS", 0.4)
    higher_confidence = risk_agent.assess_risk("DDoS", 0.9)

    assert higher_confidence["risk_score"] > lower_confidence["risk_score"]
    assert higher_confidence["risk_label"] == "Critical"


def test_risk_agent_benign_is_low() -> None:
    """Benign traffic should always score Low regardless of confidence."""
    result = risk_agent.assess_risk("Benign", 0.99)

    assert result["risk_score"] == 0.0
    assert result["risk_label"] == "Low"


def test_risk_agent_run_with_valid_input() -> None:
    """Verify RiskAgent.run() returns expected keys."""
    agent = RiskAgent()
    result = agent.run({"attack_type": "Mirai", "confidence": 0.95})

    assert "risk_score" in result
    assert "risk_label" in result
    assert "reasoning" in result


def test_risk_agent_execute_catches_exception(monkeypatch: pytest.MonkeyPatch) -> None:
    """The execute() wrapper returns success=false instead of raising."""
    def broken_run(self: BaseAgent, input_data: dict[str, Any]) -> dict[str, Any]:
        raise ValueError("invalid confidence range")

    monkeypatch.setattr(RiskAgent, "run", broken_run)
    envelope = RiskAgent().execute({"attack_type": "DDoS", "confidence": 0.9})

    assert envelope["agent"] == "risk"
    assert envelope["success"] is False
    assert envelope["output"] is None
    assert "invalid confidence range" in envelope["error"]


# ---- Evidence Agent ----


def test_evidence_agent_formats_feature_contribution() -> None:
    """Turn a high-contribution feature into a readable statement."""
    evidence = evidence_agent.build_evidence(
        [
            {
                "feature": "packet_rate",
                "value": 88.2,
                "shap_value": 0.31,
                "direction": "increases risk",
            }
        ]
    )

    assert "High packet rate (88.2) strongly increased" in evidence[
        "evidence_statements"
    ][0]
    assert len(evidence["raw_features"]) == 1


def test_evidence_agent_handles_empty_features() -> None:
    """Return empty evidence collections when no features were provided."""
    evidence = evidence_agent.build_evidence([])

    assert evidence == {"evidence_statements": [], "raw_features": []}


def test_evidence_agent_run_with_valid_input() -> None:
    """Verify EvidenceAgent.run() returns expected keys."""
    agent = EvidenceAgent()
    result = agent.run({"top_features": [
        {"feature": "byte_count", "value": 640.0, "shap_value": -0.15, "direction": "decreases risk"},
    ]})

    assert "evidence_statements" in result
    assert "raw_features" in result
    assert len(result["evidence_statements"]) == 1


def test_evidence_agent_execute_catches_exception(monkeypatch: pytest.MonkeyPatch) -> None:
    """The execute() wrapper returns success=false instead of raising."""
    def broken_run(self: BaseAgent, input_data: dict[str, Any]) -> dict[str, Any]:
        raise TypeError("unexpected feature format")

    monkeypatch.setattr(EvidenceAgent, "run", broken_run)
    envelope = EvidenceAgent().execute({"top_features": []})

    assert envelope["agent"] == "evidence"
    assert envelope["success"] is False
    assert "unexpected feature format" in envelope["error"]


# ---- Mitigation Agent ----


def test_mitigation_agent_uses_risk_label_as_priority() -> None:
    """Include the risk label and retrieved technique in the recommendation."""
    mitigation = mitigation_agent.generate_mitigation(
        "DDoS",
        "High",
        {
            "mitre_technique": "T1498",
            "recommended_mitigation": "Rate-limit abusive sources.",
        },
    )

    assert mitigation["priority"] == "High"
    assert mitigation["grounded_in"] == "T1498"
    assert "Rate-limit abusive sources" in mitigation["recommended_action"]


def test_mitigation_agent_run_with_valid_input() -> None:
    """Verify MitigationAgent.run() returns expected keys."""
    agent = MitigationAgent()
    result = agent.run({
        "attack_type": "DoS",
        "risk_label": "Critical",
        "context": {"mitre_technique": "T1499", "recommended_mitigation": "Block sources."},
    })

    assert result["priority"] == "Critical"
    assert "IMMEDIATE ACTION REQUIRED" in result["recommended_action"]


def test_mitigation_agent_execute_catches_exception(monkeypatch: pytest.MonkeyPatch) -> None:
    """The execute() wrapper returns success=false instead of raising."""
    def broken_run(self: BaseAgent, input_data: dict[str, Any]) -> dict[str, Any]:
        raise RuntimeError("LLM service timeout")

    monkeypatch.setattr(MitigationAgent, "run", broken_run)
    envelope = MitigationAgent().execute({"attack_type": "DDoS", "risk_label": "High", "context": {}})

    assert envelope["agent"] == "mitigation"
    assert envelope["success"] is False
    assert "LLM service timeout" in envelope["error"]


# ---- Orchestrator ----


def test_orchestrator_returns_partial_report_when_agent_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Record agent errors while allowing remaining pipeline steps to finish."""
    def fail_risk_assessment(attack_type: str, confidence: float) -> dict[str, Any]:
        """Simulate a risk agent failure for pipeline resilience coverage."""
        raise RuntimeError("risk service unavailable")

    monkeypatch.setattr(risk_agent, "assess_risk", fail_risk_assessment)
    report = orchestrator.run_pipeline(
        {
            "prediction": "DDoS",
            "confidence": 0.9,
            "top_features": [],
            "latency_ms": 10.0,
            "request_id": "test-request",
        }
    )

    assert report["errors"]["risk"] == "risk service unavailable"
    assert report["risk_assessment"]["risk_label"] == "Low"
    assert report["context"]["attack_type"] == "DDoS"
    assert report["mitigation"]["priority"] == "Low"
    assert report["agent_latencies_ms"]["total"] >= 0.0


def test_orchestrator_full_success() -> None:
    """Verify a fully successful pipeline has empty errors."""
    report = orchestrator.run_pipeline(
        {
            "prediction": "Mirai",
            "confidence": 0.92,
            "top_features": [
                {"feature": "packet_rate", "value": 120.5, "shap_value": 0.35, "direction": "increases risk"},
            ],
            "latency_ms": 12.0,
            "request_id": "success-test",
        }
    )

    assert report["errors"] == {}
    assert report["risk_assessment"]["risk_label"] == "Critical"
    assert report["context"]["attack_type"] == "Mirai"
    assert report["mitigation"] is not None
    assert report["evidence"]["evidence_statements"]
    assert report["agent_latencies_ms"]["total"] > 0.0


def test_stage2_subclass_labels_map_to_canonical_families() -> None:
    """Granular Stage-2 CICIoT2023 predictions resolve to MITRE context and risk weights."""
    ddos_ctx = rag_agent.retrieve_context("DDOS-SYN_FLOOD")
    assert ddos_ctx["mitre_technique"] == "T1498"
    assert ddos_ctx["technique_name"] == "Network Denial of Service"

    mirai_ctx = rag_agent.retrieve_context("MIRAI-UDPPLAIN")
    assert mirai_ctx["mitre_technique"] == "T1078"

    recon_ctx = rag_agent.retrieve_context("RECON-PORTSCAN")
    assert recon_ctx["mitre_technique"] == "T1046"

    sqli_ctx = rag_agent.retrieve_context("SQLINJECTION")
    assert sqli_ctx["mitre_technique"] == "T1190"

    ddos_risk = risk_agent.assess_risk("DDOS-SYN_FLOOD", 0.98)
    assert ddos_risk["risk_score"] == round(0.9 * 0.98 * 100, 2)
    assert ddos_risk["risk_label"] == "Critical"


# ---- Safety Validation Agent (Agent 5) ----


def test_validation_agent_approves_safe_mitigation() -> None:
    """Validate a structured allowlisted response action targeting external attacker."""
    from app.agents.validation_agent import ValidationAgent, validate_mitigation

    mit = {
        "action_type": "block_source_ip",
        "proposed_response": "Block Offending Source IP on Local Firewall",
        "human_approval_required": True,
        "reversibility": True,
        "source_references": ["MITRE T1498"],
    }
    evidence = {"evidence_statements": ["High packet rate observed."]}

    val = validate_mitigation(mit, evidence=evidence, source_ip="198.51.100.42", target_ip="192.168.1.100")
    assert val["is_valid"] is True
    assert val["safety_status"] == "approved_safe"
    assert val["executable"] is True
    assert val["human_approval_required"] is True

    # Test via BaseAgent execute()
    envelope = ValidationAgent().execute({
        "mitigation": mit,
        "evidence": evidence,
        "source_ip": "198.51.100.42",
        "target_ip": "192.168.1.100",
    })
    assert envelope["agent"] == "validation"
    assert envelope["success"] is True
    assert envelope["output"]["is_valid"] is True


def test_validation_agent_rejects_blocking_protected_gateway() -> None:
    """Reject any attempt to block or isolate default gateway or localhost."""
    from app.agents.validation_agent import validate_mitigation

    mit = {
        "action_type": "block_source_ip",
        "proposed_response": "Block Offending Source IP",
        "human_approval_required": True,
    }
    # Test localhost protection
    val_local = validate_mitigation(mit, source_ip="127.0.0.1")
    assert val_local["is_valid"] is False
    assert val_local["safety_status"] == "rejected_unsafe"
    assert val_local["executable"] is False
    assert any("protected" in r.lower() for r in val_local["rejected_reasons"])


def test_validation_agent_rejects_disallowed_action() -> None:
    """Reject arbitrary or unallowlisted action types."""
    from app.agents.validation_agent import validate_mitigation

    mit = {
        "action_type": "arbitrary_shell_command",
        "proposed_response": "Format hard drive",
    }
    val = validate_mitigation(mit, source_ip="192.168.1.50")
    assert val["is_valid"] is False
    assert val["safety_status"] == "rejected_unsafe"
    assert any("allowlisted" in r.lower() for r in val["rejected_reasons"])


# ---- Report Agent (Agent 6) ----


def test_report_agent_synthesizes_structured_summary() -> None:
    """Verify ReportAgent produces executive summary, timeline, and structured sections."""
    from app.agents.report_agent import ReportAgent, generate_incident_report

    detection = {
        "prediction": "DDOS-SYN_FLOOD",
        "attack_category": "DDoS",
        "confidence": 0.95,
        "timestamp": "2026-11-24T12:00:00Z",
    }
    risk = {"risk_score": 85.5, "risk_label": "Critical"}
    evidence = {"evidence_statements": ["High syn_count (+3.5σ above baseline)"]}
    context = {"mitre_technique": "T1498", "technique_name": "Network Denial of Service"}
    mitigation = {"proposed_response": "Apply rate limiting", "action_type": "rate_limit_traffic"}
    validation = {"safety_status": "approved_safe", "executable": True}

    rep = generate_incident_report(
        detection=detection,
        risk=risk,
        evidence=evidence,
        context=context,
        mitigation=mitigation,
        validation=validation,
        source_ip="198.51.100.10",
        target_ip="192.168.1.50",
        request_id="req-test-123",
    )

    assert "report_id" in rep
    assert "executive_summary" in rep
    assert "DDOS-SYN_FLOOD" in rep["executive_summary"]
    assert "198.51.100.10" in rep["executive_summary"]
    assert len(rep["timeline"]) >= 3
    assert rep["response_status"] == "Awaiting Review"
    assert len(rep["limitations"]) >= 1

    # Test via BaseAgent execute()
    envelope = ReportAgent().execute({
        "detection": detection,
        "risk_assessment": risk,
        "evidence": evidence,
        "context": context,
        "mitigation": mitigation,
        "validation": validation,
        "source_ip": "198.51.100.10",
        "target_ip": "192.168.1.50",
        "request_id": "req-test-123",
    })
    assert envelope["agent"] == "report"
    assert envelope["success"] is True
    assert envelope["output"]["report_id"] == "RPT-req-test-123"


def test_orchestrator_execution_traces_and_run_id() -> None:
    """Verify orchestrator returns unique run_id and per-agent execution traces with latencies."""
    report = orchestrator.run_pipeline(
        {
            "prediction": "Mirai",
            "confidence": 0.92,
            "top_features": [
                {"feature": "packet_rate", "value": 120.5, "shap_value": 0.35, "direction": "increases risk"},
            ],
            "latency_ms": 12.0,
            "request_id": "trace-test",
        },
        source_ip="192.168.1.200",
        target_ip="192.168.1.50",
    )

    assert report["run_id"].startswith("run-")
    assert report["request_id"] == "trace-test"
    assert len(report["agent_execution_traces"]) >= 5
    for trace in report["agent_execution_traces"]:
        assert set(trace.keys()) >= {"agent", "status", "started_at", "finished_at", "latency_ms"}
        assert trace["status"] == "completed"
        assert trace["latency_ms"] >= 0.0
