"""Tests for the /monitoring router endpoints."""

from unittest.mock import patch, MagicMock
import threading
import pytest
from fastapi.testclient import TestClient

from app.main import app
import app.routers.monitoring as monitoring_module

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_monitoring_state(analyst_headers):
    """Reset module-level monitoring state before and after each test."""
    client.headers.update(analyst_headers)
    with monitoring_module._state_lock:
        monitoring_module._current_target_ip = None
        monitoring_module._current_mode = None
        monitoring_module._current_iface = None
        monitoring_module._last_cycle_at = None
        monitoring_module._packets_last_window = 0
    # Stop any capture thread that may be running
    if monitoring_module._capture_stop_event:
        monitoring_module._capture_stop_event.set()
    if monitoring_module._capture_thread:
        monitoring_module._capture_thread.join(timeout=2)
    monitoring_module._capture_stop_event = None
    monitoring_module._capture_thread = None
    monitoring_module._log_buffer.clear()
    yield
    with monitoring_module._state_lock:
        monitoring_module._current_target_ip = None
        monitoring_module._current_mode = None
        monitoring_module._current_iface = None
        monitoring_module._last_cycle_at = None
        monitoring_module._packets_last_window = 0
    if monitoring_module._capture_stop_event:
        monitoring_module._capture_stop_event.set()
    if monitoring_module._capture_thread:
        monitoring_module._capture_thread.join(timeout=2)
    monitoring_module._capture_stop_event = None
    monitoring_module._capture_thread = None


def test_monitoring_status_initially_inactive():
    with patch("app.services.arp_redirect_service.get_status", return_value={"active_targets": [], "count": 0}):
        response = client.get("/monitoring/status")
        assert response.status_code == 200
        data = response.json()
        assert data["monitoring_active"] is False
        assert data["current_target_ip"] is None
        assert data["arp_redirect"]["count"] == 0
        assert data["capture_loop_alive"] is False
        assert data["packets_seen_last_window"] == 0


def test_monitoring_start_success():
    mock_redirect = {
        "status": "started",
        "target_ip": "192.168.1.105",
        "gateway_ip": "192.168.1.1",
    }
    with patch("app.services.arp_redirect_service.start_redirect", return_value=mock_redirect) as mock_start, \
         patch("app.routers.monitoring._capture_loop"):  # prevent real capture loop
        response = client.post("/monitoring/start", json={"target_ip": "192.168.1.105"})
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "monitoring_started"
        assert data["target_ip"] == "192.168.1.105"
        assert data["redirect"] == mock_redirect
        mock_start.assert_called_once_with(target_ip="192.168.1.105", gateway_ip=None)


def test_monitoring_start_failure_returns_422():
    with patch(
        "app.services.arp_redirect_service.start_redirect",
        side_effect=RuntimeError("Could not resolve MAC address for target (None). Confirm device is online."),
    ):
        response = client.post("/monitoring/start", json={"target_ip": "192.168.1.200"})
        assert response.status_code == 422
        assert "Could not resolve MAC address" in response.json()["detail"]


def test_monitoring_start_conflict_when_already_monitoring():
    mock_redirect = {"status": "started", "target_ip": "192.168.1.10", "gateway_ip": "192.168.1.1"}
    with patch("app.services.arp_redirect_service.start_redirect", return_value=mock_redirect), \
         patch("app.routers.monitoring._capture_loop"):
        res1 = client.post("/monitoring/start", json={"target_ip": "192.168.1.10"})
        assert res1.status_code == 200

        res2 = client.post("/monitoring/start", json={"target_ip": "192.168.1.20"})
        assert res2.status_code == 409
        assert "Already monitoring 192.168.1.10" in res2.json()["detail"]


def test_monitoring_start_same_target_is_idempotent():
    capture_started = threading.Event()
    release_capture = threading.Event()

    def wait_for_stop(*_args):
        capture_started.set()
        release_capture.wait(timeout=2)

    with patch(
        "app.services.arp_redirect_service.start_redirect",
        return_value={"status": "started", "target_ip": "192.168.1.30"},
    ) as mock_start, patch(
        "app.routers.monitoring._capture_loop",
        side_effect=wait_for_stop,
    ):
        try:
            first = client.post(
                "/monitoring/start", json={"target_ip": "192.168.1.30"}
            )
            assert first.status_code == 200
            assert capture_started.wait(timeout=1)

            second = client.post(
                "/monitoring/start", json={"target_ip": "192.168.1.30"}
            )
            assert second.status_code == 200
            assert second.json()["redirect"]["status"] == "already_active"
            mock_start.assert_called_once()
        finally:
            release_capture.set()


def test_monitoring_status_reports_live_capture_thread():
    capture_started = threading.Event()
    release_capture = threading.Event()

    def wait_for_stop(*_args):
        capture_started.set()
        release_capture.wait(timeout=2)

    with patch(
        "app.services.arp_redirect_service.start_redirect",
        return_value={"status": "started", "target_ip": "192.168.1.36"},
    ), patch(
        "app.services.arp_redirect_service.get_status",
        return_value={"active_targets": ["192.168.1.36"], "count": 1},
    ), patch(
        "app.routers.monitoring._capture_loop",
        side_effect=wait_for_stop,
    ):
        try:
            response = client.post(
                "/monitoring/start", json={"target_ip": "192.168.1.36"}
            )
            assert response.status_code == 200
            assert capture_started.wait(timeout=1)

            status = client.get("/monitoring/status")
            assert status.status_code == 200
            assert status.json()["capture_loop_alive"] is True
        finally:
            release_capture.set()


def test_monitoring_stop_rejects_different_target():
    with patch(
        "app.services.arp_redirect_service.start_redirect",
        return_value={"status": "started", "target_ip": "192.168.1.35"},
    ), patch("app.routers.monitoring._capture_loop"):
        start = client.post(
            "/monitoring/start", json={"target_ip": "192.168.1.35"}
        )
        assert start.status_code == 200

    with patch("app.services.arp_redirect_service.stop_redirect") as mock_stop:
        response = client.post(
            "/monitoring/stop", json={"target_ip": "192.168.1.99"}
        )

    assert response.status_code == 409
    assert "Currently monitoring 192.168.1.35" in response.json()["detail"]
    assert monitoring_module._current_target_ip == "192.168.1.35"
    mock_stop.assert_not_called()


def test_monitoring_stop_success():
    mock_redirect_start = {"status": "started", "target_ip": "192.168.1.55", "gateway_ip": "192.168.1.1"}
    mock_redirect_stop = {"status": "stopped", "target_ip": "192.168.1.55"}

    with patch("app.services.arp_redirect_service.start_redirect", return_value=mock_redirect_start), \
         patch("app.routers.monitoring._capture_loop"):
        client.post("/monitoring/start", json={"target_ip": "192.168.1.55"})

    with patch("app.services.arp_redirect_service.stop_redirect", return_value=mock_redirect_stop) as mock_stop:
        response = client.post("/monitoring/stop", json={})
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "monitoring_stopped"
        assert data["target_ip"] == "192.168.1.55"
        mock_stop.assert_called_once_with("192.168.1.55")

    # Status should now be inactive
    with patch("app.services.arp_redirect_service.get_status", return_value={"active_targets": [], "count": 0}):
        status_res = client.get("/monitoring/status")
        assert status_res.json()["monitoring_active"] is False


def test_monitoring_stop_when_not_monitoring_returns_404():
    response = client.post("/monitoring/stop", json={})
    assert response.status_code == 404
    assert "No device is currently being monitored" in response.json()["detail"]


def test_monitoring_logs_returns_list():
    """GET /monitoring/logs should return the in-memory log buffer."""
    response = client.get("/monitoring/logs")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)


def test_monitoring_status_includes_capture_fields():
    """GET /monitoring/status should include the new capture loop health fields."""
    with patch("app.services.arp_redirect_service.get_status", return_value={"active_targets": [], "count": 0}):
        response = client.get("/monitoring/status")
        assert response.status_code == 200
        data = response.json()
        assert "arp_redirect_active" in data
        assert "capture_loop_alive" in data
        assert "last_cycle_at" in data
        assert "packets_seen_last_window" in data
        assert "mode" in data
        assert "host_ip" in data
        assert "local_ips" in data


# ── Local Target Mode Tests ──────────────────────────────────────────────────

def test_monitoring_start_local_mode_skips_arp_redirect():
    """A target_ip matching a local host LAN IP triggers local_mode and never calls arp_redirect_service."""
    with patch("app.routers.monitoring.is_local_target", return_value=True), \
         patch("app.routers.monitoring.get_primary_interface", return_value="eth0"), \
         patch("app.services.arp_redirect_service.start_redirect") as mock_arp_start, \
         patch("app.routers.monitoring._capture_loop"):
        response = client.post("/monitoring/start", json={"target_ip": "192.168.1.50"})
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "monitoring_started"
        assert data["target_ip"] == "192.168.1.50"
        assert data["mode"] == "local"
        assert data["redirect"]["status"] == "local_mode_active"
        assert data["redirect"]["iface"] == "eth0"
        # Crucial check: start_redirect was NEVER called
        mock_arp_start.assert_not_called()


def test_monitoring_start_loopback_prefers_loopback_interface():
    """Loopback targets (127.0.0.1) auto-select the loopback capture interface when available."""
    with patch("app.routers.monitoring.is_local_target", return_value=True), \
         patch("app.routers.monitoring.get_loopback_interface", return_value="lo0"), \
         patch("app.routers.monitoring.get_primary_interface", return_value="eth0"), \
         patch("app.services.arp_redirect_service.start_redirect") as mock_arp_start, \
         patch("app.routers.monitoring._capture_loop"):
        response = client.post("/monitoring/start", json={"target_ip": "127.0.0.1"})
        assert response.status_code == 200
        data = response.json()
        assert data["mode"] == "local"
        assert data["redirect"]["iface"] == "lo0"
        mock_arp_start.assert_not_called()


def test_monitoring_stop_local_mode_skips_arp_stop():
    """Stopping a local_mode session cleans up the loop without calling arp_redirect_service.stop_redirect."""
    with patch("app.routers.monitoring.is_local_target", return_value=True), \
         patch("app.routers.monitoring.get_primary_interface", return_value="eth0"), \
         patch("app.routers.monitoring._capture_loop"):
        start_res = client.post("/monitoring/start", json={"target_ip": "127.0.0.1"})
        assert start_res.status_code == 200

    with patch("app.services.arp_redirect_service.stop_redirect") as mock_arp_stop:
        stop_res = client.post("/monitoring/stop", json={})
        assert stop_res.status_code == 200
        data = stop_res.json()
        assert data["status"] == "monitoring_stopped"
        assert data["target_ip"] == "127.0.0.1"
        assert data["mode"] == "local"
        # Crucial check: stop_redirect was NEVER called
        mock_arp_stop.assert_not_called()


def test_monitoring_status_reports_mode():
    """GET /monitoring/status accurately distinguishes 'local' vs 'arp_redirect' mode."""
    # 1. Local mode status check
    with patch("app.routers.monitoring.is_local_target", return_value=True), \
         patch("app.routers.monitoring.get_primary_interface", return_value="eth0"), \
         patch("app.routers.monitoring._capture_loop"):
        client.post("/monitoring/start", json={"target_ip": "127.0.0.1"})
        res = client.get("/monitoring/status")
        assert res.status_code == 200
        assert res.json()["mode"] == "local"
        assert res.json()["arp_redirect_active"] is False
        client.post("/monitoring/stop", json={})

    # 2. ARP redirect mode status check
    mock_redirect = {"status": "started", "target_ip": "192.168.1.99", "gateway_ip": "192.168.1.1"}
    with patch("app.routers.monitoring.is_local_target", return_value=False), \
         patch("app.services.arp_redirect_service.start_redirect", return_value=mock_redirect), \
         patch("app.services.arp_redirect_service.get_redirect_info", return_value={"iface": "eth0"}), \
         patch("app.services.arp_redirect_service.get_status", return_value={"active_targets": ["192.168.1.99"], "count": 1}), \
         patch("app.routers.monitoring._capture_loop"):
        client.post("/monitoring/start", json={"target_ip": "192.168.1.99"})
        res = client.get("/monitoring/status")
        assert res.status_code == 200
        assert res.json()["mode"] in ("external", "arp_redirect")
        assert res.json().get("redirect_active", res.json().get("arp_redirect_active")) is True
        assert res.json()["arp_redirect_active"] is True
        client.post("/monitoring/stop", json={})
