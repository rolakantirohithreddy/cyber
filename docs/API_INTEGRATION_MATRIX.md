# KRONOS Frontend-to-Backend API Integration Matrix

This document maps all frontend features, views, and components to their backend REST endpoints and real-time SSE events.

---

## 1. Authentication & Session Management

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload | Response Schema | Error Handling / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **User Login** | `POST` | `/auth/login` | `{ email, password }` | `{ access_token, token_type, role, email }` | `401` Invalid credentials; `403` Account locked (15 min cooldown); `403` Unverified email |
| **Registration** | `POST` | `/auth/register` | `{ email, password, confirm_password, role }` | `{ message, email }` | `400` Passwords mismatch/short; `400` Email registered; `503` Email delivery failed (DEV mode fallback) |
| **OTP Verification** | `POST` | `/auth/verify-otp` | `{ email, otp_code }` | `{ message }` | `400` Invalid/expired OTP with remaining attempt counter (capped at 5 attempts) |
| **Resend OTP** | `POST` | `/auth/resend-otp` | `{ email }` | `{ message }` | `400` Invalid request; `503` Delivery failure |
| **Get Profile** | `GET` | `/auth/me` | Bearer Token in `Authorization` header | `{ id, email, role, is_verified, created_at }` | `401` Expired or invalid token; redirects to `/login` |
| **Password Reset (Request)** | `POST` | `/auth/forgot-password` | `{ email }` | `{ message }` | `400` User not found; generates OTP |
| **Password Reset (Submit)** | `POST` | `/auth/reset-password` | `{ email, otp_code, new_password }` | `{ message }` | `400` Invalid OTP or password too short |
| **Change Password** | `POST` | `/auth/change-password` | `{ current_password, new_password, confirm_password }` | `{ message }` | `400` Current password incorrect |

---

## 2. Real-Time Telemetry & Event Streaming

| Feature / UI Flow | Protocol | Endpoint / Channel | Headers / Params | Event Types Received | Reconnection / Isolation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Global Real-Time Bus** | SSE | `GET /events/stream` | `Last-Event-ID` header or `?last_event_id=N` | `incident`, `traffic`, `mitigation`, `system` | Replays missed events from ring buffer (200 limit); heartbeat every 15s |
| **Recent Events Cache** | HTTP `GET` | `/events/recent` | `?limit=50&after_id=N` | JSON array of `{ id, event_type, data, timestamp }` | Catch-up on initial dashboard load |
| **AI Assistant Stream** | SSE | `GET /assistant/chat/stream` | `?message=...&incident_id=...` | Stream of text chunks | Terminates on connection close; fallback to `POST /assistant/chat` |

---

## 3. Operations & Threat Management

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload / Params | Response Schema | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Command Center Stats** | HTTP `GET` | `/health/ready` | None | `{ status, ml_engine, capture_driver, database, detection_pipeline, system_resources }` | Real-time system vitals & queue load |
| **Traffic Timeline** | HTTP `GET` | `/traffic/timeline` | `?minutes=15` (1 to 1440) | `{ window_minutes, sample_count, incident_count, samples: [...], incidents: [...] }` | Time-series packet_rate, risk_score & correlated incidents |
| **Traffic Analytics** | HTTP `GET` | `/traffic/analytics` | None | `{ total_samples, total_incidents, severity_counts, top_attack_types, avg_pipeline_latency_ms }` | High-level metrics for dashboard cards |
| **Incidents List** | HTTP `GET` | `/incidents` | `?source=...&status=...&limit=50` | `[ { id, request_id, timestamp, source_ip, attack_type, risk_label, risk_score, confidence, mitigated, status, run_id } ]` | Paginated incident feed |
| **Incident Details** | HTTP `GET` | `/incidents/{id}` | Path param `id` | Full incident model: prediction, Stage 1/2 probs, uncertainty, top SHAP features, context, mitigation plan | Populates 3-region investigation view |
| **Agent Execution Traces** | HTTP `GET` | `/incidents/{id}/traces` | Path param `id` | `[ { id, agent_name, status, latency_ms, output_summary } ]` | Multi-agent execution details |
| **Download PDF Report** | HTTP `GET` | `/incidents/{id}/report` | Path param `id` | `application/pdf` binary stream | Triggers native browser PDF download |
| **Executive Summary PDF** | HTTP `GET` | `/reports/session-summary` | `?format=pdf` | `application/pdf` binary stream | Session summary report download |
| **Manual Predict** | HTTP `POST` | `/predict` | 39 features dictionary | `{ prediction, attack_category, attack_subtype, stage1_attack_probability, stage2_conditional_probability, confidence, top_features, ... }` | Fast-path ML classification ($<35$ ms) |
| **Manual Test Pipeline** | HTTP `POST` | `/incident` or `/testing/run` | 39 features or `{ preset_name: "DDoS-SYN_Flood" }` | Full multi-agent incident analysis | Complete pipeline execution |
| **Testing Presets** | HTTP `GET` | `/testing/presets` | None | `{ "DDoS-SYN_Flood": {...}, "Benign_Baseline": {...}, ... }` | 8 preset attack and baseline flow vectors |

---

## 4. Device Management & Topology

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload / Params | Response Schema | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Device Discovery** | HTTP `GET` | `/devices` | `?refresh=false` (or `true` to force ARP scan) | `[ { ip, mac, vendor, device_type, confidence, matched_signals, hostname, is_gateway, is_pinned } ]` | Merged discovered & pinned devices; cached 30s |
| **Pin / Trust Device** | HTTP `POST` | `/devices/pin` | `{ ip, mac, device_type, nickname }` | `{ status: "pinned", device: {...} }` | Overrides dynamic detection with user confirmation |
| **Unpin Device** | HTTP `DELETE` | `/devices/pin/{mac_or_ip}` | Path param `mac_or_ip` | `{ status: "unpinned" }` | Removes device from pinned registry |

---

## 5. Live Network Monitoring

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload / Params | Response Schema | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Start Monitoring** | HTTP `POST` | `/monitoring/start` | `{ target_ip, gateway_ip }` | `{ status: "started", target_ip, mode, iface }` | Local passive or ARP redirect capture |
| **Stop Monitoring** | HTTP `POST` | `/monitoring/stop` | `{ target_ip }` (optional) | `{ status: "stopped", target_ip }` | Gracefully closes Scapy capture loop |
| **Monitoring Status** | HTTP `GET` | `/monitoring/status` | None | `{ active, target_ip, mode, iface, packets_last_window, last_cycle_at }` | Polled or SSE synced |
| **Interface Selector** | HTTP `GET` | `/monitoring/interfaces` | None | `[ { name, description, ip } ]` | Physical/virtual adapter list |
| **Live Capture Logs** | HTTP `GET` | `/monitoring/logs` | None | `[ { timestamp, level, message } ]` (max 200) | Live event terminal output |

---

## 6. Response & Guarded Mitigation

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload | Response Schema | Security / Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Apply Mitigation** | HTTP `POST` | `/incidents/{id}/mitigate` | `{ approved_by, force_simulation }` | `{ status: "mitigated", incident_id, source_ip, firewall_rule_applied, message }` | Requires `analyst` or `admin` role. Rejects loopback & gateway IPs. |
| **Rollback Mitigation** | HTTP `POST` | `/incidents/{id}/rollback` | None | `{ status: "rolled_back", incident_id, source_ip, message }` | Removes OS firewall netsh/iptables rule |

---

## 7. AI SOC Assistant

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload | Response Schema | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Ask Assistant (Sync)** | HTTP `POST` | `/assistant/chat` | `{ message, conversation_id, history, context }` | `{ response, provider, conversation_id, sources, latency_ms }` | Provider: `offline_fallback` or `gemini` |
| **Ask Assistant (Stream)**| SSE `GET` | `/assistant/chat/stream` | `?message=...&incident_id=...` | Stream chunks | Token-by-token streaming |
| **List Conversations** | HTTP `GET` | `/assistant/conversations` | None | `[ { id, title, created_at, updated_at, message_count } ]` | Chat history sidebar |
| **Create Conversation** | HTTP `POST` | `/assistant/conversations` | None | `{ id, title, created_at }` | Initializes conversation session |
| **Delete Conversation** | HTTP `DELETE` | `/assistant/conversations/{id}` | Path param `id` | `{ status: "deleted" }` | Drops conversation & messages |

---

## 8. Virtual IoT Laboratory & Simulation

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload | Response Schema | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **List Virtual Devices** | HTTP `GET` | `/simulation/lab/devices` | None | `[ { id: "cam-01", name: "Security Camera", ip: "192.168.1.101", ... } ]` | Simulated camera, sensor, smart plug |
| **Start Lab Traffic** | HTTP `POST` | `/simulation/lab/start` | None | `{ status: "started", message: "..." }` | Initiates benign telemetry loop |
| **Stop Lab Traffic** | HTTP `POST` | `/simulation/lab/stop` | None | `{ status: "stopped", message: "..." }` | Halts benign traffic |
| **Inject Attack** | HTTP `POST` | `/simulation/lab/attack` | `{ target_device_id, attack_type }` | Full incident result with prediction, risk, incident_id | Triggers real ML detection on simulated device |
| **Camera Snapshot** | HTTP `GET` | `/simulation/lab/camera/shot.jpg` | None | `image/jpeg` binary stream | Live mock JPEG snapshot |
| **Smart Plug State** | HTTP `POST` | `/simulation/lab/plug/state` | `{ state: "ON" | "OFF" }` | `{ state: "ON", power_watts: 45.2 }` | Toggles relay & power draw |
| **Sensor Telemetry** | HTTP `GET` | `/simulation/lab/sensor/telemetry` | None | `{ temperature_c: 24.5, humidity_pct: 48.2 }` | Instant sensor readout |
| **Dataset Replay Start** | HTTP `POST` | `/simulation/replay/start` | `{ speed_multiplier: 5.0 }` | `{ status: "started", speed: 5.0 }` | Streams authentic CICIoT2023 evaluation data |
| **Dataset Replay Status** | HTTP `GET` | `/simulation/replay/status` | None | `{ status, total_samples, processed_samples, detected_attacks, accuracy_percent, confusion_matrix: {...} }` | Live accuracy & confusion metrics |
| **Dataset Replay Control** | HTTP `POST` | `/simulation/replay/{action}` | Action: `pause`, `resume`, `stop`, `reset` | `{ status: action, ... }` | Replay lifecycle control |
| **PCAP Upload** | HTTP `POST` | `/simulation/pcap/upload` | `multipart/form-data` with `file: ...` | `{ filename, file_size_bytes, packets_analyzed, flows_extracted, incidents_created: [...] }` | Offline PCAP/PCAPNG analysis |

---

## 9. Model Intelligence & System Diagnostics

| Feature / UI Flow | HTTP Method | Endpoint | Request Payload | Response Schema | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Model Information** | HTTP `GET` | `/system/model-info` | None | `{ model_version, n_features, stage1_hyperparams, stage2_hyperparams, attack_classes: [...], architecture: "..." }` | Deployed XGBoost specs |
| **System Diagnostics** | HTTP `GET` | `/health/ready` | None | Deep health check (ML, capture, DB, workers, RAM, disk) | Full diagnostic telemetry |
| **User Settings** | HTTP `GET` / `POST` | `/user/settings` | `{ email_alerts_critical, flow_window_seconds, risk_threshold }` | Updated settings | User preferences |
| **Global Settings** | HTTP `GET` | `/system/settings` | None | Admin-only system configs | Host mitigation status & timeouts |
