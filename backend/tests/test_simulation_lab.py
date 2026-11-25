"""
Tests for Virtual IoT Laboratory, Dataset Replay Engine, and Offline PCAP Analysis.
"""

import io
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from scapy.all import IP, TCP, wrpcap

from app.main import app
from app.simulation.dataset_replay import get_replay_engine
from app.simulation.virtual_devices import get_virtual_lab


@pytest.fixture(autouse=True)
def _enable_lab_for_module(admin_headers):
    from app.models.user import SessionLocal, set_lab_enabled

    db = SessionLocal()
    try:
        set_lab_enabled(db, True, actor_email="pytest_admin@kronos.test")
        db.commit()
    finally:
        db.close()
    yield
    db = SessionLocal()
    try:
        set_lab_enabled(db, False, actor_email="pytest_admin@kronos.test")
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client(analyst_headers):
    c = TestClient(app)
    c.headers.update(analyst_headers)
    return c


def test_virtual_devices_endpoints(client):
    # 1. List devices
    resp = client.get("/simulation/lab/devices")
    assert resp.status_code == 200
    devices = resp.json()
    assert len(devices) == 3
    device_types = {d["device_type"] for d in devices}
    assert "IP Camera" in device_types
    assert "Smart Plug" in device_types

    # 2. Camera snapshot
    snap_resp = client.get("/simulation/lab/camera/shot.jpg")
    assert snap_resp.status_code == 200
    assert snap_resp.headers["content-type"] == "image/jpeg"
    assert len(snap_resp.content) > 10

    # 3. Smart plug toggle
    plug_resp = client.post("/simulation/lab/plug/state", json={"state": "ON"})
    assert plug_resp.status_code == 200
    assert plug_resp.json()["state"] == "ON"

    plug_off = client.post("/simulation/lab/plug/state", json={"state": "OFF"})
    assert plug_off.status_code == 200
    assert plug_off.json()["state"] == "OFF"

    # 4. Sensor telemetry
    temp_resp = client.get("/simulation/lab/sensor/telemetry")
    assert temp_resp.status_code == 200
    data = temp_resp.json()
    assert "temperature_c" in data
    assert "humidity_pct" in data


def test_virtual_lab_start_stop(client):
    start_resp = client.post("/simulation/lab/start")
    assert start_resp.status_code == 200
    assert start_resp.json()["status"] in ("started", "already_running")

    stop_resp = client.post("/simulation/lab/stop")
    assert stop_resp.status_code == 200
    assert stop_resp.json()["status"] == "stopped"


def test_lab_attack_injection(client):
    attack_resp = client.post(
        "/simulation/lab/attack",
        json={"target_device_id": "cam-01", "attack_type": "DDoS-SYN_Flood"},
    )
    assert attack_resp.status_code == 200
    data = attack_resp.json()
    assert data["success"] is True
    assert data["incident_id"] is not None
    assert data["detection"]["prediction"] != "Benign"


def test_dataset_replay_lifecycle(client):
    # 1. Start replay with 5x speed
    start_resp = client.post("/simulation/replay/start", json={"speed_multiplier": 5.0})
    assert start_resp.status_code == 200
    data = start_resp.json()
    assert data["status"] == "running"
    assert data["total_samples"] >= 5

    # 2. Check status
    stat_resp = client.get("/simulation/replay/status")
    assert stat_resp.status_code == 200
    status_data = stat_resp.json()
    assert "accuracy_percent" in status_data
    assert "confusion_matrix" in status_data

    # 3. Pause
    pause_resp = client.post("/simulation/replay/pause")
    assert pause_resp.status_code == 200
    assert pause_resp.json()["status"] == "paused"

    # 4. Resume
    resume_resp = client.post("/simulation/replay/resume")
    assert resume_resp.status_code == 200
    assert resume_resp.json()["status"] == "running"

    # 5. Stop
    stop_resp = client.post("/simulation/replay/stop")
    assert stop_resp.status_code == 200
    assert stop_resp.json()["status"] == "stopped"

    # 6. Reset
    reset_resp = client.post("/simulation/replay/reset")
    assert reset_resp.status_code == 200
    assert reset_resp.json()["processed_samples"] == 0


def test_offline_pcap_upload_and_analysis(client):
    # Create a small valid synthetic PCAP file with 5 packets
    pkts = [
        IP(src="192.168.1.50", dst="192.168.1.101") / TCP(sport=1000 + i, dport=80, flags="S")
        for i in range(5)
    ]
    with tempfile.NamedTemporaryFile(suffix=".pcap", delete=False) as f:
        pcap_path = f.name
        wrpcap(pcap_path, pkts)

    try:
        with open(pcap_path, "rb") as f_in:
            upload_resp = client.post(
                "/simulation/pcap/upload",
                files={"file": ("demo_capture.pcap", f_in, "application/vnd.tcpdump.pcap")},
            )
        assert upload_resp.status_code == 200
        res = upload_resp.json()
        assert res["packet_count"] == 5
        assert "flows_extracted" in res
        assert "analysis_time_ms" in res
    finally:
        Path(pcap_path).unlink(missing_ok=True)
