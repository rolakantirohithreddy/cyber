# KRONOS Remote IoT Laboratory & Evaluation Agent

**Package:** `remote_iot_lab/`  
**Purpose:** Standalone, physical-hardware-independent IoT laboratory package for real-world two-laptop deployment and defense demonstrations.  
**Version:** 2.4.0 (Research Defense Edition)

---

## 1. Overview & Architecture

KRONOS is designed to operate in real distributed networks without requiring physical microcontrollers, breadboards, or proprietary hardware.

In a dual-machine demonstration:
- **Laptop A (KRONOS Command Center):** Runs the core backend (FastAPI, 2-stage XGBoost detection engine, TreeSHAP explainer, SQLite persistence, and SSE event bus) and the modern React SOC interface on ports 8000 and 5173.
- **Laptop B (Remote IoT Lab Station):** Runs this standalone `remote_iot_lab/` agent. It registers 5 virtual IoT devices with distinct network characteristics (IP Camera, Smart Plug, Environmental Sensor, Smart Light, and Edge Gateway), streams verified 39-feature telemetry conforming to the CICIoT2023 schema, and enables interactive cyberattack injection.

```
   [ LAPTOP B: Remote IoT Lab ]                   [ LAPTOP A: KRONOS Command Center ]
   +-------------------------------------+        +-----------------------------------+
   |  remote_iot_lab/                    |        |  KRONOS Backend (Port 8000)       |
   |  - agent.py (Orchestrator)          |        |  - /devices/pairing/create        |
   |  - simulators/ (Camera, Sensor, Plug)| HTTPS   |  - /devices/pairing/pair          |
   |  - telemetry_collector.py           |------->|  - /devices/remote/telemetry      |
   |  - scenarios/ (Benign, DDoS, Recon) | Telemetry  - Unified Detection Pipeline     |
   |  - config.json (Pairing Token)      |        |    (39-Feature XGBoost + SHAP)    |
   +-------------------------------------+        +-----------------------------------+
                                                            |
                                                            v
                                                  +-----------------------------------+
                                                  |  KRONOS Frontend (Port 5173)      |
                                                  |  - Connect Device Wizard          |
                                                  |  - Real-Time Topology & Telemetry |
                                                  |  - Threat Investigation & SHAP    |
                                                  +-----------------------------------+
```

---

## 2. Quickstart Guide (Laptop B)

### Step 1: Install Dependencies
Open PowerShell on Laptop B inside this `remote_iot_lab/` folder:
```powershell
.\setup.ps1
```
This creates a lightweight `.venv` virtual environment and installs the required packages (`requests`, `pydantic`).

### Step 2: Obtain Pairing Code on Laptop A
1. On Laptop A, open the KRONOS Command Center at `http://localhost:5173`.
2. Navigate to **Device Inventory** (`/app/devices`).
3. Click the **Connect Remote IoT** button in the top right.
4. Note the displayed 6-character pairing code (e.g. `KRN-7X29`).

### Step 3: Launch Remote Agent on Laptop B
Run `start.ps1` specifying Laptop A's IP address and the pairing code:
```powershell
.\start.ps1 -ServerHost 192.168.1.100 -PairingCode KRN-7X29
```
*(If running both on the same machine for testing, you can omit the arguments and it will default to `127.0.0.1:8000`.)*

---

## 3. Interactive Evaluation Menu

Once paired, the interactive menu displays:
```text
------------------------- LAB CONTROL MENU -------------------------
 Status: [IDLE]
 1. Toggle Continuous Benign Telemetry Stream (All Devices)
 2. Inject DDoS-ICMP Ping Flood Attack (Hikvision Camera)
 3. Inject Mirai Botnet UDP Flood Attack (Smart Plug)
 4. Inject Reconnaissance Port Scan Sweep (Smart Light)
 5. List Simulated Virtual Devices & Status
 6. Reset All Devices to Clean State
 7. Re-check Server Health
 8. Exit
--------------------------------------------------------------------
Select action [1-8]:
```

### Demonstration Scenarios:
- **Option 1 (Continuous Stream):** Emits steady-state MQTT heartbeats, CoAP telemetry, and camera video frames across all 5 devices. Shows in Laptop A's Command Center as baseline traffic.
- **Option 2 (DDoS-ICMP Attack):** Simulates a high-rate ICMP flood from the IP Camera (`192.168.1.105`). Laptop A immediately flags a High-risk incident, triggers TreeSHAP explainability (`Rate` + `Tot sum` as top features), and proposes host firewall containment.
- **Option 3 (Mirai Botnet UDP Flood):** Simulates infected Smart Plug (`192.168.1.106`) weaponized in a Mirai botnet C2 propagation. Shows high UDP volume and triggers the multi-agent response workflow.
- **Option 4 (Reconnaissance Port Scan):** Simulates a SYN probe reconnaissance sweep across common IoT ports.

---

## 4. Simulated Device Inventory

| Device ID | Hardware Profile | IP Address | MAC Address | Native Protocols |
|---|---|---|---|---|
| `cam-01` | Hikvision Virtual IP Camera | `192.168.1.105` | `00:1A:2B:3C:4D:5E` | RTSP, HTTP |
| `plug-01` | TP-Link Kasa Smart Plug | `192.168.1.106` | `50:C7:BF:11:22:33` | MQTT, TCP |
| `sensor-01` | Bosch Environmental Multi-Sensor | `192.168.1.107` | `AC:67:B2:44:55:66` | CoAP, UDP |
| `light-01` | Philips Hue Smart Light & Hub | `192.168.1.108` | `00:17:88:77:88:99` | REST, Zigbee-IP |
| `gw-01` | OpenWrt IoT Edge Gateway | `192.168.1.1` | `C8:3A:35:AA:BB:CC` | DNS, DHCP, ICMP |

---

## 5. Security & Verification

- **Pairing Code Expiration:** Codes expire in 15 minutes if unconsumed.
- **Cryptographic Tokens:** Sessions use random UUIDv4 bearer tokens.
- **Clean Teardown:** Resetting devices clears compromised status flags.
