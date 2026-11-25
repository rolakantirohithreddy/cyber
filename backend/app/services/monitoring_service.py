"""
app/services/monitoring_service.py

Host network detection and monitoring mode orchestration for KRONOS.
Identifies whether a target IP is local to this host machine (enabling direct
packet capture without ARP redirect) vs a remote network device requiring ARP redirect.
"""

import logging
import socket
from typing import Any

logger = logging.getLogger("kronos.monitoring_service")


def get_host_local_ips() -> set[str]:
    """
    Enumerate all IPv4 addresses belonging to this host machine.
    Uses socket, psutil interface address enumeration, and Scapy routing table enumeration.
    """
    local_ips: set[str] = {"127.0.0.1", "localhost", "0.0.0.0"}
    try:
        hostname = socket.gethostname()
        local_ips.add(socket.gethostbyname(hostname))
        _, _, addrs = socket.gethostbyname_ex(hostname)
        for addr in addrs:
            if addr and isinstance(addr, str) and "." in addr:
                local_ips.add(addr.strip())
    except Exception as exc:
        logger.debug("socket hostname resolution failed: %s", exc)

    try:
        import psutil
        for iface_name, snics in psutil.net_if_addrs().items():
            for snic in snics:
                if snic.family == socket.AF_INET and snic.address:
                    addr = snic.address.strip()
                    if addr and "." in addr:
                        local_ips.add(addr)
    except Exception as exc:
        logger.debug("psutil net_if_addrs enumeration failed: %s", exc)

    try:
        from scapy.all import conf
        for r in conf.route.routes:
            if len(r) > 4 and r[4] and r[4] != "0.0.0.0":
                local_ips.add(r[4].strip())
    except Exception as exc:
        logger.debug("Scapy route table enumeration failed: %s", exc)

    return local_ips


def is_local_target(target_ip: str) -> bool:
    """Return True if target_ip matches any IP address of this host machine."""
    if not target_ip:
        return False
    clean = target_ip.strip().lower()
    return clean in {ip.lower() for ip in get_host_local_ips()}


def get_primary_interface() -> str | None:
    """
    Determine this host's primary active network interface.
    Uses conf.route.route('8.8.8.8')[0] as a reliable outbound interface check.
    """
    try:
        from scapy.all import conf
        route = conf.route.route("8.8.8.8")
        if route and route[0]:
            iface = route[0]
            return iface if isinstance(iface, str) else getattr(iface, "name", str(iface))
    except Exception as exc:
        logger.warning("Primary interface detection via route 8.8.8.8 failed: %s", exc)

    # Fallback to default route in routes table
    try:
        from scapy.all import conf
        for net, mask, gw, iface, out_ip, metric in conf.route.routes:
            if net == 0 and mask == 0 and out_ip and out_ip != "0.0.0.0":
                return iface if isinstance(iface, str) else getattr(iface, "name", str(iface))
    except Exception as exc:
        logger.warning("Fallback interface detection failed: %s", exc)

    return None


def get_host_lan_ip() -> str | None:
    """
    Return this host's primary outbound LAN IP address.
    """
    try:
        from scapy.all import conf
        route = conf.route.route("8.8.8.8")
        if route and len(route) > 1 and route[1] and route[1] != "0.0.0.0":
            return route[1]
    except Exception:
        pass

    try:
        hostname = socket.gethostname()
        ip = socket.gethostbyname(hostname)
        if ip and not ip.startswith("127."):
            return ip
    except Exception:
        pass

    return "127.0.0.1"


def get_loopback_interface() -> str | None:
    """Locate the OS/Npcap loopback capture interface if present (e.g. \\Device\\NPF_Loopback)."""
    try:
        from scapy.all import conf
        for iface in conf.ifaces.values():
            name = str(getattr(iface, "name", "") or "")
            desc = str(getattr(iface, "description", "") or "")
            ip = str(getattr(iface, "ip", "") or "")
            if ip == "127.0.0.1" or "loopback" in name.lower() or "loopback" in desc.lower():
                return name
    except Exception as exc:
        logger.debug("Loopback interface resolution failed: %s", exc)
    return None


def list_capture_interfaces() -> list[dict[str, Any]]:
    """Return real OS/Npcap network interfaces available for packet capture."""
    interfaces: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    psutil_addrs: dict[str, str] = {}
    psutil_up: dict[str, bool] = {}
    try:
        import psutil
        for if_name, snics in psutil.net_if_addrs().items():
            for snic in snics:
                if snic.family == socket.AF_INET and snic.address:
                    psutil_addrs[if_name] = snic.address
                    break
        for if_name, st in psutil.net_if_stats().items():
            psutil_up[if_name] = bool(st.isup)
    except Exception:
        pass

    try:
        from scapy.all import conf
        for iface in conf.ifaces.values():
            dev_name = str(getattr(iface, "name", "") or "")
            if not dev_name or dev_name in seen_names:
                continue
            seen_names.add(dev_name)
            desc = str(getattr(iface, "description", "") or dev_name)
            ip_val = str(getattr(iface, "ip", "") or "")
            if not ip_val or ip_val == "0.0.0.0":
                ip_val = psutil_addrs.get(desc) or psutil_addrs.get(dev_name) or ""
            is_loopback = ip_val == "127.0.0.1" or "loopback" in desc.lower() or "loopback" in dev_name.lower()
            is_up = psutil_up.get(desc, psutil_up.get(dev_name, bool(ip_val)))
            interfaces.append({
                "name": dev_name,
                "friendly_name": desc,
                "description": desc,
                "ip": ip_val or None,
                "ip_address": ip_val or None,
                "is_up": bool(is_up),
                "is_loopback": bool(is_loopback),
            })
    except Exception as exc:
        logger.warning("Scapy interface enumeration failed: %s", exc)

    if not interfaces and psutil_addrs:
        for if_name, ip_val in psutil_addrs.items():
            interfaces.append({
                "name": if_name,
                "friendly_name": if_name,
                "description": if_name,
                "ip": ip_val,
                "ip_address": ip_val,
                "is_up": psutil_up.get(if_name, True),
                "is_loopback": ip_val == "127.0.0.1" or "loopback" in if_name.lower(),
            })

    return interfaces
