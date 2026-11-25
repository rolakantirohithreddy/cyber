"""
remote_iot_lab/device_registry.py

Simulated IoT Device Registry for the KRONOS Remote IoT Laboratory.
Maintains state, network characteristics, and simulated behaviors for:
- Virtual IP Security Cameras (RTSP/HTTP)
- Smart Plugs & Relays (MQTT/TCP)
- Environmental Sensors (CoAP/UDP)
- Smart Lights & Bridges (REST/HTTP)
- Edge Gateways (DNS/DHCP/ICMP)
"""

from dataclasses import dataclass, field
from datetime import datetime, timezone
import random
from typing import Any


@dataclass
class SimulatedDevice:
    id: str
    name: str
    device_type: str
    ip: str
    mac: str
    protocols: list[str]
    state: dict[str, Any] = field(default_factory=dict)
    is_compromised: bool = False
    active_attack: str | None = None

    def get_status_summary(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "type": self.device_type,
            "ip": self.ip,
            "mac": self.mac,
            "protocols": self.protocols,
            "is_compromised": self.is_compromised,
            "active_attack": self.active_attack,
            "state": self.state,
        }


class DeviceRegistry:
    def __init__(self, initial_devices: list[dict[str, Any]] | None = None) -> None:
        self.devices: dict[str, SimulatedDevice] = {}
        if initial_devices:
            for dev_data in initial_devices:
                self.register(dev_data)
        else:
            self._load_defaults()

    def _load_defaults(self) -> None:
        defaults = [
            {
                "id": "cam-01",
                "name": "Hikvision Virtual IP Camera",
                "type": "camera",
                "ip": "192.168.1.105",
                "mac": "00:1A:2B:3C:4D:5E",
                "protocols": ["RTSP", "HTTP"],
                "state": {"fps": 30, "resolution": "1080p", "motion_detected": False},
            },
            {
                "id": "plug-01",
                "name": "TP-Link Kasa Smart Plug",
                "type": "smart_plug",
                "ip": "192.168.1.106",
                "mac": "50:C7:BF:11:22:33",
                "protocols": ["MQTT", "TCP"],
                "state": {"relay_on": True, "power_watts": 42.5, "voltage": 120.2},
            },
            {
                "id": "sensor-01",
                "name": "Bosch Environmental Multi-Sensor",
                "type": "sensor",
                "ip": "192.168.1.107",
                "mac": "AC:67:B2:44:55:66",
                "protocols": ["CoAP", "UDP"],
                "state": {"temperature_c": 22.4, "humidity_percent": 48.0, "co2_ppm": 415},
            },
            {
                "id": "light-01",
                "name": "Philips Hue Smart Hub & Light",
                "type": "smart_light",
                "ip": "192.168.1.108",
                "mac": "00:17:88:77:88:99",
                "protocols": ["REST", "Zigbee-IP"],
                "state": {"brightness": 85, "color_temp": 3200, "is_on": True},
            },
            {
                "id": "gw-01",
                "name": "OpenWrt IoT Edge Gateway",
                "type": "gateway",
                "ip": "192.168.1.1",
                "mac": "C8:3A:35:AA:BB:CC",
                "protocols": ["DNS", "DHCP", "ICMP"],
                "state": {"wan_status": "connected", "active_clients": 5},
            },
        ]
        for d in defaults:
            self.register(d)

    def register(self, data: dict[str, Any]) -> SimulatedDevice:
        dev = SimulatedDevice(
            id=data["id"],
            name=data["name"],
            device_type=data.get("type", "iot_device"),
            ip=data["ip"],
            mac=data["mac"],
            protocols=data.get("protocols", ["TCP"]),
            state=data.get("state", {}),
        )
        self.devices[dev.id] = dev
        return dev

    def get(self, device_id: str) -> SimulatedDevice | None:
        return self.devices.get(device_id)

    def list_all(self) -> list[SimulatedDevice]:
        return list(self.devices.values())

    def set_compromised(self, device_id: str, attack_type: str | None = None) -> bool:
        dev = self.get(device_id)
        if not dev:
            return False
        dev.is_compromised = attack_type is not None
        dev.active_attack = attack_type
        return True

    def reset_all(self) -> None:
        for dev in self.devices.values():
            dev.is_compromised = False
            dev.active_attack = None
