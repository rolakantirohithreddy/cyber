"""
Tests for Authentication, RBAC Role Enforcement, OTP Attempt Caps, and Account Lockout.
"""

from uuid import uuid4
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.user import SessionLocal, User
from app.services.auth_service import create_access_token, get_password_hash


@pytest.fixture
def client():
    return TestClient(app)


def test_rbac_admin_endpoint_authorization(client):
    db = SessionLocal()
    # Create an analyst user and an admin user
    analyst_email = f"analyst-{uuid4()}@kronos.test"
    admin_email = f"admin-{uuid4()}@kronos.test"

    analyst = User(
        email=analyst_email,
        hashed_password=get_password_hash("ValidPass123!"),
        role="analyst",
        is_verified=True,
    )
    admin = User(
        email=admin_email,
        hashed_password=get_password_hash("ValidPass123!"),
        role="admin",
        is_verified=True,
    )
    db.add(analyst)
    db.add(admin)
    db.commit()
    db.close()

    analyst_token = create_access_token({"sub": analyst_email, "role": "analyst"})
    admin_token = create_access_token({"sub": admin_email, "role": "admin"})

    # 1. Unauthenticated request to /system/settings -> 401
    resp_unauth = client.get("/system/settings")
    assert resp_unauth.status_code == 401

    # 2. Analyst request to /system/settings (requires admin) -> 403 Forbidden
    resp_analyst = client.get(
        "/system/settings",
        headers={"Authorization": f"Bearer {analyst_token}"},
    )
    assert resp_analyst.status_code == 403
    assert "admin" in resp_analyst.json()["detail"].lower()

    # 3. Admin request to /system/settings -> 200 OK
    resp_admin = client.get(
        "/system/settings",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp_admin.status_code == 200
    assert "host_mitigation_enabled" in resp_admin.json()


def test_login_account_lockout(client):
    db = SessionLocal()
    email = f"victim-{uuid4()}@kronos.test"
    user = User(
        email=email,
        hashed_password=get_password_hash("CorrectPass123!"),
        role="analyst",
        is_verified=True,
    )
    db.add(user)
    db.commit()
    db.close()

    # 4 failed login attempts -> 401
    for _ in range(4):
        resp = client.post("/auth/login", json={"email": email, "password": "WrongPassword"})
        assert resp.status_code == 401

    # 5th failed attempt -> 403 Account Locked
    resp_lock = client.post("/auth/login", json={"email": email, "password": "WrongPassword"})
    assert resp_lock.status_code == 403
    assert "locked" in resp_lock.json()["detail"].lower()

    # Even with correct password, account remains locked
    resp_locked_attempt = client.post("/auth/login", json={"email": email, "password": "CorrectPass123!"})
    assert resp_locked_attempt.status_code == 403


def test_otp_attempt_limits(client):
    db = SessionLocal()
    email = f"otp-test-{uuid4()}@kronos.test"
    user = User(
        email=email,
        hashed_password=get_password_hash("TempPass123!"),
        role="analyst",
        is_verified=False,
    )
    db.add(user)
    db.commit()
    db.close()

    # Request OTP
    req_resp = client.post("/auth/register/request-otp", json={"email": email})
    assert req_resp.status_code == 200

    # Submit 4 wrong OTPs -> 400 with remaining attempts
    for i in range(4):
        fail_resp = client.post("/auth/verify-otp", json={"email": email, "otp_code": "000000"})
        assert fail_resp.status_code == 400
        assert "remaining" in fail_resp.json()["detail"].lower()

    # Exceeding attempts invalidates the code
    fail_exceed = client.post("/auth/verify-otp", json={"email": email, "otp_code": "000000"})
    assert fail_exceed.status_code == 400
    assert "invalidated" in fail_exceed.json()["detail"].lower() or "too many" in fail_exceed.json()["detail"].lower()


def test_all_protected_routes_enforce_authentication_and_rbac(
    client,
    viewer_headers,
    analyst_headers,
    admin_headers,
):
    """Verify 401 without token and 403 for insufficient role across all operational routers."""
    unauth_get_paths = [
        "/incidents",
        "/incidents/stats",
        "/devices",
        "/devices/trusted",
        "/monitoring/interfaces",
        "/monitoring/status",
        "/traffic/timeline",
        "/traffic/analytics",
        "/reports/session-summary",
        "/events/stream",
        "/events/recent",
        "/assistant/provider/status",
        "/assistant/conversations",
        "/system/model-info",
        "/system/knowledge",
        "/system/vitals",
        "/system/logs",
        "/notifications",
        "/simulation/lab/devices",
        "/simulation/replay/status",
    ]
    for path in unauth_get_paths:
        assert client.get(path).status_code == 401, f"Expected 401 unauth GET {path}"

    # Viewer can read operational intelligence & vitals
    for read_path in (
        "/incidents",
        "/monitoring/status",
        "/traffic/analytics",
        "/system/vitals",
        "/system/model-info",
        "/system/knowledge",
        "/system/logs",
        "/notifications",
    ):
        assert client.get(read_path, headers=viewer_headers).status_code == 200, (
            f"Expected 200 for viewer on GET {read_path}"
        )

    # Viewer is blocked from analyst operational actions -> 403
    analyst_post_cases = [
        ("/monitoring/start", {"target_ip": "127.0.0.1"}),
        ("/devices/pin", {"ip": "192.168.1.90", "mac": "AA:BB:CC:DD:EE:01", "device_type": "camera"}),
        ("/simulation/lab/start", {}),
        ("/simulation/replay/start", {}),
        ("/testing/run", {"preset_name": "Benign Traffic"}),
    ]
    for path, body in analyst_post_cases:
        res = client.post(path, json=body, headers=viewer_headers)
        assert res.status_code == 403, f"Expected 403 for viewer POST {path}, got {res.status_code}"

    # Analyst is blocked from admin-only endpoints -> 403; Admin succeeds -> 200
    assert client.post("/events/broadcast?event_type=system", json={"msg": "hi"}, headers=analyst_headers).status_code == 403
    assert client.post("/events/broadcast?event_type=system", json={"msg": "hi"}, headers=admin_headers).status_code == 200


def test_incident_lifecycle_status_notes_and_notifications_audit(client, analyst_headers):
    from datetime import datetime, timezone
    from app.models.user import IncidentRecord

    db = SessionLocal()
    rec = IncidentRecord(
        request_id=f"rbac-lifecycle-{uuid4()}",
        timestamp=datetime.now(timezone.utc).replace(tzinfo=None),
        source_ip="203.0.113.55",
        attack_type="DDoS-SYN_Flood",
        confidence=0.95,
        risk_label="Critical",
        risk_score=95.0,
        mitigated=False,
        source="test",
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    inc_id = rec.id
    db.close()

    # Transition status + persist note
    status_res = client.patch(
        f"/incidents/{inc_id}/status",
        json={"status": "Investigating", "note": "Verified SYN flood spike"},
        headers=analyst_headers,
    )
    assert status_res.status_code == 200
    assert status_res.json()["status"] == "Investigating"

    note_res = client.post(
        f"/incidents/{inc_id}/notes",
        json={"note": "Escalated for containment review"},
        headers=analyst_headers,
    )
    assert note_res.status_code == 200
    assert "Escalated" in note_res.json()["note"]

    notes_res = client.get(f"/incidents/{inc_id}/notes", headers=analyst_headers)
    assert notes_res.status_code == 200
    assert len(notes_res.json()) == 2

    logs_res = client.get("/system/logs?category=incidents", headers=analyst_headers)
    assert logs_res.status_code == 200
    assert any(row["action"] == "incident_status_updated" for row in logs_res.json())


def test_admin_lab_availability_controls_analyst_access(
    client,
    viewer_headers,
    analyst_headers,
    admin_headers,
):
    # Ensure default / disabled state blocks even analyst and viewer
    disable_res = client.patch("/system/settings", json={"lab_enabled": False}, headers=admin_headers)
    assert disable_res.status_code == 200
    assert disable_res.json()["lab_enabled"] is False

    avail_analyst = client.get("/system/lab-availability", headers=analyst_headers)
    assert avail_analyst.status_code == 200
    assert avail_analyst.json()["authorized"] is False

    assert client.get("/simulation/lab/session", headers=analyst_headers).status_code == 403
    assert client.post("/testing/run", json={"preset_name": "Benign Traffic"}, headers=analyst_headers).status_code == 403
    assert client.patch("/system/settings", json={"lab_enabled": True}, headers=analyst_headers).status_code == 403

    # Admin enables Research Lab
    enable_res = client.patch("/system/settings", json={"lab_enabled": True}, headers=admin_headers)
    assert enable_res.status_code == 200
    assert enable_res.json()["lab_enabled"] is True

    assert client.get("/system/lab-availability", headers=analyst_headers).json()["authorized"] is True
    assert client.get("/system/lab-availability", headers=viewer_headers).json()["authorized"] is False
    assert client.get("/simulation/lab/session", headers=analyst_headers).status_code == 200
    assert client.get("/simulation/lab/session", headers=viewer_headers).status_code == 403

    # Restore disabled default cleanly
    client.patch("/system/settings", json={"lab_enabled": False}, headers=admin_headers)

