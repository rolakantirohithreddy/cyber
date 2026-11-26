# Adapter operation inventory

Every operation below requires comparison with the existing backend. Names in this table are frontend identifiers. The shipped registry maps **zero HTTP endpoints and zero stream endpoints**. `src/api/schema.ts` is the runtime contract for the normalized workspace snapshot and session. `src/data/types.ts` defines the corresponding frontend types.

| Authentication mapping | Normalized input | Expected result |
| --- | --- | --- |
| session | none | null or user with id, name, email, role (analyst, developer or admin) and Boolean labEnabled |
| login | email, password, optional remember | Success, then an authenticated session refresh |
| logout | none | Confirmed session invalidation |
| register / resendOtp | email and password for register, email for resend | Acknowledgment, optionally retryAfterSeconds |
| verifyOtp | email, six-digit code string | Optional authenticated Boolean |
| forgotPassword | email | Generic acknowledgment |
| resetPassword | email, recovery code and password, or token and password | Success |

Map server error codes to OTP_EXPIRED, OTP_INVALID, DELIVERY_FAILED and RATE_LIMITED when applicable. The server owns delivery, expiry, throttling and verification. Never include codes or tokens in returned log events.

| Snapshot mappings | Required meaning |
| --- | --- |
| asOf | ISO timestamp with offset for the snapshot |
| devices / links | Identified inventory and configured/observed relationships by device ID. Unknown addresses may be null. Coordinates in the view model control layout. |
| traffic / flows / interfaces | Completed hourly benign and threat counts, observed flows with provenance, authorized interface inventory |
| incidents | Classification, stage outputs, risk, confidence, uncertainty, notes, timestamp, per-feature SHAP values and units, availability state, agent run records and retrieved knowledge IDs |
| agents / knowledge | Agent definitions with dependency IDs, retrieved entries with reference URLs and defensive context |
| recommendations | Incident ID, response category, reason, evidence, approval requirement, scope, status and notes |
| reports / logs / notices | Authorized report index, pre-redacted activity/response/audit records and read state |
| models / vitals | Documented dataset/features/model stages and measured runtime status. Evaluation, latency, CPU and RAM may be null. |

The view layer expects confidence on 0–1, normalized triage points on 0–100 and dates with explicit offsets. Never infer a missing score. If the backend has a different or undefined scale, convert only with verified semantics or map to null. SHAP values are signed contributions in the specified output space. Agent definitions and evidence come from the backend in connected mode.

| Action mappings | Input and confirmation |
| --- | --- |
| incidentNote / responseNote | {id, text}. Backend confirms, then the workspace reloads. |
| incidentStatus | {id, status}. Open, Investigating or Resolved. |
| responseAction | {id, action}. Approve, reject, execute or rollback in lowercase. The server checks authority, current state, scope, replay safety and rollback availability. |
| incidentPdf | {id}. Download an authorized application/pdf response. |
| markRead | {id}, or {id: 'all'}. Map to the backend's verified notification operation. |
| profile / preferences | {name}, or {noticeFilter, preferredInterface, assistantSuggestions}. Settings labels the local scope when no server binding exists. |
| chat | {message, incidentId?, history: [{role,content}]}. Return {answer, provider, references?: [{label,incidentId?,url?}]}. |
| pairBegin / pairStatus | Begin with {name} → {challengeId,instructions,expiresAt}. Poll with {challengeId} → {status,deviceId?}. A verified result includes deviceId. |
| monitorStatus / monitorControl | Read state or send {action,interfaceId}. Return {running,interfaceId}. |
| labStatus / labControl | Read state or send {action,scenario?}. Return a revisioned snapshot containing virtual, monitoring, test, approvedScenario and channels of pre-redacted process output. Exact shapes in src/lab/Developer.tsx. |
| replay | {action} with status, start or stop → {running,completed,total,records}. Each record carries time, source, observation and verdict. |
| pcap | FormData with the capture field → {summary,packets,flows,detections}. Backend authorizes and bounds processing. |

| Stream mapping | Accepted events |
| --- | --- |
| monitorStream | {type:'flow',flow:Flow} or {type:'state',running,interfaceId}. Flow IDs deduplicate observations. |
| labStream | Complete lab snapshots with monotonic revision. Each line has id, channel, timestamp, text and an optional prediction. |

Stream selection, path, authorization model, heartbeat, event name, supported actions, allowed scopes, error envelope and payload aliases remain unverified. Import the actual OpenAPI schema and stream examples before committing bindings.
