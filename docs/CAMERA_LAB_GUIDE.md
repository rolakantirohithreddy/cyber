# KRONOS PRISM — Single-Device Virtual IP Security Camera Laboratory Guide

## 1. Purpose & Access Control

The Virtual Camera Laboratory lets authorized **Admins** and **Analysts** safely generate genuine loopback network activity against an isolated **Virtual IP Security Camera (`iot-cam-01`)** and test how KRONOS detects, explains, and responds to threats end-to-end.

- **Policy-Gated**: Visible only when an Admin enables *Developer Tools* in **Settings** (`lab_enabled = true`) and the signed-in role is `admin` or `analyst`.
- **Viewer Protection**: `viewer` accounts and unauthenticated requests are blocked on both the route guard (`LabProtectedRoute`) and FastAPI dependencies (`require_lab_access`), returning `403` / `401`.
- **Loopback Clamped**: Bound exclusively to `127.0.0.1` (never targets LAN gateways or external hosts).

## 2. Single-Camera Workspace Layout

![Virtual Camera Lab Dual Terminals](./screenshots/16-virtual-camera-lab-terminals-desktop.png)

1. **Virtual IP Security Camera Card (`iot-cam-01`)**:
   - Real loopback HTTP server (`virtual_camera_proc.py`, model `KRONOS-CAM-HD1`) serving live SVG telemetry frames (`/frame.svg`), JPEG snapshots (`/shot.jpg`), status JSON (`/info`), and readiness (`/health`).
   - Quick Actions: **Start Camera**, **Send Normal HTTP Traffic**, **Restart**, **Stop**, and **Monitor Loopback**.
2. **Camera Console (Left `xterm.js` Terminal)**:
   - Read-only live WebSocket stdout stream showing every HTTP snapshot request, HTTP status code, byte counts, and round-trip latency in milliseconds.
3. **Security Testing Terminal (Right Interactive `xterm.js` Terminal)**:
   - TryHackMe-inspired interactive command prompt (`operator@kronos-lab:~$`) with `Up`/`Down` command history, `Enter`/Run submission, live exit code badge, log clearing, and `.log` download.
   - Top Scenario Selector dropdown pre-fills valid `kronos-lab` CLI commands cleanly before execution.
4. **Live Laboratory ML Detections Table**:
   - Explicitly separates **Selected Scenario** (user intent) from **Real Model Prediction**, Stage 1 & Stage 2 probabilities, confidence score, risk severity, timestamp, and one-click **Incident Investigation** link.

## 3. Strictly Allowlisted `kronos-lab` Command Reference

All terminal commands are parsed cleanly without shell execution (`shell=False`, shell metacharacters `[;&|\`$><\\()\n\r]` blocked with exit code `126`, unrecognized commands rejected with exit code `127` / HTTP `400`).

| Command | Scenario / Effect |
| --- | --- |
| `kronos-lab help` | Display permitted laboratory commands |
| `kronos-lab status` | Inspect live camera bind port, heartbeat count, and test state |
| `kronos-lab camera start \| stop \| restart \| traffic` | Control `iot-cam-01` loopback camera daemon or send normal HTTP burst |
| `kronos-lab baseline camera` | Send calibrated baseline camera flow (`benign_baseline`) through ML |
| `kronos-lab replay ddos [--count N]` | Bounded TCP SYN burst against `iot-cam-01` (`1 <= N <= 30`) |
| `kronos-lab replay udp-flood [--count N]` | Bounded UDP flood burst against `iot-cam-01` |
| `kronos-lab replay mirai [--count N]` | Calibrated Mirai GRE flood profile & loopback burst |
| `kronos-lab replay recon [--count N]` | Multi-port TCP scan probe (`port_scan_probe`) |
| `kronos-lab replay pcap` | Generate real 16-packet Scapy capture and analyze flows end-to-end |
| `kronos-lab stop` | Terminate any active security test subprocess |
| `kronos-lab clear` | Clear test terminal buffer |

## 4. End-to-End Walkthrough

1. Click **Start Camera** to boot `iot-cam-01` and inspect the live loopback feed.
2. Click **Send Normal HTTP Traffic** (or execute `kronos-lab baseline camera`) — observe `Benign (No Alert)` evaluated without fabricating alarms.
3. Choose an attack vector (e.g., `kronos-lab replay ddos`) and run it in the right terminal.
4. Observe the genuine Two-Stage XGBoost classification, real-time alert toast notification, bell unread increment, **Threats & Incidents** plain-English explanation + TreeSHAP bars, **Response Center** mitigation & rollback controls, and **PDF Export**.
