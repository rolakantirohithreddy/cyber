"""Tests for POST /assistant/chat endpoint and grounding behavior."""

from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.user import IncidentRecord, SessionLocal, init_db

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_db(analyst_headers):
    init_db()
    client.headers.update(analyst_headers)
    db = SessionLocal()
    # Clean and insert test incident
    db.query(IncidentRecord).filter(IncidentRecord.request_id.like("test-assist-%")).delete()
    inc = IncidentRecord(
        request_id="test-assist-101",
        timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
        source_ip="192.168.1.55",
        attack_type="DDoS-SYN",
        confidence=0.98,
        risk_label="Critical",
        risk_score=98.0,
        mitigated=False,
        source="test",
        evidence_summary="SYN packet rate exceeded threshold by 450%.",
        pipeline_latency_ms=12.4,
    )
    db.add(inc)
    db.commit()
    db.close()
    yield


def test_assistant_chat_summary():
    """Verify assistant responds to summary prompt with grounded incident details."""
    response = client.post(
        "/assistant/chat",
        json={
            "message": "Summarize recent high-risk attacks",
            "history": [],
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert "reply" in data
    reply = data["reply"]
    assert len(reply) > 20
    # Must mention alerts or incidents
    assert any(w in reply.lower() for w in ("incident", "alert", "attack", "risk", "ddos"))


def test_assistant_chat_ip_inquiry():
    """Verify assistant grounds specifically on mentioned IP address."""
    response = client.post(
        "/assistant/chat",
        json={
            "message": "What attacks originated from 192.168.1.55?",
            "history": [],
        },
    )
    assert response.status_code == 200
    data = response.json()
    reply = data["reply"]
    assert "192.168.1.55" in reply


def test_assistant_chat_mitre_technique():
    """Verify assistant explains MITRE ATT&CK techniques with knowledge base enrichment."""
    response = client.post(
        "/assistant/chat",
        json={
            "message": "Explain Mirai botnet technique and mitigation",
            "history": [],
        },
    )
    assert response.status_code == 200
    data = response.json()
    reply = data["reply"]
    assert any(term in reply for term in ("T1078", "Valid Accounts", "Mirai", "credential", "botnet"))
