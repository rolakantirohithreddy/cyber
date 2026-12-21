"""Tests for device discovery, IP camera fingerprinting, and pinned trusted device registry."""

from io import BytesIO
from unittest.mock import patch, MagicMock
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.user import SessionLocal, TrustedDevice
from app.services import discovery_service

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_trusted_devices_fixture(analyst_headers):
    """Ensure a clean trusted_devices table and discovery cache for every test."""
    client.headers.update(analyst_headers)
    db = SessionLocal()
    try:
        db.query(TrustedDevice).delete()
        db.commit()
    finally:
        db.close()
    discovery_service.invalidate_cache()
    yield
    db = SessionLocal()
    try:
        db.query(TrustedDevice).delete()
        db.commit()
    finally:
        db.close()
    discovery_service.invalidate_cache()


def test_fingerprint_device_ip_webcam_phone():
    """Verify a device responding with 'IP Webcam' gets device_type='ip_camera_phone'."""
    mock_response = MagicMock()
    mock_response.headers = {"Server": "IP Webcam Server 0.4"}
    mock_response.read.return_value = b"<html><head><title>IP Webcam</title></head></html>"
    mock_response.__enter__.return_value = mock_response

    with patch("urllib.request.urlopen", return_value=mock_response):
        result = discovery_service.fingerprint_device("192.168.1.50")
        assert result["device_type"] == "ip_camera_phone"
        assert result["confidence"] == "high"
        assert "IP Webcam" in result["details"]


def test_fingerprint_device_unknown_when_no_response():
    """Verify an unreachable host or standard device gets device_type='unknown'."""
    with patch("urllib.request.urlopen", side_effect=Exception("Connection refused")), \
         patch("socket.socket") as mock_sock_cls:
        mock_sock = MagicMock()
        mock_sock.connect_ex.return_value = 111  # Connection refused
        mock_sock_cls.return_value = mock_sock

        result = discovery_service.fingerprint_device("192.168.1.99")
        assert result["device_type"] == "unknown"
        assert result["confidence"] == "low"


def test_fingerprint_device_rtsp_camera():
    """Verify open RTSP port 554 identifies as generic IoT camera."""
    with patch("urllib.request.urlopen", side_effect=Exception("Connection refused")), \
         patch("socket.socket") as mock_sock_cls:
        mock_sock = MagicMock()
        mock_sock.connect_ex.return_value = 0  # Port open
        mock_sock_cls.return_value = mock_sock

        result = discovery_service.fingerprint_device("192.168.1.120")
        assert result["device_type"] == "ip_camera"
        assert result["confidence"] == "medium"
        assert "554" in result["details"]


def test_discover_devices_real_structure():
    """Verify discover_devices properly labels gateway and fingerprinted devices."""
    mock_network = ("eth0", "192.168.1.20", "192.168.1.1")
    mock_arp = {"192.168.1.1": "00:11:22:33:44:55", "192.168.1.60": "aa:bb:cc:dd:ee:ff"}

    def mock_fp(ip):
        if ip == "192.168.1.60":
            return {"device_type": "ip_camera_phone", "confidence": "high", "details": "Android IP Webcam"}
        return {"device_type": "unknown", "confidence": "low", "details": "Standard network endpoint"}

    with patch("app.services.discovery_service._get_active_network", return_value=mock_network), \
         patch("app.services.discovery_service._parse_arp_table", return_value=mock_arp), \
         patch("app.services.discovery_service.fingerprint_device", side_effect=mock_fp), \
         patch("app.services.discovery_service.is_gateway", side_effect=lambda ip: ip == "192.168.1.1"), \
         patch("app.services.discovery_service._probe_host", return_value=None):

        devices = discovery_service.discover_devices(force_refresh=True)
        assert len(devices) == 2

        phone_cam = next(d for d in devices if d["ip"] == "192.168.1.60")
        assert phone_cam["device_type"] == "ip_camera_phone"
        assert phone_cam["confidence"] == "high"
        assert phone_cam["is_gateway"] is False
        assert "IP Webcam" in phone_cam["name"]

        gw_dev = next(d for d in devices if d["ip"] == "192.168.1.1")
        assert gw_dev["is_gateway"] is True
        assert gw_dev["mac"] == "00:11:22:33:44:55"


@patch.object(discovery_service, "resync_network_state", return_value=None)
@patch.object(discovery_service, "_get_active_network", return_value=(None, "127.0.0.1", None))
def test_get_devices_endpoint_never_returns_old_hardcoded_placeholders(_network, _resync):
    """Verify GET /devices never returns old mock placeholder cards."""
    response = client.get("/devices")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)

    old_mock_ips = {"192.168.1.105", "192.168.1.145", "192.168.1.112"}
    old_mock_names = {"IoT Webcam (Demo Node)", "Mobile Client (Test Controller)", "Smart Gateway / Hub"}
    old_mock_ids = {"dev-1", "dev-2", "dev-3"}

    for dev in data:
        assert dev["ip"] not in old_mock_ips, f"Found old mock IP: {dev['ip']}"
        assert dev["name"] not in old_mock_names, f"Found old mock name: {dev['name']}"
        assert dev["id"] not in old_mock_ids, f"Found old mock ID: {dev['id']}"


# ── Step 1 & 2 Tests: Pinned Device Registry ─────────────────────────────────

def test_pin_and_unpin_endpoints():
    """Test POST /devices/pin, GET /devices/trusted, and DELETE /devices/trusted/{id}."""
    # 1. Pin a device
    pin_payload = {
        "ip": "192.168.1.75",
        "mac": "AA:BB:CC:11:22:33",
        "device_type": "IoT Camera",
        "nickname": "Test Lab Camera",
    }
    pin_res = client.post("/devices/pin", json=pin_payload)
    assert pin_res.status_code == 200
    pin_data = pin_res.json()
    assert pin_data["status"] == "pinned"
    assert pin_data["device"]["mac"] == "AA:BB:CC:11:22:33"
    assert pin_data["device"]["device_type"] == "IoT Camera"
    assert pin_data["device"]["nickname"] == "Test Lab Camera"
    device_id = pin_data["device"]["id"]

    # 2. Verify in GET /devices/trusted
    trusted_res = client.get("/devices/trusted")
    assert trusted_res.status_code == 200
    trusted_list = trusted_res.json()
    assert len(trusted_list) >= 1
    found = next((t for t in trusted_list if t["mac"] == "AA:BB:CC:11:22:33"), None)
    assert found is not None
    assert found["nickname"] == "Test Lab Camera"

    # 3. Unpin the device
    del_res = client.delete(f"/devices/trusted/{device_id}")
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "unpinned"

    # 4. Verify gone from GET /devices/trusted
    trusted_res2 = client.get("/devices/trusted")
    assert not any(t["mac"] == "AA:BB:CC:11:22:33" for t in trusted_res2.json())


def test_pinned_device_retains_confirmed_type_on_failed_live_fingerprint():
    """
    Test that a pinned device's MAC always returns its confirmed type from GET /devices
    even when the live fingerprint mock returns Unknown or fails/times out.
    """
    # Pin device in DB
    pin_res = client.post(
        "/devices/pin",
        json={
            "ip": "192.168.1.60",
            "mac": "AA:BB:CC:DD:EE:FF",
            "device_type": "IoT Camera",
            "nickname": "Confirmed Demo Cam",
        },
    )
    assert pin_res.status_code == 200

    mock_network = ("eth0", "192.168.1.20", "192.168.1.1")
    mock_arp = {"192.168.1.1": "00:11:22:33:44:55", "192.168.1.60": "AA:BB:CC:DD:EE:FF"}

    # Simulate live fingerprint check FAILING / timing out and returning Unknown
    def mock_failing_fp(ip):
        return {"device_type": "unknown", "confidence": "low", "details": "Probe timed out"}

    with patch("app.services.discovery_service._get_active_network", return_value=mock_network), \
         patch("app.services.discovery_service._parse_arp_table", return_value=mock_arp), \
         patch("app.services.discovery_service.fingerprint_device", side_effect=mock_failing_fp), \
         patch("app.services.discovery_service.is_gateway", side_effect=lambda ip: ip == "192.168.1.1"), \
         patch("app.services.discovery_service._probe_host", return_value=None):

        res = client.get("/devices?refresh=true")
        assert res.status_code == 200
        devices = res.json()

        pinned_dev = next(d for d in devices if d["mac"] == "AA:BB:CC:DD:EE:FF")
        # Must retain confirmed type and nickname despite the failed live check!
        assert pinned_dev["device_type"] == "IoT Camera"
        assert pinned_dev["confidence"] == "confirmed (pinned)"
        assert pinned_dev["is_pinned"] is True
        assert pinned_dev["nickname"] == "Confirmed Demo Cam"
        assert "Confirmed Demo Cam" in pinned_dev["name"]


def test_pinned_device_ip_drift_updates_last_seen_ip_without_losing_trust():
    """
    Test that an IP change for a pinned device's MAC updates last_seen_ip
    and sets ip_changed flag without losing confirmed trust.
    """
    # Pin device initially at 192.168.1.50
    pin_res = client.post(
        "/devices/pin",
        json={
            "ip": "192.168.1.50",
            "mac": "00:AA:BB:CC:DD:EE",
            "device_type": "Smart TV / Media Device",
            "nickname": "Living Room TV",
        },
    )
    assert pin_res.status_code == 200

    # Device drifts to a new IP 192.168.1.99 in the ARP scan
    mock_network = ("eth0", "192.168.1.20", "192.168.1.1")
    mock_arp = {"192.168.1.1": "00:11:22:33:44:55", "192.168.1.99": "00:AA:BB:CC:DD:EE"}

    with patch("app.services.discovery_service._get_active_network", return_value=mock_network), \
         patch("app.services.discovery_service._parse_arp_table", return_value=mock_arp), \
         patch("app.services.discovery_service.fingerprint_device", return_value={"device_type": "unknown", "confidence": "low", "details": ""}), \
         patch("app.services.discovery_service.is_gateway", side_effect=lambda ip: ip == "192.168.1.1"), \
         patch("app.services.discovery_service._probe_host", return_value=None):

        res = client.get("/devices?refresh=true")
        assert res.status_code == 200
        devices = res.json()

        drifted_dev = next(d for d in devices if d["mac"] == "00:AA:BB:CC:DD:EE")
        assert drifted_dev["ip"] == "192.168.1.99"
        assert drifted_dev["ip_changed"] is True
        assert drifted_dev["previous_ip"] == "192.168.1.50"
        assert drifted_dev["device_type"] == "Smart TV / Media Device"
        assert drifted_dev["confidence"] == "confirmed (pinned)"
        assert drifted_dev["is_pinned"] is True

        # Verify DB updated last_seen_ip to the new IP
        trusted_res = client.get("/devices/trusted")
        t_record = next(t for t in trusted_res.json() if t["mac"] == "00:AA:BB:CC:DD:EE")
        assert t_record["last_seen_ip"] == "192.168.1.99"


# ── Step 4 Test: Monitoring not gated by classification ──────────────────────

def test_start_monitoring_blocked_by_gateway_only_not_device_type():
    """
    Test that Start Monitoring is only blocked by the gateway-IP guard,
    never by device_type or low confidence.
    """
    # 1. Starting monitoring on a generic / unknown device succeeds
    with patch("app.services.arp_redirect_service.start_redirect") as mock_redirect:
        mock_redirect.return_value = {"active_targets": ["192.168.1.88"], "count": 1}
        start_res = client.post("/monitoring/start", json={"target_ip": "192.168.1.88"})
        assert start_res.status_code == 200
        assert start_res.json()["status"] == "monitoring_started"
        # Stop
        client.post("/monitoring/stop", json={"target_ip": "192.168.1.88"})

    # 2. Starting monitoring on the default gateway fails with 422
    with patch("app.services.arp_redirect_service.start_redirect") as mock_gw_redirect:
        mock_gw_redirect.side_effect = RuntimeError("192.168.1.1 is the default gateway. Cannot monitor the gateway directly.")
        gw_res = client.post("/monitoring/start", json={"target_ip": "192.168.1.1"})
        assert gw_res.status_code == 422
        assert "gateway" in gw_res.json()["detail"].lower()

    # 3. Starting monitoring on the host's own IP succeeds in Mode A (local mode)
    with patch("app.routers.monitoring.is_local_target", return_value=True), \
         patch("app.routers.monitoring.get_primary_interface", return_value="eth0"), \
         patch("app.routers.monitoring._capture_loop"):
        host_res = client.post("/monitoring/start", json={"target_ip": "192.168.1.50"})
        assert host_res.status_code == 200
        assert host_res.json()["mode"] == "local"
        client.post("/monitoring/stop", json={"target_ip": "192.168.1.50"})
