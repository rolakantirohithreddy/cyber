# KRONOS Offline Demonstration & Virtual Lab Guide

This guide describes how to run and demonstrate the complete KRONOS incident response pipeline **without physical IoT hardware** or an active internet connection.

---

## 1. Quick Start via PowerShell Launcher

In Windows PowerShell from the project root:

```powershell
.\run_demo.ps1
```

This presents an interactive menu:
- `[1] Mode A: Virtual IoT Laboratory (Live Devices & Attack Injection)`
- `[2] Mode B: Labeled Evaluation Dataset Replay (Ground Truth Validation)`
- `[3] Mode C: Pre-Flight System Diagnostics Check`
- `[4] Launch FastAPI Live Backend Server (http://127.0.0.1:8000)`

---

## 2. Mode A: Live Virtual IoT Laboratory

Mode A emulates a local smart environment containing three virtual IoT devices:
1. **Virtual HD Security Camera** (`192.168.1.101`): Emulates HTTP snapshot `/shot.jpg` and video stream.
2. **Virtual Climate Sensor** (`192.168.1.102`): Emulates ambient temperature and humidity telemetry.
3. **Virtual Smart Plug** (`192.168.1.103`): Emulates a smart energy relay with ON/OFF control and wattage metering.

### Running Mode A via Script:
```powershell
.\run_virtual_lab.ps1
```

### Running Mode A via REST APIs:
1. **Start the Virtual Lab**:
   ```http
   POST /simulation/lab/start
   ```
2. **Inspect Active Devices**:
   ```http
   GET /simulation/lab/devices
   ```
3. **View Camera Snapshot**:
   ```http
   GET /simulation/lab/camera/shot.jpg
   ```
4. **Inject a Simulated Attack**:
   ```http
   POST /simulation/lab/attack
   Content-Type: application/json

   {
     "target_device_id": "cam-01",
     "attack_type": "DDoS-SYN_Flood"
   }
   ```
   - Triggers the complete Multi-Agent Orchestrator pipeline.
   - Computes SHAP feature importance.
   - Evaluates risk score (0-100).
   - Generates containment recommendations.
   - Broadcasts the detection over Server-Sent Events (`/events/stream`).

---

## 3. Mode B: Labeled Dataset Replay

Mode B validates model accuracy against authentic, ground-truth labeled evaluation samples from CICIoT2023.

### Key Validation Safeguard:
Labels are **never** passed to the ML model or pipeline. The pipeline only sees the raw 39 numerical features. Ground truth is used strictly for objective evaluation metrics.

### Controlling Mode B via API:
1. **Start Playback** (5x speed):
   ```http
   POST /simulation/replay/start
   Content-Type: application/json

   { "speed_multiplier": 5.0 }
   ```
2. **Poll Running Accuracy & Confusion Matrix**:
   ```http
   GET /simulation/replay/status
   ```
3. **Playback Controls**:
   - `POST /simulation/replay/pause`
   - `POST /simulation/replay/resume`
   - `POST /simulation/replay/stop`
   - `POST /simulation/replay/reset`

---

## 4. Mode C: Offline PCAP Analysis

Mode C allows uploading and analyzing arbitrary `.pcap` or `.pcapng` network packet captures completely offline.

### Uploading a PCAP file:
```bash
curl -X POST http://127.0.0.1:8000/simulation/pcap/upload \
     -F "file=@demo_capture.pcap"
```

### Features:
- Enforces a **50 MB** maximum file size.
- Safely processes up to **10,000 packets** per capture.
- Extracts bidirectional network flows using validated flow definitions.
- Automatically generates incident records for detected attacks.
