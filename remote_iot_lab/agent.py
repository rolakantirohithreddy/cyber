#!/usr/bin/env python3
"""
remote_iot_lab/agent.py

KRONOS Remote IoT Laboratory Runtime Agent.
Runs on Laptop B (or secondary node) to provide realistic virtual IoT device
simulations and cyberattack scenarios without requiring physical microcontrollers.

Features:
- Automated cryptographic pairing with KRONOS Command Center (Laptop A)
- Continuous 39-feature streaming telemetry conforming to CICIoT2023 schema
- Interactive attack injection menu (DDoS, Mirai, PortScan, BruteForce)
- Real-time feedback showing KRONOS AI model detection response
"""

import argparse
import json
import os
import sys
import threading
import time

# Add parent directory to path so relative imports work when executed directly
current_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(current_dir)
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

from device_registry import DeviceRegistry
from scenarios.benign_baseline import run_benign_scenario
from scenarios.ddos_attack import run_ddos_scenario
from scenarios.mirai_botnet import run_mirai_scenario
from scenarios.port_scan import run_portscan_scenario
from telemetry_collector import generate_flow_features
from transport import KronosTransportClient


def load_config() -> dict:
    config_path = os.path.join(current_dir, "config.json")
    example_path = os.path.join(current_dir, "config.example.json")

    if os.path.exists(config_path):
        with open(config_path, "r", encoding="utf-8") as f:
            return json.load(f)
    elif os.path.exists(example_path):
        with open(example_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def banner() -> None:
    print(r"""
========================================================================
   _  ______  ____  _  ______  ____     ___  ___ __  __  ____ _____ ___ 
  / |/ / _ \/ __ \/ |/ / __ \/ __/    / _ \/ _ / / / / / __/_  __/ _ \
 /    / , _/ /_/ /    / /_/ /\ \     / // / __/ /_/ / / _/  / / / // /
/_/|_/_/|_|\____/_/|_/\____/___/    /____/_/  \____/ /___/ /_/ /____/ 
   REMOTE IoT LABORATORY AGENT -- TWO-LAPTOP EVALUATION SYSTEM v2.4
========================================================================
    """)


class RemoteLabAgent:
    def __init__(self, server_url: str, pairing_code: str | None = None) -> None:
        self.config = load_config()
        self.server_url = server_url or self.config.get("server_url", "http://127.0.0.1:8000")
        self.pairing_code = pairing_code or self.config.get("pairing_code", "")
        self.hostname = self.config.get("agent_hostname", "laptop-b-iot-lab")
        self.version = self.config.get("agent_version", "2.4.0")

        self.registry = DeviceRegistry(self.config.get("simulated_devices"))
        self.transport = KronosTransportClient(self.server_url)

        self.is_streaming = False
        self._stream_thread: threading.Thread | None = None

    def connect_and_pair(self) -> bool:
        print(f"[*] Checking connection to KRONOS Server at {self.server_url}...")
        health = self.transport.check_health()
        if not health:
            print(f"[!] ERROR: Cannot reach KRONOS Command Center at {self.server_url}")
            print("    Please verify that Laptop A is running and reachable over the network.")
            return False

        print(f"[+] Server online! KRONOS Status: {health.get('status', 'OK').upper()} (v{health.get('version')})")

        while not self.pairing_code:
            self.pairing_code = input("\n[?] Enter 6-digit Pairing Code generated on Laptop A (e.g. KRN-7X29): ").strip()

        print(f"[*] Authenticating pairing code '{self.pairing_code}'...")
        devices_payload = [d.get_status_summary() for d in self.registry.list_all()]
        success = self.transport.pair(
            pairing_code=self.pairing_code,
            hostname=self.hostname,
            agent_version=self.version,
            simulated_devices=devices_payload,
        )

        if success:
            print("[+] SUCCESSFULLY PAIRED WITH KRONOS COMMAND CENTER!")
            print(f"    Authorized Node: {self.hostname}")
            print(f"    Simulated Devices Registered: {len(devices_payload)}")
            return True
        else:
            print("[!] Pairing failed. Code may have expired or is invalid.")
            self.pairing_code = ""
            return False

    def send_telemetry_flow(self, device_id: str, features: dict, metadata: dict) -> dict | None:
        return self.transport.send_telemetry(device_id=device_id, features=features, metadata=metadata)

    def start_background_stream(self) -> None:
        if self.is_streaming:
            print("[!] Background telemetry stream is already running.")
            return

        self.is_streaming = True
        self._stream_thread = threading.Thread(target=self._stream_loop, daemon=True)
        self._stream_thread.start()
        print("[+] Background benign telemetry stream STARTED across all 5 virtual devices.")

    def stop_background_stream(self) -> None:
        if not self.is_streaming:
            return
        self.is_streaming = False
        if self._stream_thread:
            self._stream_thread.join(timeout=2.0)
        print("[*] Background telemetry stream STOPPED.")

    def _stream_loop(self) -> None:
        devices = self.registry.list_all()
        while self.is_streaming:
            for dev in devices:
                if not self.is_streaming:
                    break
                scenario = dev.active_attack if dev.is_compromised else "benign"
                features = generate_flow_features(scenario)
                meta = {
                    "source": "remote_iot_lab",
                    "device_id": dev.id,
                    "source_ip": dev.ip,
                    "protocol": dev.protocols[0] if dev.protocols else "TCP",
                }
                self.send_telemetry_flow(dev.id, features, meta)
                time.sleep(0.4)

    def interactive_menu(self) -> None:
        while True:
            print("\n------------------------- LAB CONTROL MENU -------------------------")
            print(f" Status: {'[STREAMING ACTIVE]' if self.is_streaming else '[IDLE]'}")
            print(" 1. Toggle Continuous Benign Telemetry Stream (All Devices)")
            print(" 2. Inject DDoS-ICMP Ping Flood Attack (Hikvision Camera)")
            print(" 3. Inject Mirai Botnet UDP Flood Attack (Smart Plug)")
            print(" 4. Inject Reconnaissance Port Scan Sweep (Smart Light)")
            print(" 5. List Simulated Virtual Devices & Status")
            print(" 6. Reset All Devices to Clean State")
            print(" 7. Re-check Server Health")
            print(" 8. Exit")
            print("--------------------------------------------------------------------")

            choice = input("Select action [1-8]: ").strip()

            if choice == "1":
                if self.is_streaming:
                    self.stop_background_stream()
                else:
                    self.start_background_stream()

            elif choice == "2":
                run_ddos_scenario(self.send_telemetry_flow, device_id="cam-01")

            elif choice == "3":
                run_mirai_scenario(self.send_telemetry_flow, device_id="plug-01")

            elif choice == "4":
                run_portscan_scenario(self.send_telemetry_flow, device_id="light-01")

            elif choice == "5":
                print("\nActive Virtual Devices:")
                for d in self.registry.list_all():
                    state_str = f"COMPROMISED ({d.active_attack})" if d.is_compromised else "CLEAN (Benign)"
                    print(f"  - [{d.id}] {d.name} ({d.ip}) | State: {state_str}")

            elif choice == "6":
                self.registry.reset_all()
                print("[+] All virtual devices reset to normal clean baseline.")

            elif choice == "7":
                h = self.transport.check_health()
                print(f"[+] Server Health: {json.dumps(h, indent=2) if h else 'Offline'}")

            elif choice in ("8", "q", "exit"):
                self.stop_background_stream()
                print("[*] Exiting KRONOS Remote IoT Laboratory. Goodbye.")
                break
            else:
                print("[!] Invalid option. Please select 1 through 8.")


def main() -> None:
    banner()
    parser = argparse.ArgumentParser(description="KRONOS Remote IoT Laboratory Agent")
    parser.add_argument("--server", type=str, default="", help="KRONOS server base URL (e.g. http://192.168.1.100:8000)")
    parser.add_argument("--code", type=str, default="", help="One-time pairing code from Laptop A")
    parser.add_argument("--auto-stream", action="store_true", help="Immediately begin streaming telemetry upon pairing")
    args = parser.parse_args()

    agent = RemoteLabAgent(server_url=args.server, pairing_code=args.code)

    if not agent.connect_and_pair():
        print("[!] Could not complete initial pairing. Exiting.")
        sys.exit(1)

    if args.auto_stream:
        agent.start_background_stream()

    agent.interactive_menu()


if __name__ == "__main__":
    main()
