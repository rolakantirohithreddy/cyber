"""Tests for GET /traffic/timeline endpoint and TrafficSample persistence."""

from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.user import SessionLocal, TrafficSample, init_db

client = TestClient(app)


@pytest.fixture(autouse=True)
def seed_traffic_samples(analyst_headers):
    init_db()
    client.headers.update(analyst_headers)
    db = SessionLocal()
    db.query(TrafficSample).filter(TrafficSample.source_ip == "192.168.1.99").delete()
    for i in range(5):
        s = TrafficSample(
            timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
            source_ip="192.168.1.99",
            packet_rate=15.0 + i * 5,
            risk_score=20.0 if i < 3 else 85.0,
            prediction="Benign" if i < 3 else "DDoS-SYN",
        )
        db.add(s)
    db.commit()
    db.close()
    yield


def test_get_traffic_timeline_structure():
    """Verify GET /traffic/timeline returns valid schema with samples and incidents."""
    response = client.get("/traffic/timeline?minutes=15")
    assert response.status_code == 200
    data = response.json()
    assert "samples" in data
    assert "incidents" in data
    assert "window_minutes" in data
    assert data["window_minutes"] == 15
    assert isinstance(data["samples"], list)
    assert len(data["samples"]) >= 5

    sample = data["samples"][0]
    assert "packet_rate" in sample
    assert "risk_score" in sample
    assert "timestamp" in sample
    assert "prediction" in sample


def test_get_traffic_timeline_windows():
    """Verify different window parameters (5, 15, 30) are accepted."""
    for win in (5, 15, 30):
        res = client.get(f"/traffic/timeline?minutes={win}")
        assert res.status_code == 200
        assert res.json()["window_minutes"] == win
