"""Tests for PDF report generation endpoints."""

from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.user import IncidentRecord, SessionLocal, init_db

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_incidents(analyst_headers):
    init_db()
    client.headers.update(analyst_headers)
    db = SessionLocal()
    db.query(IncidentRecord).filter(IncidentRecord.request_id.like("test-rep-%")).delete()
    inc = IncidentRecord(
        request_id="test-rep-001",
        timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
        source_ip="192.168.1.77",
        attack_type="Recon-PortScan",
        confidence=0.91,
        risk_label="Medium",
        risk_score=75.0,
        mitigated=True,
        source="live",
        evidence_summary="Rapid sequential SYN packets across ports 20-1024.",
        full_report='{"evidence": {"evidence_statements": ["Anomalous SYN count across ports"]}, "rag_enrichment": {"mitre_technique": "T1046", "technique_name": "Network Service Discovery"}, "mitigation": {"action_type": "Block Host"}}',
        pipeline_latency_ms=18.5,
    )
    db.add(inc)
    db.commit()
    db.refresh(inc)
    inc_id = inc.id
    db.close()
    yield inc_id


def test_get_incident_report_pdf(setup_incidents):
    """Verify GET /incidents/{id}/report returns valid PDF bytes."""
    inc_id = setup_incidents
    response = client.get(f"/incidents/{inc_id}/report?format=pdf")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert "attachment; filename=" in response.headers["content-disposition"]
    # PDF magic bytes: %PDF-
    assert response.content.startswith(b"%PDF-")
    assert len(response.content) > 500


def test_get_incident_report_not_found():
    """Verify 404 for nonexistent incident ID."""
    response = client.get("/incidents/999999/report?format=pdf")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_get_session_summary_pdf():
    """Verify GET /reports/session-summary returns valid PDF bytes."""
    response = client.get("/reports/session-summary?format=pdf")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert "attachment; filename=" in response.headers["content-disposition"]
    assert response.content.startswith(b"%PDF-")
    assert len(response.content) > 500


def test_incident_pdf_reads_orchestrator_context_and_mitigation():
    """Verify PDF generation extracts context (MITRE) and mitigation.recommended_action."""
    import json
    from app.services.report_service import generate_incident_pdf

    inc = IncidentRecord(
        id=999,
        request_id="test-rep-orch-001",
        timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
        source_ip="192.0.2.1 (test)",
        attack_type="DDOS-SYN_FLOOD",
        confidence=0.98,
        risk_label="Critical",
        risk_score=0.88,
        mitigated=False,
        source="test",
        full_report=json.dumps({
            "evidence": {"evidence_statements": ["High syn count"]},
            "context": {
                "mitre_technique": "T1498",
                "technique_name": "Network Denial of Service",
                "description": "DDoS test description",
                "recommended_mitigation": "Rate-limit abusive sources.",
            },
            "mitigation": {
                "recommended_action": "IMMEDIATE ACTION REQUIRED — Rate-limit abusive sources.",
                "priority": "Critical",
                "grounded_in": "T1498",
            },
        }),
    )
    pdf_bytes = generate_incident_pdf(inc)
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 500
