# KRONOS — Final API Integration Matrix

Complete endpoint mapping implemented in `frontend/src/api/client.ts`, `frontend/src/api/mappings.ts`, `frontend/src/api/normalizers.ts`, and `frontend/src/state.tsx`.

| Operation Key | HTTP / Stream | Backend Endpoint | Auth / Guard | Normalization / UI Mapping |
|---|---|---|---|---|
| `login` | `POST` | `/auth/login` | Public | Stores `access_token` in `'kronos:access-token'`, refreshes session & redirects `/app`. |
| `session` | `GET` | `/auth/me` + `/system/lab-availability` | Bearer JWT | Synthesizes deterministic `id`, maps `role` (`admin\|analyst\|developer\|viewer`), `labEnabled`, and `labAuthorized`. Skips request if no JWT present. |
| `logout` | Client action | Stateless JWT clear | Authenticated | Clears local JWT token (`setToken(null)`). |
| `register` | `POST` | `/auth/register` | Public | Sends `{ email, password, confirm_password, role: 'analyst', full_name? }`; returns cooldown & `delivery_note`; redirects `/verify-otp`. |
| `verifyOtp` | `POST` | `/auth/verify-otp` | Public | Sends `{ email, otp_code }`; guides verified user to `/login`. |
| `resendOtp` | `POST` | `/auth/resend-otp` | Public | Sends `{ email }`; surfaces 429 `Retry-After` cooldown & delivery note. |
| `forgotPassword` | `POST` | `/auth/forgot-password` | Public | Sends `{ email }`; navigates `/reset-password`. |
| `resetPassword` | `POST` | `/auth/reset-password` | Public | Sends `{ email, otp_code, new_password }`; navigates `/login`. |
| `changePassword` | `POST` | `/auth/change-password` | Bearer JWT | Settings Security tab: sends `{ current_password, new_password, confirm_password }`. |
| `profile` | `PATCH` | `/auth/me` | Bearer JWT | Settings Profile tab: updates `{ full_name }`. |
| `getPreferences` | `GET` | `/user/settings` | Bearer JWT | Hydrates `email_alerts_critical`, `risk_threshold`, `flow_window_seconds`. |
| `preferences` | `POST` | `/user/settings` | Bearer JWT | Persists notification & monitoring window settings cleanly. |
| `adminSettings` | `GET` | `/system/settings` | Admin Role | Reads global `lab_enabled` and `host_mitigation_enabled` policy. |
| `updateAdminSettings` | `PATCH` | `/system/settings` | Admin Role | Toggles `lab_enabled` and refreshes session visibility for Developer Tools. |
| `devices` | `GET` | `/devices/trusted` + async `/devices?refresh=false` | Bearer JWT | Non-blocking initial load via `/devices/trusted`, background cached LAN discovery (`45s` TTL) merges nodes without blocking render. |
| `remoteNodes` | `GET` | `/devices/remote/nodes` | Bearer JWT | Maps remote IoT collectors and endpoints into topology `devices` & `links`. |
| `pairBegin` | `POST` | `/devices/pairing/create` | Analyst/Admin | Sends `{ label, expected_ip? }`; maps `{ pairing_code, instructions, expiresAt }`. |
| `pairStatus` | `GET` | `/devices/pairing/status/{code}` | Bearer JWT | Maps `'paired'` -> `'verified'`, `'revoked'/'disconnected'` -> `'rejected'`, `'expired'`, `'pending'`. |
| `pairRevoke` | `POST` | `/devices/pairing/{code}/revoke` | Analyst/Admin | Revokes active pairing challenge. |
| `remoteMonitor` | `POST` | `/devices/remote/{target}/monitor` | Analyst/Admin | Toggles remote collector telemetry stream. |
| `remoteDisconnect` | `POST` | `/devices/remote/{target}/disconnect` | Analyst/Admin | Disconnects paired remote IoT node. |
| `incidents` | `GET` | `/incidents?limit=60` | Bearer JWT | Normalizes UTC ISO timestamps, risk (`0..100`), confidence (`0..1`), severity, status, summary & source. |
| `incidentDetail` | `GET` | `/incidents/{id}` | Bearer JWT | Pre-hydrates top 20 incidents & lazy-loads older incidents (`stage1/stage2`, `top_features` TreeSHAP, `mitigation_plan`, `notes`, `mitigation_actions`). |
| `incidentTraces` | `GET` | `/incidents/{id}/traces` | Bearer JWT | Maps 6 backend agents (`rag`, `evidence`, `risk`, `mitigation`, `validation`, `report`) & `'success'/'completed'/'fallback'` statuses. |
| `incidentNote` / `responseNote` | `POST` | `/incidents/{id}/notes` | Analyst/Admin | Appends investigator/response note and refreshes workspace. |
| `incidentStatus` | `PATCH` | `/incidents/{id}/status` | Analyst/Admin | Translates UI states (`Open` -> `Detected`, `Investigating`, `Resolved`) to backend lifecycle. |
| `responseAction` | `PATCH`/`POST` | `/incidents/{id}/status`, `/mitigate`, `/rollback` | Analyst/Admin | Approve -> `Approved`, Reject -> `Rejected`, Execute -> `POST /mitigate`, Rollback -> `POST /rollback`. |
| `incidentPdf` | `GET` | `/incidents/{id}/report` | Bearer JWT | Downloads binary `application/pdf` ReportLab incident dossier. |
| `sessionSummaryPdf` | `GET` | `/reports/session-summary?format=pdf` | Bearer JWT | Downloads executive session summary PDF from Reports archive. |
| `traffic` / `flows` | `GET` | `/traffic/timeline?minutes=30` | Bearer JWT | Aggregates 1-minute UTC benign vs threat buckets & recent observation flow rows. |
| `logs` | `GET` | `/system/logs?limit=150` | Bearer JWT | Maps audit/activity/response log categories & linked incident IDs. |
| `notices` | `GET` | `/notifications?limit=50` | Bearer JWT | Maps alert bell unread counts and deep links to `/app/incidents/:id`. |
| `markRead` | `PATCH` | `/notifications/{id}/read` or `/notifications/read-all` | Bearer JWT | Handles both single read and `'all'` -> `/notifications/read-all`. |
| `models` | `GET` | `/system/model-info` | Bearer JWT | Maps Stage 1 Binary Gate & Stage 2 33-Class XGBoost models across 39 CICIoT2023 features. |
| `knowledge` | `GET` | `/system/knowledge` | Bearer JWT | Loads all 41 MITRE ATT&CK / NIST / CISA mitigation guidance entries. |
| `vitals` | `GET` | `/system/vitals` | Bearer JWT | Maps CPU %, RAM %, SQLite status, ML load status, monitoring state & LLM readiness. |
| `interfaces` | `GET` | `/monitoring/interfaces` | Bearer JWT | Enumerates host Scapy network & loopback interfaces. |
| `monitorStatus` | `GET` | `/monitoring/status` | Bearer JWT | Tracks active interface, target IP, capture loop status & counters. |
| `monitorControl` | `POST` | `/monitoring/start` / `/monitoring/stop` | Analyst/Admin | Resolves target IP (`host_ip` or `127.0.0.1`) + interface ID cleanly. |
| `monitorLogs` | `GET` | `/monitoring/logs` | Bearer JWT | Retrieves live sniffer cycle logs. |
| `monitorStream` / `workspaceEvents` | `SSE` | `/events/stream?token=<jwt>` | Token query/header | Streams real-time `traffic_telemetry`, `system`, `heartbeat`, `incident_*`, `mitigation_*`, `pcap_analysis_complete` without CORS credentials mismatch. |
| `chat` | `POST` | `/assistant/chat` | Bearer JWT | Sends prompt, `conversation_id`, `history`, and `active_incident_id`; sanitizes fallback provider label. |
| `assistantStatus` | `GET` | `/assistant/provider/status` | Bearer JWT | Reports `Google Gemini` vs `Offline Grounded Engine`. |
| `assistantConversations` / `Conversation` / `Delete` | `GET`/`DELETE` | `/assistant/conversations*` | Bearer JWT | Syncs persistent SQLite assistant threads & deletion per user. |
| `labStatus` | `GET` | `/simulation/lab/session` + `logs` + `monitoring/status` | Lab Access | Hydrates single camera `iot-cam-01`, counters, scenarios, allowlisted `kronos-lab` commands & detections. |
| `labControl` | `POST` | `/simulation/lab/{camera\|tests}/*` | Lab Access | Executes camera start/stop/restart/traffic, loopback monitoring, and bounded security tests. |
| `labCamera` | `GET` | `/simulation/lab/camera/frame` | Lab Access | Renders live SVG telemetry frame safely via data URI `<img>`. |
| `labExec` | `POST` | `/simulation/lab/terminal/exec` | Lab Access | Runs allowlisted `kronos-lab ...` commands against the backend lab runner. |
| `labLogsClear` / `Download` | `POST`/`GET` | `/simulation/lab/logs/{clear\|download}` | Lab Access | Clears per-channel logs or exports UTC laboratory transcript. |
| `labStream` | `WS` | `/simulation/ws/lab?channel={device\|test}&token=<jwt>` | Lab Access + JWT | Real-time terminal WebSocket line streaming for camera & security test channels. |
| `replay` | `GET`/`POST` | `/simulation/replay/{status\|start\|pause\|resume\|stop\|reset}` | Lab Access | Streams CICIoT2023 test replay, accuracy %, and binary confusion matrix. |
| `pcap` | `POST` | `/simulation/pcap/upload` | Lab Access | Uploads `.pcap`/`.pcapng` (`<= 50 MiB`) using backend multipart field `file` & surfaces detected threats. |
