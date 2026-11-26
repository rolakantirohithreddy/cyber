"""Regression tests for KRONOS PRISM Single-Device Virtual Camera Lab and allowlisted terminal."""

import time


def _set_lab(enabled: bool) -> None:
    from app.models.user import SessionLocal, set_lab_enabled

    db = SessionLocal()
    try:
        set_lab_enabled(db, enabled, actor_email="pytest_admin@kronos.test")
        db.commit()
    finally:
        db.close()


def test_camera_lab_single_device_lifecycle_snapshot_and_traffic(client, analyst_headers, viewer_headers):
    from app.simulation.lab_runner import get_lab_process_manager

    _set_lab(True)
    mgr = get_lab_process_manager()
    try:
        # Viewer is forbidden
        assert client.post("/simulation/lab/camera/start", headers=viewer_headers).status_code == 403

        # Traffic while camera offline returns 409 conflict
        offline_traffic = client.post("/simulation/lab/camera/traffic", headers=analyst_headers)
        assert offline_traffic.status_code == 409

        # Start single Virtual IP Security Camera
        resp = client.post("/simulation/lab/camera/start", headers=analyst_headers)
        assert resp.status_code == 200
        state = resp.json()
        assert state["camera_only"] is True
        assert state["device_process"]["status"] == "running"

        # Wait briefly for endpoint metadata
        endpoints = []
        for _ in range(20):
            s = client.get("/simulation/lab/session", headers=analyst_headers).json()
            endpoints = s.get("endpoints", [])
            if endpoints:
                break
            time.sleep(0.15)

        assert len(endpoints) == 1
        assert endpoints[0]["device_id"] == "iot-cam-01"

        # Snapshot JSON + live SVG frame from real loopback HTTP camera
        snap = client.get("/simulation/lab/camera/snapshot", headers=analyst_headers)
        assert snap.status_code == 200
        snap_data = snap.json()
        assert snap_data["online"] is True
        assert snap_data["device_id"] == "iot-cam-01"
        assert snap_data["info"]["model"] == "KRONOS-CAM-HD1"

        frame = client.get("/simulation/lab/camera/frame", headers=analyst_headers)
        assert frame.status_code == 200
        assert "image/svg+xml" in frame.headers["content-type"]
        assert "CAM-01 LOOPBACK FEED" in frame.text

        # Send real benign HTTP traffic burst to camera and evaluate through ML pipeline
        traffic_resp = client.post(
            "/simulation/lab/camera/traffic",
            json={"count": 3},
            headers=analyst_headers,
        )
        assert traffic_resp.status_code == 200
        traffic_data = traffic_resp.json()
        assert traffic_data["requests_sent"] == 3
        assert traffic_data["detection"]["device_id"] == "iot-cam-01"
        assert traffic_data["detection"]["selected_scenario"] == "benign_baseline"
        assert "prediction" in traffic_data["detection"]
    finally:
        mgr.stop_security_test()
        mgr.stop_device_simulator()
        _set_lab(False)


def test_camera_lab_terminal_strict_allowlist_and_rejection(client, analyst_headers):
    from app.simulation.lab_runner import get_lab_process_manager

    _set_lab(True)
    mgr = get_lab_process_manager()
    try:
        # Allowed commands succeed cleanly
        help_resp = client.post(
            "/simulation/lab/terminal/exec",
            json={"command": "kronos-lab help"},
            headers=analyst_headers,
        )
        assert help_resp.status_code == 200
        assert help_resp.json()["accepted"] is True
        assert help_resp.json()["exit_code"] == 0

        status_resp = client.post(
            "/simulation/lab/terminal/exec",
            json={"command": "kronos-lab status"},
            headers=analyst_headers,
        )
        assert status_resp.status_code == 200
        assert any("[STATUS]" in line for line in status_resp.json()["output"])

        # Arbitrary shell commands and injection attempts MUST be rejected
        rejected_cmds = [
            "whoami",
            "ls -la",
            "cat /etc/passwd",
            "kronos-lab status; whoami",
            "kronos-lab replay ddos && id",
            "kronos-lab replay $(whoami)",
            "python -c 'print(1)'",
        ]
        for bad_cmd in rejected_cmds:
            bad_resp = client.post(
                "/simulation/lab/terminal/exec",
                json={"command": bad_cmd},
                headers=analyst_headers,
            )
            assert bad_resp.status_code == 400, f"Expected 400 for {bad_cmd}"
            detail = bad_resp.json()["detail"]
            assert detail["accepted"] is False
            assert detail["exit_code"] in (126, 127)

        # Replay pcap runs real 16-packet loopback PCAP analysis cleanly
        pcap_resp = client.post(
            "/simulation/lab/terminal/exec",
            json={"command": "kronos-lab replay pcap"},
            headers=analyst_headers,
        )
        assert pcap_resp.status_code == 200
        assert pcap_resp.json()["scenario"] == "pcap_scenario_replay"

        for _ in range(320):
            s = client.get("/simulation/lab/session", headers=analyst_headers).json()
            if s["test_process"]["status"] != "running":
                break
            time.sleep(0.25)

        logs = client.get("/simulation/lab/logs?channel=test", headers=analyst_headers).json()["lines"]
        assert any("[RESULT]" in line for line in logs), f"Expected [RESULT] in logs, got: {logs}"

        clear_resp = client.post(
            "/simulation/lab/terminal/exec",
            json={"command": "kronos-lab clear"},
            headers=analyst_headers,
        )
        assert clear_resp.status_code == 200
    finally:
        mgr.stop_security_test()
        mgr.stop_device_simulator()
        _set_lab(False)


def test_medium_severity_creates_bell_notification(client, analyst_headers):
    from app.models.user import SessionLocal
    from app.services.incident_service import save_incident

    db = SessionLocal()
    try:
        rec = save_incident(
            db,
            pipeline_result={
                "request_id": "req-medium-notif-test",
                "detection": {"prediction": "Recon-PortScan", "confidence": 0.81},
                "risk_assessment": {"risk_label": "Medium", "risk_score": 48.0},
                "evidence": {"evidence_statements": ["Elevated SYN probe rate"]},
                "agent_latencies_ms": {"total": 240.0},
            },
            source="virtual_lab",
            source_ip="127.0.0.1 (iot-cam-01)",
            destination_ip="127.0.0.1:18101",
            protocol="TCP",
        )
        assert rec is not None
        inc_id = rec.id
    finally:
        db.close()

    resp = client.get("/notifications", headers=analyst_headers)
    assert resp.status_code == 200
    items = resp.json()
    assert any(it.get("incident_id") == inc_id and it.get("severity") == "medium" for it in items)
