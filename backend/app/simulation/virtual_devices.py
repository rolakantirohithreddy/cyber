"""
Virtual IoT Laboratory Device Emulation for KRONOS.

Provides lightweight, fully offline simulated IoT devices:
1. Virtual IP Security Camera (HTTP snapshot /shot.jpg, MJPEG stream, RTSP mock)
2. Virtual Temperature Sensor (JSON telemetry, periodic reporting)
3. Virtual Smart Plug (state toggle, power telemetry stream)

Includes traffic generation engine that feeds benign baseline traffic and
injected attacks directly through the Unified Detection Pipeline.
"""

import logging
import random
import threading
import time
from datetime import datetime, timezone
from typing import Any

from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.events import publish_event
from app.services.ml_model import inference

logger = logging.getLogger("kronos.simulation.devices")


class VirtualDevice:
    """Base class for virtual IoT laboratory devices."""

    def __init__(self, device_id: str, name: str, device_type: str, ip: str, mac: str) -> None:
        self.device_id = device_id
        self.name = name
        self.device_type = device_type
        self.ip = ip
        self.mac = mac
        self.is_online = True
        self.isolated = False
        self.last_seen = datetime.now(timezone.utc)
        self.telemetry_history: list[dict[str, Any]] = []

    def get_status(self) -> dict[str, Any]:
        return {
            "device_id": self.device_id,
            "name": self.name,
            "device_type": self.device_type,
            "ip": self.ip,
            "mac": self.mac,
            "is_online": self.is_online,
            "isolated": self.isolated,
            "last_seen": self.last_seen.isoformat(),
        }

    def generate_baseline_flow(self) -> dict[str, float]:
        """Generate a realistic benign traffic flow matching 39 CICIoT2023 features."""
        raise NotImplementedError


class VirtualCamera(VirtualDevice):
    """Virtual IP Security Camera emulating HTTP snapshot and RTSP stream traffic."""

    def __init__(self) -> None:
        super().__init__(
            device_id="cam-01",
            name="Virtual HD Security Camera",
            device_type="IP Camera",
            ip="192.168.1.101",
            mac="00:1A:2B:3C:4D:01",
        )
        self.resolution = "1920x1080"
        self.fps = 30
        self.bitrate_kbps = 4096

    def get_snapshot(self) -> bytes:
        """Return a minimal valid JPEG header for HTTP snapshot endpoint."""
        # Minimal 1x1 JPEG byte stream
        return b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00\xff\xdb\x00C\x00\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xbf\x00\xff\xd9"

    def generate_baseline_flow(self) -> dict[str, float]:
        mgr = inference.get_model_manager()
        flow = {col: float(mgr.training_means[i]) for i, col in enumerate(mgr.feature_columns)}
        # Customize for video stream (large packet sizes, high throughput, low IAT)
        flow["Header_Length"] = 32.0
        flow["Protocol Type"] = 6.0  # TCP / RTSP
        flow["Rate"] = random.uniform(15.0, 35.0)
        flow["Tot size"] = random.uniform(800.0, 1400.0)
        flow["AVG"] = flow["Tot size"]
        flow["Tot sum"] = flow["Tot size"] * flow["Rate"] * 5.0
        flow["HTTP"] = 0.2
        flow["TCP"] = 0.95
        flow["UDP"] = 0.05
        flow["IAT"] = random.uniform(0.001, 0.005)
        flow["syn_count"] = 0.0
        flow["syn_flag_number"] = 0.0
        self.last_seen = datetime.now(timezone.utc)
        return flow


class VirtualTempSensor(VirtualDevice):
    """Virtual Environmental Sensor reporting periodic telemetry."""

    def __init__(self) -> None:
        super().__init__(
            device_id="temp-01",
            name="Virtual Ambient Climate Sensor",
            device_type="Temperature / Humidity Sensor",
            ip="192.168.1.102",
            mac="00:1A:2B:3C:4D:02",
        )
        self.current_temperature = 22.5
        self.current_humidity = 45.0
        self.battery_level = 98.0

    def read_telemetry(self) -> dict[str, Any]:
        self.current_temperature += round(random.uniform(-0.2, 0.2), 2)
        self.current_humidity = max(20.0, min(80.0, self.current_humidity + round(random.uniform(-0.5, 0.5), 2)))
        self.last_seen = datetime.now(timezone.utc)
        data = {
            "temperature_c": round(self.current_temperature, 2),
            "humidity_pct": round(self.current_humidity, 2),
            "battery_pct": round(self.battery_level, 1),
            "timestamp": self.last_seen.isoformat(),
        }
        self.telemetry_history.append(data)
        if len(self.telemetry_history) > 50:
            self.telemetry_history.pop(0)
        return data

    def generate_baseline_flow(self) -> dict[str, float]:
        mgr = inference.get_model_manager()
        flow = {col: float(mgr.training_means[i]) for i, col in enumerate(mgr.feature_columns)}
        # Customize for small periodic sensor telemetry (small size, low rate)
        flow["Header_Length"] = 20.0
        flow["Protocol Type"] = 17.0  # UDP / CoAP
        flow["Rate"] = random.uniform(0.5, 2.0)
        flow["Tot size"] = random.uniform(64.0, 128.0)
        flow["AVG"] = flow["Tot size"]
        flow["Tot sum"] = flow["Tot size"] * flow["Rate"] * 5.0
        flow["UDP"] = 0.95
        flow["TCP"] = 0.05
        flow["IAT"] = random.uniform(0.5, 2.0)
        self.last_seen = datetime.now(timezone.utc)
        return flow


class VirtualSmartPlug(VirtualDevice):
    """Virtual Smart Energy Plug with state toggle and power metering."""

    def __init__(self) -> None:
        super().__init__(
            device_id="plug-01",
            name="Virtual Smart IoT Power Plug",
            device_type="Smart Plug",
            ip="192.168.1.103",
            mac="00:1A:2B:3C:4D:03",
        )
        self.state = "ON"
        self.power_watts = 45.2
        self.voltage_volts = 230.1

    def set_state(self, state: str) -> dict[str, Any]:
        self.state = "ON" if state.upper() in ("ON", "TRUE", "1") else "OFF"
        self.power_watts = 45.2 if self.state == "ON" else 0.4
        self.last_seen = datetime.now(timezone.utc)
        return {
            "device_id": self.device_id,
            "state": self.state,
            "power_watts": self.power_watts,
            "voltage_volts": self.voltage_volts,
        }

    def generate_baseline_flow(self) -> dict[str, float]:
        mgr = inference.get_model_manager()
        flow = {col: float(mgr.training_means[i]) for i, col in enumerate(mgr.feature_columns)}
        flow["Header_Length"] = 32.0
        flow["Protocol Type"] = 6.0
        flow["Rate"] = random.uniform(1.0, 4.0)
        flow["Tot size"] = random.uniform(80.0, 200.0)
        flow["AVG"] = flow["Tot size"]
        flow["TCP"] = 0.98
        flow["HTTP"] = 0.5
        flow["IAT"] = random.uniform(0.1, 0.5)
        self.last_seen = datetime.now(timezone.utc)
        return flow


# ── Virtual Device Manager ─────────────────────────────────────────────────────


class VirtualLabManager:
    """Singleton managing active virtual IoT devices and background lab traffic generation."""

    _instance = None
    _lock = threading.Lock()

    def __init__(self) -> None:
        self.camera = VirtualCamera()
        self.temp_sensor = VirtualTempSensor()
        self.smart_plug = VirtualSmartPlug()
        self.devices: dict[str, VirtualDevice] = {
            self.camera.device_id: self.camera,
            self.temp_sensor.device_id: self.temp_sensor,
            self.smart_plug.device_id: self.smart_plug,
        }

        self.is_running = False
        self._stop_event = threading.Event()
        self._traffic_thread: threading.Thread | None = None

    @classmethod
    def get_instance(cls) -> "VirtualLabManager":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    def list_devices(self) -> list[dict[str, Any]]:
        return [dev.get_status() for dev in self.devices.values()]

    def start_lab(self) -> dict[str, Any]:
        """Start periodic simulated traffic generation for all virtual devices."""
        with self._lock:
            if self.is_running:
                return {"status": "already_running", "devices_count": len(self.devices)}

            self.is_running = True
            self._stop_event.clear()
            self._traffic_thread = threading.Thread(
                target=self._traffic_loop,
                name="Kronos-VirtualLab-TrafficLoop",
                daemon=True,
            )
            self._traffic_thread.start()
            logger.info("Virtual IoT Laboratory traffic generation started.")
            publish_event("lab_status", {"status": "running", "devices": len(self.devices)})
            return {"status": "started", "devices_count": len(self.devices)}

    def stop_lab(self) -> dict[str, Any]:
        """Stop simulated traffic generation."""
        with self._lock:
            if not self.is_running:
                return {"status": "not_running"}

            self.is_running = False
            self._stop_event.set()
            if self._traffic_thread and self._traffic_thread.is_alive():
                self._traffic_thread.join(timeout=2.0)
            logger.info("Virtual IoT Laboratory traffic generation stopped.")
            publish_event("lab_status", {"status": "stopped"})
            return {"status": "stopped"}

    def _traffic_loop(self) -> None:
        """Background loop generating periodic benign IoT traffic flows."""
        pipeline = get_detection_pipeline()
        while not self._stop_event.is_set():
            for dev in self.devices.values():
                if not dev.is_online or dev.isolated:
                    continue
                try:
                    flow = dev.generate_baseline_flow()
                    pipeline.process_flow(
                        features=flow,
                        metadata={
                            "source": "virtual_lab",
                            "source_ip": dev.ip,
                            "target_ip": dev.ip,
                        },
                        wait_for_agents=False,
                    )
                except Exception as e:
                    logger.debug("Virtual flow generation error: %s", e)

            # Sleep between generation cycles
            self._stop_event.wait(5.0)

    def inject_attack(self, target_device_id: str, attack_type: str = "DDoS-SYN_Flood") -> dict[str, Any]:
        """
        Inject an attack vector targeting a specific virtual IoT device.
        Immediately processes the attack flow through the Unified Detection Pipeline.
        """
        device = self.devices.get(target_device_id)
        if not device:
            return {"success": False, "message": f"Target device {target_device_id} not found."}

        mgr = inference.get_model_manager()
        flow = {col: float(mgr.training_means[i]) for i, col in enumerate(mgr.feature_columns)}

        # Modulate flow to reflect severe attack characteristics
        flow["Header_Length"] = 54.0
        flow["Rate"] = 25000.0
        flow["Tot size"] = 1420.0
        flow["AVG"] = 1420.0
        flow["Tot sum"] = 710000.0
        flow["TCP"] = 1.0
        flow["SYN Flag Count"] = 1.0
        flow["syn_count"] = 5000.0
        flow["Protocol Type"] = 6.0

        pipeline = get_detection_pipeline()
        report = pipeline.process_flow(
            features=flow,
            metadata={
                "source": "virtual_lab",
                "source_ip": f"198.51.100.{random.randint(20, 200)}",
                "destination_ip": device.ip,
                "protocol": "TCP",
            },
            wait_for_agents=True,
        )

        publish_event("lab_attack_injected", {
            "target_device": device.name,
            "target_ip": device.ip,
            "attack_type": attack_type,
            "incident_id": report.get("id"),
        })

        return {
            "success": True,
            "target_device": device.name,
            "target_ip": device.ip,
            "detection": report.get("detection"),
            "risk_assessment": report.get("risk_assessment"),
            "incident_id": report.get("id"),
        }


def get_virtual_lab() -> VirtualLabManager:
    return VirtualLabManager.get_instance()
