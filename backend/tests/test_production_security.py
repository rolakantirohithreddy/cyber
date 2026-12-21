"""Production configuration and cloud-isolation security regression tests."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.agents.validation_agent import _is_protected_target
from app.config import Settings
from app.main import app
from app.models.user import SessionLocal, User, init_db
from app.services import arp_redirect_service, discovery_service
from app.services.mitigation.host_firewall import is_target_safe_for_mitigation
from app.services.network_safety import is_forbidden_cloud_target, is_valid_loopback_url

client = TestClient(app)


def test_production_settings_reject_default_or_short_jwt_secret(monkeypatch):
    monkeypatch.delenv("KRONOS_JWT_SECRET_KEY", raising=False)
    insecure = Settings(_env_file=None, env="production", cloud_mode=True)
    with pytest.raises(RuntimeError, match="Insecure KRONOS_JWT_SECRET_KEY"):
        insecure.validate_production_security()

    short_secret = Settings(_env_file=None, env="production", cloud_mode=True, jwt_secret_key="too-short")
    with pytest.raises(RuntimeError, match="Insecure KRONOS_JWT_SECRET_KEY"):
        short_secret.validate_production_security()


@pytest.mark.parametrize("example", [".env.example", "backend/.env.example"])
def test_production_rejects_example_secrets(example):
    path = Path(__file__).resolve().parents[2] / example
    secret = next(line.split("=", 1)[1] for line in path.read_text().splitlines()
                  if line.startswith("KRONOS_JWT_SECRET_KEY="))
    with pytest.raises(RuntimeError, match="Insecure KRONOS_JWT_SECRET_KEY"):
        Settings(_env_file=None, env="production", jwt_secret_key=secret).validate_production_security()


def test_production_settings_secure_defaults_and_cors():
    strong_secret = "k" * 40
    prod = Settings(
        env="production",
        cloud_mode=True,
        jwt_secret_key=strong_secret,
        frontend_url="https://kronos.example.edu",
        cors_origins="*,https://kronos.example.edu/",
    )
    warnings = prod.validate_production_security()
    assert any("Wildcard '*'" in w for w in warnings)
    assert prod.is_production is True
    assert prod.api_docs_enabled is False
    assert prod.public_admin_register_allowed is False
    assert prod.arp_redirect_enabled is False
    assert prod.lan_discovery_enabled is False
    assert prod.get_cors_origins() == ["https://kronos.example.edu"]


@pytest.mark.parametrize(
    "forbidden_ip",
    [
        "169.254.169.254",
        "169.254.1.1",
        "fe80::1",
        "fd00:ec2::254",
        "0.0.0.0",
        "224.0.0.1",
        "255.255.255.255",
    ],
)
def test_cloud_metadata_and_link_local_ips_blocked_across_services(forbidden_ip, analyst_headers):
    is_forbidden, reason = is_forbidden_cloud_target(forbidden_ip)
    assert is_forbidden is True
    assert reason

    # Monitoring start blocks forbidden target IPs immediately with HTTP 403
    res = client.post(
        "/monitoring/start",
        json={"target_ip": forbidden_ip},
        headers=analyst_headers,
    )
    assert res.status_code == 403

    # Direct ARP redirect and discovery fingerprinting also refuse metadata/link-local targets
    with pytest.raises(RuntimeError):
        arp_redirect_service.start_redirect(target_ip=forbidden_ip)

    fp = discovery_service.fingerprint_device(forbidden_ip)
    assert fp["device_type"] == "unknown"
    assert _is_protected_target(forbidden_ip) is True
    safe_firewall, _ = is_target_safe_for_mitigation(forbidden_ip)
    assert safe_firewall is False

    # Pairing expected_ip blocks metadata targets
    pair_res = client.post(
        "/devices/pairing/create",
        json={"label": "Blocked Probe", "expected_ip": forbidden_ip},
        headers=analyst_headers,
    )
    assert pair_res.status_code == 403


def test_monitoring_blocks_external_arp_in_cloud_mode(analyst_headers):
    cloud_settings = Settings(cloud_mode=True, env="production", jwt_secret_key="x" * 40)
    with patch("app.routers.monitoring.get_settings", return_value=cloud_settings):
        res = client.post(
            "/monitoring/start",
            json={"target_ip": "192.168.1.50"},
            headers=analyst_headers,
        )
        assert res.status_code == 403
        assert "disabled in cloud deployment" in res.json()["detail"]


def test_discovery_skips_lan_probing_in_cloud_mode():
    cloud_settings = Settings(cloud_mode=True, env="production", jwt_secret_key="x" * 40)
    with patch("app.services.discovery_service.get_settings", return_value=cloud_settings), \
         patch("app.services.discovery_service._probe_host") as mock_probe:
        devices = discovery_service.discover_devices(force_refresh=True)
        mock_probe.assert_not_called()
        assert isinstance(devices, list)


def test_public_admin_self_registration_blocked_in_production(mock_resend_for_pytest):
    init_db()
    db = SessionLocal()
    try:
        db.query(User).filter(User.email == "attacker-admin@example.com").delete()
        db.commit()
    finally:
        db.close()

    prod_settings = Settings(env="production", cloud_mode=True, jwt_secret_key="y" * 40)
    with patch("app.routers.auth.get_settings", return_value=prod_settings):
        res = client.post(
            "/auth/register",
            json={
                "email": "attacker-admin@example.com",
                "password": "Password123!",
                "confirm_password": "Password123!",
                "role": "admin",
            },
        )
        assert res.status_code == 403
        assert "admin is disabled" in res.json()["detail"]


def test_lab_runner_uses_fixed_internal_loopback_url_ignoring_host_header(analyst_headers):
    captured: dict[str, str] = {}

    def _fake_start(**kwargs):
        captured["backend_url"] = kwargs["backend_url"]
        return {"session_id": "test-session", "endpoints": [], "counters": {}}

    with patch("app.services.auth_service.is_lab_enabled", return_value=True), \
         patch("app.simulation.lab_runner.LabProcessManager.start_security_test", side_effect=_fake_start):
        res = client.post(
            "/simulation/lab/tests/start",
            json={"scenario": "benign_baseline", "count": 2},
            headers={**analyst_headers, "Host": "evil.attacker.invalid"},
        )
        assert res.status_code == 200
        assert captured["backend_url"] == "http://127.0.0.1:8000"


def test_security_test_proc_rejects_external_backend_url():
    assert is_valid_loopback_url("http://127.0.0.1:8000") is True
    assert is_valid_loopback_url("http://169.254.169.254/latest") is False

    script = (
        Path(__file__).resolve().parents[1]
        / "app"
        / "simulation"
        / "processes"
        / "security_test_proc.py"
    )
    proc = subprocess.run(
        [
            sys.executable,
            str(script),
            "--scenario",
            "benign_baseline",
            "--backend-url",
            "http://169.254.169.254",
            "--count",
            "1",
        ],
        capture_output=True,
        text=True,
        timeout=15,
    )
    assert proc.returncode == 2
    assert "External backend URL" in proc.stdout
