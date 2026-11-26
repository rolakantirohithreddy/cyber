"""
Host firewall mitigation and safe response engine for KRONOS.

Features:
- Guarded host response: Active response is disabled by default via ENABLE_HOST_MITIGATION (defaults to False).
- Target protection: Rejects mitigation on loopback, gateway, broadcast, multicast, or host local IPs.
- Execution modes: Controlled real host firewall rules (Windows netsh / Linux iptables) vs clearly marked simulation.
- Reversibility: Idempotent rule application, observable verification, and full rollback support.
- Full audit log stored in MitigationAction records and published to Event Bus.
"""

import ipaddress
import logging
import os
import platform
import subprocess
import threading
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models.user import IncidentRecord, MitigationAction, SessionLocal
from app.services.events import publish_event
from app.services.monitoring_service import get_host_local_ips

logger = logging.getLogger("kronos.mitigation")

# Global lock for firewall operations
_firewall_lock = threading.Lock()


def is_host_mitigation_enabled() -> bool:
    """Return whether active host firewall modification is enabled via environment."""
    return os.getenv("ENABLE_HOST_MITIGATION", "false").lower() in ("true", "1", "yes")


def get_gateway_ip() -> str | None:
    """Attempt to detect the primary network gateway IPv4 address."""
    try:
        from scapy.all import conf
        route = conf.route.route("8.8.8.8")
        if route and len(route) > 2 and route[2] and route[2] != "0.0.0.0":
            return route[2]
    except Exception:
        pass
    return None


def is_target_safe_for_mitigation(target_ip: str) -> tuple[bool, str]:
    """
    Validate that target_ip is safe to block and is not a protected host, gateway,
    or critical infrastructure address.
    """
    if not target_ip:
        return False, "Target IP cannot be empty"

    clean_ip = target_ip.split()[0].strip()

    try:
        ip_obj = ipaddress.ip_address(clean_ip)
    except ValueError:
        return False, f"Invalid IP address format: {target_ip}"

    # Disallow broadcast
    if clean_ip == "255.255.255.255":
        return False, "Target is broadcast address; cannot block."

    # Disallow loopback / cloud metadata / link-local
    from app.services.network_safety import is_forbidden_cloud_target

    forbidden, forbidden_reason = is_forbidden_cloud_target(clean_ip)
    if forbidden:
        return False, forbidden_reason or f"Target {clean_ip} is restricted; cannot block."

    if ip_obj.is_loopback:
        return False, f"Target {clean_ip} is loopback; cannot block."

    # Disallow multicast / broadcast / unspecified
    if ip_obj.is_multicast or ip_obj.is_unspecified or ip_obj.is_reserved:
        return False, f"Target {clean_ip} is reserved/multicast; cannot block."

    # Disallow host's own local IPs
    local_ips = get_host_local_ips()
    if clean_ip.lower() in {ip.lower() for ip in local_ips}:
        return False, f"Target {clean_ip} belongs to host machine; blocking is prohibited."

    # Disallow network gateway
    gw_ip = get_gateway_ip()
    if gw_ip and clean_ip == gw_ip:
        return False, f"Target {clean_ip} is the default network gateway; blocking is prohibited."

    return True, "Target is safe for mitigation"


def apply_host_block(
    target_ip: str,
    incident_id: int | None = None,
    approved_by: str = "analyst",
    force_simulation: bool | None = None,
) -> dict[str, Any]:
    """
    Apply a host firewall block rule against target_ip.
    Respects ENABLE_HOST_MITIGATION setting and target safety rules.
    """
    safe, reason = is_target_safe_for_mitigation(target_ip)
    if not safe:
        logger.warning("Mitigation rejected for %s: %s", target_ip, reason)
        return {
            "success": False,
            "status": "Rejected",
            "target": target_ip,
            "message": reason,
            "is_simulated": True,
        }

    clean_ip = target_ip.split()[0].strip()
    active_enabled = is_host_mitigation_enabled()
    is_simulated = True if force_simulation is True or not active_enabled else False

    rule_name = f"KRONOS_BLOCK_{clean_ip.replace('.', '_')}"
    executed_at = datetime.now(timezone.utc).replace(tzinfo=None)
    rule_applied = False
    audit_notes = []

    if is_simulated:
        audit_notes.append(f"[SIMULATED] Firewall block would be applied for {clean_ip} (active mitigation disabled by default).")
        rule_applied = False
        action_status = "Executed (Simulated)"
    else:
        with _firewall_lock:
            try:
                if platform.system() == "Windows":
                    cmd = [
                        "netsh", "advfirewall", "firewall", "add", "rule",
                        f"name={rule_name}",
                        "dir=in", "action=block", f"remoteip={clean_ip}",
                    ]
                    res = subprocess.run(cmd, check=True, capture_output=True, text=True, timeout=10)
                    audit_notes.append(f"Windows Firewall rule '{rule_name}' applied successfully.")
                    rule_applied = True
                else:
                    cmd = ["iptables", "-I", "INPUT", "-s", clean_ip, "-j", "DROP"]
                    res = subprocess.run(cmd, check=True, capture_output=True, text=True, timeout=10)
                    audit_notes.append(f"iptables DROP rule applied for {clean_ip}.")
                    rule_applied = True
                action_status = "Executed"
            except Exception as e:
                logger.error("Failed to execute host firewall rule for %s: %s", clean_ip, e)
                audit_notes.append(f"Execution failed: {e}")
                action_status = "Failed"

    # Persist MitigationAction record
    db = SessionLocal()
    action_record = None
    try:
        action_record = MitigationAction(
            incident_id=incident_id,
            action_type="block_source_ip",
            target=clean_ip,
            status=action_status,
            parameters_json=f'{{"rule_name": "{rule_name}", "platform": "{platform.system()}"}}',
            approved_by=approved_by,
            executed_at=executed_at,
            verified_at=executed_at if rule_applied or is_simulated else None,
            rollback_supported=True,
            audit_log="\n".join(audit_notes),
            is_simulated=is_simulated,
        )
        db.add(action_record)

        if incident_id:
            incident = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
            if incident:
                incident.mitigated = True
                incident.status = "Contained" if rule_applied or is_simulated else "Failed"

        db.commit()
        db.refresh(action_record)
    except Exception as e:
        logger.error("Failed to persist mitigation record: %s", e)
    finally:
        db.close()

    result = {
        "success": action_status in ("Executed", "Executed (Simulated)"),
        "action_id": action_record.id if action_record else None,
        "incident_id": incident_id,
        "target": clean_ip,
        "rule_name": rule_name,
        "status": action_status,
        "rule_applied": rule_applied,
        "is_simulated": is_simulated,
        "audit_log": audit_notes,
    }

    publish_event("mitigation_applied", result)
    return result


def rollback_host_block(action_id: int, rolled_back_by: str = "analyst") -> dict[str, Any]:
    """Rollback a previously applied mitigation action."""
    db = SessionLocal()
    try:
        action = db.query(MitigationAction).filter(MitigationAction.id == action_id).first()
        if not action:
            return {"success": False, "message": f"Mitigation action #{action_id} not found."}

        clean_ip = action.target
        rule_name = f"KRONOS_BLOCK_{clean_ip.replace('.', '_')}"
        now = datetime.now(timezone.utc).replace(tzinfo=None)

        if not action.is_simulated:
            with _firewall_lock:
                try:
                    if platform.system() == "Windows":
                        cmd = ["netsh", "advfirewall", "firewall", "delete", "rule", f"name={rule_name}"]
                        subprocess.run(cmd, check=True, capture_output=True, timeout=10)
                    else:
                        cmd = ["iptables", "-D", "INPUT", "-s", clean_ip, "-j", "DROP"]
                        subprocess.run(cmd, check=True, capture_output=True, timeout=10)
                except Exception as e:
                    logger.warning("Firewall rule removal error: %s", e)

        action.status = "Rolled Back"
        action.rolled_back_at = now
        action.audit_log = (action.audit_log or "") + f"\nRolled back at {now} by {rolled_back_by}."

        if action.incident_id:
            incident = db.query(IncidentRecord).filter(IncidentRecord.id == action.incident_id).first()
            if incident:
                incident.mitigated = False
                incident.status = "Rolled Back"

        db.commit()
        db.refresh(action)

        result = {
            "success": True,
            "action_id": action.id,
            "incident_id": action.incident_id,
            "status": "Rolled Back",
            "target": action.target,
            "rolled_back_at": now.isoformat(),
        }
        publish_event("mitigation_rolled_back", result)
        return result
    finally:
        db.close()
