"""
remote_iot_lab/transport.py

Secure HTTP transport client for the KRONOS Remote IoT Agent.
Handles pairing handshake, session persistence, automatic retries,
and high-throughput telemetry streaming to the KRONOS Command Center.
"""

import json
import logging
import time
from typing import Any
import requests

logger = logging.getLogger("kronos.remote_lab.transport")


class KronosTransportClient:
    def __init__(self, server_url: str = "http://127.0.0.1:8000") -> None:
        self.server_url = server_url.rstrip("/")
        self.session_token: str | None = None
        self.heartbeat_interval: float = 5.0
        self._session = requests.Session()
        self._session.headers.update({
            "Content-Type": "application/json",
            "User-Agent": "KRONOS-Remote-IoT-Agent/2.4.0",
        })

    def check_health(self) -> dict[str, Any] | None:
        """Ping the KRONOS server readiness endpoint."""
        url = f"{self.server_url}/health/ready"
        try:
            resp = self._session.get(url, timeout=4.0)
            if resp.status_code == 200:
                return resp.json()
        except requests.RequestException as e:
            logger.warning("Could not reach KRONOS server at %s: %s", url, e)
        return None

    def pair(
        self,
        pairing_code: str,
        hostname: str,
        agent_version: str,
        simulated_devices: list[dict[str, Any]],
    ) -> bool:
        """
        Exchange pairing code for an authenticated session token.
        """
        url = f"{self.server_url}/devices/pairing/pair"
        payload = {
            "pairing_code": pairing_code.strip().upper(),
            "hostname": hostname,
            "agent_version": agent_version,
            "simulated_devices": simulated_devices,
        }

        try:
            resp = self._session.post(url, json=payload, timeout=5.0)
            if resp.status_code == 200:
                data = resp.json()
                self.session_token = data.get("session_token")
                self.heartbeat_interval = float(data.get("heartbeat_interval_seconds", 5.0))
                logger.info("Pairing successful! Session token obtained.")
                return True
            else:
                err_detail = resp.json().get("detail", resp.text)
                logger.error("Pairing rejected (HTTP %d): %s", resp.status_code, err_detail)
        except requests.RequestException as exc:
            logger.error("Pairing request failed: %s", exc)

        return False

    def send_telemetry(
        self,
        device_id: str,
        features: dict[str, float],
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        """
        Stream a 39-feature network flow to KRONOS for detection.
        """
        if not self.session_token:
            logger.error("Cannot send telemetry: not paired with server.")
            return None

        url = f"{self.server_url}/devices/remote/telemetry"
        payload = {
            "session_token": self.session_token,
            "device_id": device_id,
            "features": features,
            "metadata": metadata or {},
        }

        try:
            resp = self._session.post(url, json=payload, timeout=3.0)
            if resp.status_code == 200:
                return resp.json()
            elif resp.status_code == 401:
                logger.warning("Session token rejected by server (401). Need to re-pair.")
                self.session_token = None
            else:
                logger.warning("Server returned HTTP %d: %s", resp.status_code, resp.text)
        except requests.RequestException as exc:
            logger.debug("Failed to stream telemetry: %s", exc)

        return None
