"""Regression tests for real Virtual IoT Lab subprocess runner, monitoring interfaces, and PCAP flows."""

import tempfile
import time
from pathlib import Path

from scapy.layers.inet import IP, TCP, UDP
from scapy.utils import wrpcap


def _set_lab(enabled: bool) -> None:
    from app.models.user import SessionLocal, set_lab_enabled

    db = SessionLocal()
    try:
        set_lab_enabled(db, enabled, actor_email="pytest_admin@kronos.test")
        db.commit()
    finally:
        db.close()


def test_lab_requires_analyst_or_admin_rbac(client, viewer_headers, analyst_headers):
    _set_lab(False)
    unauth = client.get("/simulation/lab/session")
    assert unauth.status_code == 401

    # Disabled lab rejects even analysts
    disabled_analyst = client.get("/simulation/lab/session", headers=analyst_headers)
    assert disabled_analyst.status_code == 403

    _set_lab(True)
    try:
        forbidden = client.get("/simulation/lab/session", headers=viewer_headers)
        assert forbidden.status_code == 403
        assert client.get("/simulation/lab/session", headers=analyst_headers).status_code == 200
    finally:
        _set_lab(False)


def test_lab_real_device_subprocess_lifecycle_and_logs(client, analyst_headers):
    from app.simulation.lab_runner import get_lab_process_manager

    _set_lab(True)
    mgr = get_lab_process_manager()
    try:
        # 1. Start real loopback Virtual IoT Device Simulator subprocess
        start_resp = client.post("/simulation/lab/processes/start", headers=analyst_headers)
        assert start_resp.status_code == 200
        start_data = start_resp.json()
        assert start_data["device_process"]["status"] == "running"
        assert start_data["device_process"]["pid"] is not None

        # 2. Wait briefly for actual loopback servers to bind and emit metadata
        endpoints = []
        for _ in range(25):
            state_resp = client.get("/simulation/lab/session", headers=analyst_headers)
            assert state_resp.status_code == 200
            state = state_resp.json()
            endpoints = state.get("endpoints", [])
            if len(endpoints) >= 3:
                break
            time.sleep(0.2)

        assert len(endpoints) >= 3
        for ep in endpoints:
            assert ep["bind_address"].startswith("127.0.0.1:")
            assert ep["endpoint"].startswith("http://127.0.0.1:")
            assert ep["status"] == "listening"

        # 3. Invalid scenario must be rejected cleanly
        bad_test = client.post(
            "/simulation/lab/tests/start",
            json={"scenario": "rm -rf /", "count": 2},
            headers=analyst_headers,
        )
        assert bad_test.status_code == 400

        # 4. Run bounded allowlisted test scenario against the real bound simulator port
        first_port = int(endpoints[0]["bind_address"].split(":")[-1])
        test_resp = client.post(
            "/simulation/lab/tests/start",
            json={"scenario": "benign_baseline", "count": 2, "target_port": first_port},
            headers=analyst_headers,
        )
        assert test_resp.status_code == 200
        assert test_resp.json()["test_process"]["scenario"] == "benign_baseline"

        # 5. Internal ingest endpoint rejects bad tokens and accepts internal token
        bad_ingest = client.post(
            "/simulation/lab/internal/ingest",
            json={"features": {"Rate": 5.0}, "metadata": {"source_ip": "127.0.0.1"}},
            headers={"Authorization": "Bearer wrong-token"},
        )
        assert bad_ingest.status_code == 401

        good_ingest = client.post(
            "/simulation/lab/internal/ingest",
            json={
                "features": {
                    "Header_Length": 20.0,
                    "Protocol Type": 6.0,
                    "Time_To_Live": 64.0,
                    "Rate": 10.0,
                    "Number": 4.0,
                    "Tot sum": 320.0,
                    "AVG": 80.0,
                    "IAT": 0.05,
                },
                "metadata": {"scenario": "benign_baseline", "source_ip": "127.0.0.1"},
            },
            headers={"Authorization": f"Bearer {mgr.internal_token}"},
        )
        assert good_ingest.status_code == 200
        ingest_data = good_ingest.json()
        assert ingest_data["scenario"] == "benign_baseline"
        assert "prediction" in ingest_data

        # 6. Wait for test stdout lines and check log endpoints & WebSocket
        for _ in range(25):
            logs_resp = client.get("/simulation/lab/logs?channel=device", headers=analyst_headers)
            if logs_resp.status_code == 200 and len(logs_resp.json().get("lines", [])) >= 1:
                break
            time.sleep(0.2)

        dl_resp = client.get("/simulation/lab/logs/download?channel=device", headers=analyst_headers)
        assert dl_resp.status_code == 200
        assert len(dl_resp.text.strip()) > 0

        token = analyst_headers["Authorization"].split(" ", 1)[1]
        with client.websocket_connect(f"/simulation/ws/lab?channel=device&token={token}") as ws:
            first_msg = ws.receive_text()
            assert isinstance(first_msg, str) and len(first_msg) > 0

        clear_resp = client.post("/simulation/lab/logs/clear?channel=device", headers=analyst_headers)
        assert clear_resp.status_code == 200
        assert clear_resp.json()["cleared"] is True

        # 7. Stop processes cleanly
        client.post("/simulation/lab/tests/stop", headers=analyst_headers)
        stop_resp = client.post("/simulation/lab/processes/stop", headers=analyst_headers)
        assert stop_resp.status_code == 200
        assert stop_resp.json()["device_process"]["status"] == "stopped"
    finally:
        mgr.stop_security_test()
        mgr.stop_device_simulator()
        _set_lab(False)


def test_pcap_upload_extracts_real_multi_packet_flows(client, analyst_headers):
    """Verify multi-packet TCP and UDP flows extract flows_extracted > 0 and accurate duration."""
    _set_lab(True)
    pkts = []
    base_ts = 1_700_000_000.0
    for idx in range(5):
        p = IP(src="192.168.10.20", dst="192.168.10.100") / TCP(sport=44110, dport=80, flags="S" if idx == 0 else "A")
        p.time = base_ts + idx * 0.25
        pkts.append(p)
    for idx in range(3):
        p = IP(src="192.168.10.21", dst="8.8.8.8") / UDP(sport=53120, dport=53)
        p.time = base_ts + 1.5 + idx * 0.25
        pkts.append(p)

    with tempfile.NamedTemporaryFile(suffix=".pcap", delete=False) as f:
        pcap_path = f.name
        wrpcap(pcap_path, pkts)

    try:
        with open(pcap_path, "rb") as f_in:
            resp = client.post(
                "/simulation/pcap/upload",
                files={"file": ("multi_flow.pcap", f_in, "application/vnd.tcpdump.pcap")},
                headers=analyst_headers,
            )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_packets"] == 8
        assert data["packet_count"] == 8
        assert data["flows_extracted"] >= 2
        assert data["total_flows"] >= 2
        assert data["duration_seconds"] >= 1.5
    finally:
        Path(pcap_path).unlink(missing_ok=True)
        _set_lab(False)


def test_monitoring_interfaces_endpoint_returns_interfaces(client, analyst_headers):
    resp = client.get("/monitoring/interfaces", headers=analyst_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert "name" in data[0]
