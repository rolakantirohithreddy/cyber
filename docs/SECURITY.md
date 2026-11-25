# KRONOS Security, Authorization, and Hardening Guide

## 1. Threat Model & Safeguards

KRONOS is designed to operate within authorized security operations networks. Potentially disruptive features are safeguarded by default:

```mermaid
flowchart TD
    subgraph Safeguards ["Security Safeguards"]
        A["Active Host Mitigation: DISABLED BY DEFAULT (Simulation Mode)"]
        B["Target Allowlist / Denylist (Loopback, Gateway, Broadcast Protection)"]
        C["Role-Based Access Control: Admin / Analyst / Viewer"]
        D["Account Lockout: 5 Failed Attempts -> 15 min Cooldown"]
        E["OTP Attempt Limits: Max 5 Attempts per Code"]
        F["Prompt Injection Neutralization"]
    end
```

---

## 2. Guarded Host Mitigation Policy

- **Default State**: `ENABLE_HOST_MITIGATION=false`. When disabled, all mitigation requests are executed in **Simulation Mode** and recorded as `Executed (Simulated)` in `mitigation_actions` with full audit logs.
- **Controlled Activation**: Active host firewall modifications (`netsh advfirewall` on Windows or `iptables` on Linux) require:
  1. `ENABLE_HOST_MITIGATION=true` set in the environment.
  2. Administrative privileges on the operating system host.
  3. Non-protected target verification.
- **Safety Denylist**:
  - `127.0.0.1` and `localhost`: **Prohibited**
  - Host LAN IPs (`get_host_local_ips()`): **Prohibited**
  - Default Network Gateway IP: **Prohibited**
  - Broadcast (`255.255.255.255`) and Multicast (`224.0.0.0/4`): **Prohibited**
- **Reversibility**: Every firewall rule applied by KRONOS uses a standardized prefix (`KRONOS_BLOCK_<ip>`) and can be immediately rolled back via `POST /incidents/{id}/rollback`.

---

## 3. Role-Based Access Control (RBAC)

KRONOS defines three distinct analyst roles:

| Role | Permissions | Access Scope |
|---|---|---|
| `admin` | Full System Administration | All endpoints + Global system settings, user management, and rule configuration |
| `analyst` | Incident Investigation & Mitigation | View telemetry, trigger simulated/lab attacks, approve mitigations, roll back rules, pin devices |
| `viewer` | Read-Only Monitoring | View dashboard, stream events, inspect incident reports, chat with assistant |

Role enforcement is handled via the `require_role(min_role)` dependency:
```python
@router.post("/incidents/{incident_id}/mitigate")
def apply_mitigation(
    incident_id: int,
    current_user: User = Depends(require_role("analyst")),
    ...
):
```

---

## 4. Brute-Force & Credential Protections

- **Password Hashing**: Bcrypt with salted rounds via `passlib[bcrypt]`.
- **Account Lockout**:
  - Tracks `failed_login_attempts` in SQLite.
  - After **5 consecutive failed password attempts**, the account is locked for **15 minutes** (`locked_until`).
  - Subsequent login attempts during the lockout return HTTP 403 Forbidden.
- **OTP Protection**:
  - One-time verification codes expire after **10 minutes**.
  - Tracks `otp_attempts` per user.
  - If a user enters an incorrect OTP **5 times**, the code is invalidated, requiring a fresh OTP request.

---

## 5. AI Assistant Prompt Injection Defenses

The KRONOS AI SOC Assistant implements input sanitization before assembling model prompts:
1. Regex neutralization for common jailbreak markers:
   - `Ignore all previous instructions`
   - `<|im_start|>` / `<|im_end|>`
   - `system:` override commands
2. Grounded-only answering: Assistant instructions strictly bind answers to actual telemetry and MITRE ATT&CK entries from the local database, rejecting fabricated events.
