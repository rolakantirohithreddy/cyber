# KRONOS API Contract & Endpoint Reference

Base URL: `http://127.0.0.1:8000`

---

## 1. System Health & Diagnostics

### `GET /health`
Liveness probe.
- **Response**: `200 OK`
```json
{
  "status": "ok",
  "timestamp": "2026-11-24T18:00:00Z",
  "version": "1.0.0"
}
```

### `GET /health/ready`
Deep readiness probe verifying ML models, capture driver, database connectivity, and worker queues.
- **Response**: `200 OK`
```json
{
  "status": "ready",
  "timestamp": "2026-11-24T18:00:00Z",
  "version": "1.0.0",
  "ml_engine": {
    "ready": true,
    "model_version": "XGBoost-2stage-20260927_184325",
    "features_count": 39,
    "stage2_classes_count": 33,
    "warmup_latency_ms": 65.2
  },
  "capture_driver": {
    "driver_available": false,
    "primary_interface": null
  },
  "database": {
    "connected": true,
    "engine": "sqlite"
  },
  "detection_pipeline": {
    "queue_size": 0,
    "total_processed": 142,
    "attacks_detected": 18,
    "worker_alive": true
  },
  "system_resources": {
    "memory_percent_used": 42.5,
    "disk_free_gb": 128.4
  }
}
```

---

## 2. Detection & Prediction Endpoints

### `POST /predict`
Synchronous machine learning classification on a single 39-feature network flow.
- **Body**: JSON object containing all 39 CICIoT2023 feature values.
- **Response**: `200 OK` (PredictResponse) or `422 Unprocessable Entity` (FeatureValidationError).

### `POST /incident`
Classifies a flow, runs the complete Multi-Agent Orchestrator pipeline, and persists the resulting incident.
- **Body**: JSON object containing 39 features.
- **Response**: `200 OK` (Full incident report including detection, risk, evidence, mitigation, validation, report, traces).

### `GET /incidents`
List persisted incidents with filtering.
- **Query Params**:
  - `source`: Filter by source (`live`, `test`, `manual_simulate`, `virtual_lab`, `dataset_replay`, `pcap_offline`)
  - `status`: Filter by lifecycle state (`Detected`, `Awaiting Review`, `Contained`, `Resolved`, etc.)
  - `limit`: Integer (1-500, default: 50)
- **Response**: `200 OK`

### `GET /incidents/{id}`
Retrieve complete detail and full pipeline report for an incident.
- **Response**: `200 OK` or `404 Not Found`.

### `GET /incidents/{id}/traces`
Retrieve per-agent telemetry traces for an incident.
- **Response**: `200 OK`
```json
[
  {
    "id": 1,
    "agent_name": "RAGAgent",
    "status": "success",
    "latency_ms": 1.2,
    "output_summary": "Retrieved MITRE T1498 for DDoS-SYN_Flood"
  }
]
```

### `GET /incidents/{id}/report`
Download professional ReportLab PDF incident audit report.
- **Response**: `200 OK` (Media type: `application/pdf`).

### `POST /incidents/{id}/mitigate`
Apply guarded host firewall mitigation against the attacking source IP.
- **Headers**: Optional Bearer JWT (requires `analyst` or `admin` role when authenticated).
- **Body**:
```json
{
  "approved_by": "sec_analyst_01",
  "force_simulation": false
}
```
- **Response**: `200 OK`

### `POST /incidents/{id}/rollback`
Reverse a previously applied firewall mitigation rule.
- **Response**: `200 OK`

---

## 3. Real-Time Event Bus

### `GET /events/stream`
Server-Sent Events (SSE) event stream for live frontend updates.
- **Headers**:
  - `Last-Event-ID`: (Optional) integer ID to replay missed events.
- **Response**: `200 OK` (`text/event-stream`).

### `GET /events/recent`
Retrieve recent events from in-memory ring buffer (up to 200 items).
- **Query Params**: `limit` (int, default 50), `after_id` (optional int).
- **Response**: `200 OK`.

---

## 4. AI SOC Assistant

### `POST /assistant/chat`
Ask questions grounded in live incidents, telemetry, and threat intelligence.
- **Body**:
```json
{
  "message": "Explain incident #1 and recommend containment.",
  "conversation_id": "optional-uuid",
  "history": [],
  "context": {
    "active_incident_id": 1
  }
}
```
- **Response**: `200 OK`

### `GET /assistant/chat/stream`
SSE streaming endpoint for assistant tokens.
- **Query Params**: `message` (required), `incident_id` (optional).
- **Response**: `200 OK` (`text/event-stream`).

### `GET /assistant/conversations`
List active conversation sessions.

### `POST /assistant/conversations`
Create a new conversation session.

### `DELETE /assistant/conversations/{id}`
Delete a conversation session and all its messages.

---

## 5. Virtual IoT Laboratory & Simulation

### `GET /simulation/lab/devices`
List virtual IoT devices (Camera, Temperature Sensor, Smart Plug).

### `POST /simulation/lab/start`
Start automated background benign traffic generation.

### `POST /simulation/lab/stop`
Stop background traffic generation.

### `POST /simulation/lab/attack`
Inject a simulated attack against a virtual IoT device.
- **Body**: `{"target_device_id": "cam-01", "attack_type": "DDoS-SYN_Flood"}`

### `GET /simulation/lab/camera/shot.jpg`
Retrieve a live JPEG snapshot from the virtual security camera.

### `POST /simulation/lab/plug/state`
Toggle smart plug state (`{"state": "ON"}` or `{"state": "OFF"}`).

### `GET /simulation/lab/sensor/telemetry`
Read instant temperature and humidity telemetry.

### `POST /simulation/replay/start`
Start ground-truth labeled evaluation dataset replay.
- **Body**: `{"speed_multiplier": 5.0}`

### `GET /simulation/replay/status`
Retrieve running evaluation accuracy, confusion matrix, and latency statistics.

### `POST /simulation/replay/pause` | `POST /simulation/replay/resume` | `POST /simulation/replay/stop` | `POST /simulation/replay/reset`
Playback lifecycle controls for the dataset replay engine.

### `POST /simulation/pcap/upload`
Upload and parse an offline `.pcap` or `.pcapng` capture file (up to 50 MB).

---

## 6. Authentication & RBAC

### `POST /auth/register`
Register new analyst or admin account.

### `POST /auth/login`
Authenticate user with email and password. Returns JWT Bearer token and role. Accounts lock after 5 consecutive failed attempts.

### `POST /auth/verify-otp` | `POST /auth/resend-otp`
Expiring OTP verification (max 5 failed attempts before code invalidation).

### `GET /auth/me`
Retrieve profile of currently authenticated user.
