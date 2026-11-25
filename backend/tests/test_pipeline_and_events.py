"""
Tests for Unified Detection Pipeline, Events Bus, and Mitigation Engine.
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from uuid import uuid4

from app.main import app
from app.models.user import AgentExecutionTrace, IncidentRecord, SessionLocal
from app.routers.testing import PRESETS
from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.events import publish_event
from app.services.mitigation.host_firewall import (
    apply_host_block,
    is_target_safe_for_mitigation,
    rollback_host_block,
)

# Load canonical evaluation benign sample
BENIGN_SAMPLE_PATH = Path(__file__).parent / "benign_sample.json"
with open(BENIGN_SAMPLE_PATH) as f:
    BENIGN_SAMPLE = json.load(f)

# Authoritative 39-feature attack preset
ATTACK_SAMPLE = PRESETS[1]["features"]


@pytest.fixture
def client(analyst_headers):
    c = TestClient(app)
    c.headers.update(analyst_headers)
    return c


def test_pipeline_benign_fast_path():
    pipeline = get_detection_pipeline()
    result = pipeline.process_flow(
        features=BENIGN_SAMPLE,
        metadata={"source": "test", "source_ip": "10.0.0.99"},
        wait_for_agents=False,
    )
    assert result["prediction"] == "Benign"
    assert result["is_attack"] is False
    assert "latency_ms" in result


def test_pipeline_attack_synchronous_escalation():
    pipeline = get_detection_pipeline()
    report = pipeline.process_flow(
        features=ATTACK_SAMPLE,
        metadata={"source": "test", "source_ip": "198.51.100.44"},
        wait_for_agents=True,
    )
    assert report["detection"]["prediction"] != "Benign"
    assert "risk_assessment" in report
    assert "evidence" in report
    assert "mitigation" in report
    assert "validation" in report
    assert "report" in report
    assert "traces" in report or "agent_execution_traces" in report
    assert report.get("id") is not None


def test_target_mitigation_safety_guards():
    safe, reason = is_target_safe_for_mitigation("127.0.0.1")
    assert safe is False
    assert "loopback" in reason.lower()

    safe, reason = is_target_safe_for_mitigation("255.255.255.255")
    assert safe is False
    assert "broadcast" in reason.lower()

    safe, reason = is_target_safe_for_mitigation("224.0.0.1")
    assert safe is False
    assert "reserved" in reason.lower() or "multicast" in reason.lower()

    safe, reason = is_target_safe_for_mitigation("203.0.113.15")
    assert safe is True


def test_simulated_mitigation_and_rollback():
    res = apply_host_block(
        target_ip="203.0.113.88",
        approved_by="test_analyst",
        force_simulation=True,
    )
    assert res["success"] is True
    assert res["is_simulated"] is True
    action_id = res["action_id"]
    assert action_id is not None

    rb = rollback_host_block(action_id, rolled_back_by="test_analyst")
    assert rb["success"] is True
    assert rb["status"] == "Rolled Back"


def test_events_stream_and_recent(client):
    evt = publish_event("test_alert", {"msg": "Hello KRONOS"})
    assert evt["id"] > 0
    assert evt["event"] == "test_alert"

    resp = client.get("/events/recent?limit=10")
    assert resp.status_code == 200
    events = resp.json()
    assert any(e["event"] == "test_alert" for e in events)


def test_incident_traces_endpoint(client):
    db = SessionLocal()
    unique_req_id = f"trace-test-{uuid4()}"
    rec = IncidentRecord(
        request_id=unique_req_id,
        run_id="run-trace-123",
        attack_type="DDoS-ICMP_Flood",
        confidence=0.98,
        risk_label="Critical",
        risk_score=90.0,
        source="test",
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    rec_id = rec.id

    trace = AgentExecutionTrace(
        incident_id=rec_id,
        run_id="run-trace-123",
        agent_name="RiskAgent",
        status="success",
        latency_ms=1.2,
        input_summary="Score: Critical",
    )
    db.add(trace)
    db.commit()
    db.close()

    resp = client.get(f"/incidents/{rec_id}/traces")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 1
    assert data[0]["agent_name"] == "RiskAgent"
