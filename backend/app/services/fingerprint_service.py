"""
fingerprint_service.py — Multi-signal device fingerprinting for KRONOS.

Combines MAC vendor lookup, port-based service fingerprinting, mDNS/Bonjour
discovery, and SSDP/UPnP discovery to classify network devices accurately.
"""

import asyncio
import logging
import os
import re
import socket
import struct
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

logger = logging.getLogger("kronos.fingerprint")

# ── MAC Vendor Lookup ────────────────────────────────────────────────────────
try:
    from mac_vendor_lookup import MacLookup, BaseMacLookup
    _mac_lookup = MacLookup()
    # Load vendor database locally from cache without blocking network calls
    vendors_file = _mac_lookup.find_vendors_list()
    if vendors_file and os.path.exists(vendors_file):
        with open(vendors_file, "rb") as f:
            _mac_lookup.async_lookup.prefixes = {}
            for line in f.read().splitlines():
                if b":" in line:
                    prefix, vendor = line.split(b":", 1)
                    _mac_lookup.async_lookup.prefixes[prefix] = vendor
            logger.info("Loaded %d MAC vendor prefixes from %s", len(_mac_lookup.async_lookup.prefixes), vendors_file)
except ImportError:
    _mac_lookup = None
    logger.warning("mac-vendor-lookup not installed; vendor resolution disabled")
except Exception as exc:
    _mac_lookup = None
    logger.warning("Could not load MAC vendor cache: %s", exc)

# ── mDNS / Zeroconf ─────────────────────────────────────────────────────────
try:
    from zeroconf import Zeroconf, ServiceBrowser, ServiceListener
    _HAS_ZEROCONF = True
except ImportError:
    _HAS_ZEROCONF = False
    logger.warning("zeroconf not installed; mDNS discovery disabled")


def resolve_mac_vendor(mac: str) -> str | None:
    """Resolve a MAC address to its manufacturer/vendor name (thread-safe)."""
    if not _mac_lookup or not mac:
        return None
    try:
        clean = _mac_lookup.async_lookup.sanitise(mac)
        if isinstance(clean, str):
            clean = clean.encode("utf8")
        prefixes = _mac_lookup.async_lookup.prefixes
        if prefixes and clean[:6] in prefixes:
            return prefixes[clean[:6]].decode("utf8")
        return None
    except Exception:
        return None


# Known vendor -> device-type-hint mapping
# These are partial, case-insensitive matches against the vendor string.
IOT_CHIPSET_VENDORS = [
    "espressif", "tuya", "shenzhen bilian", "shanghai belling",
    "telink", "realtek" , "mediatek", "hi-flying", "longsys",
    "hangzhou silan", "actions semiconductor",
]
ROUTER_VENDORS = [
    "tp-link", "netgear", "asus", "d-link", "linksys", "ubiquiti",
    "mikrotik", "huawei", "cisco", "arris", "zte", "belkin",
    "synology", "juniper", "buffalo", "technicolor",
]
CONSUMER_VENDORS = [
    "apple", "samsung", "google", "oneplus", "xiaomi", "oppo",
    "vivo", "motorola", "lg electronics", "sony", "microsoft",
    "dell", "lenovo", "hewlett packard", "hp inc", "intel",
    "acer", "asus",  # ASUS can be both router and laptop
]
PRINTER_VENDORS = [
    "brother", "canon", "epson", "xerox", "ricoh", "kyocera",
    "konica minolta", "lexmark",
]
CAMERA_VENDORS = [
    "hikvision", "dahua", "reolink", "amcrest", "axis communications",
    "hanwha", "vivotek", "foscam", "wyze",
]


def _vendor_category(vendor: str | None) -> str | None:
    """Categorize a vendor string into a device-type hint."""
    if not vendor:
        return None
    v = vendor.lower()
    for pattern in CAMERA_VENDORS:
        if pattern in v:
            return "camera_vendor"
    for pattern in PRINTER_VENDORS:
        if pattern in v:
            return "printer_vendor"
    for pattern in ROUTER_VENDORS:
        if pattern in v:
            return "router_vendor"
    for pattern in IOT_CHIPSET_VENDORS:
        if pattern in v:
            return "iot_chipset_vendor"
    for pattern in CONSUMER_VENDORS:
        if pattern in v:
            return "consumer_vendor"
    return None


# ═══════════════════════════════════════════════════════════════════════════════
# 2. PORT-BASED SERVICE FINGERPRINTING
# ═══════════════════════════════════════════════════════════════════════════════

# Ports to probe and what they indicate
FINGERPRINT_PORTS = {
    80: "http",
    8080: "http_alt",
    443: "https",
    554: "rtsp",       # strong camera signal
    23: "telnet",      # classic IoT signal
    9100: "raw_print", # strong printer signal
    1900: "upnp",      # UPnP/SSDP
}

# HTTP response body/header patterns that identify device types
_HTTP_CAMERA_PATTERNS = [
    r"IP Webcam",
    r"ipcam",
    r"webcam",
    r"camera",
    r"IPCAM",
    r"hikvision",
    r"dahua",
    r"reolink",
    r"amcrest",
    r"video\.mjpg",
    r"snapshot\.cgi",
]
_HTTP_ROUTER_PATTERNS = [
    r"router",
    r"gateway",
    r"admin.*panel",
    r"tp-link",
    r"netgear",
    r"DD-WRT",
    r"OpenWrt",
    r"ASUS.*Router",
    r"Linksys",
]
_HTTP_PRINTER_PATTERNS = [
    r"printer",
    r"HP LaserJet",
    r"Brother",
    r"EPSON",
    r"Canon.*PIXMA",
    r"Xerox",
    r"CUPS",
]


def _probe_port(ip: str, port: int, timeout: float = 2.5) -> dict[str, Any] | None:
    """Try to connect to ip:port with 2.5s timeout. If it's an HTTP port, grab the response body.
    For HTTP/RTSP ports (80, 8080, 443, 554), performs 1 retry on timeout/error before giving up."""
    max_retries = 2 if port in (80, 8080, 443, 554) else 1
    for attempt in range(max_retries):
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.settimeout(timeout)
            result = sock.connect_ex((ip, port))
            if result != 0:
                sock.close()
                if attempt < max_retries - 1:
                    time.sleep(0.15)
                    continue
                return None

            port_label = FINGERPRINT_PORTS.get(port, str(port))
            info: dict[str, Any] = {"port": port, "label": port_label, "open": True}

            # For HTTP ports, try to grab the response
            if port in (80, 8080, 443):
                try:
                    request = f"GET / HTTP/1.0\r\nHost: {ip}\r\nConnection: close\r\n\r\n"
                    if port == 443:
                        import ssl
                        ctx = ssl.create_default_context()
                        ctx.check_hostname = False
                        ctx.verify_mode = ssl.CERT_NONE
                        sock = ctx.wrap_socket(sock, server_hostname=ip)
                    sock.sendall(request.encode())
                    response = b""
                    while True:
                        chunk = sock.recv(4096)
                        if not chunk:
                            break
                        response += chunk
                        if len(response) > 16384:  # limit response size
                            break
                    body = response.decode("utf-8", errors="replace")
                    info["http_body"] = body[:8192]  # keep first 8K for matching

                    # Check for camera patterns
                    for pattern in _HTTP_CAMERA_PATTERNS:
                        if re.search(pattern, body, re.IGNORECASE):
                            info["http_match"] = "camera"
                            info["matched_pattern"] = pattern
                            break
                    # Check for router patterns
                    if "http_match" not in info:
                        for pattern in _HTTP_ROUTER_PATTERNS:
                            if re.search(pattern, body, re.IGNORECASE):
                                info["http_match"] = "router"
                                info["matched_pattern"] = pattern
                                break
                    # Check for printer patterns
                    if "http_match" not in info:
                        for pattern in _HTTP_PRINTER_PATTERNS:
                            if re.search(pattern, body, re.IGNORECASE):
                                info["http_match"] = "printer"
                                info["matched_pattern"] = pattern
                                break
                except Exception:
                    pass

            sock.close()
            return info
        except Exception:
            if attempt < max_retries - 1:
                time.sleep(0.15)
                continue
            return None
    return None


def scan_ports(ip: str) -> list[dict[str, Any]]:
    """Scan FINGERPRINT_PORTS concurrently for the given IP. Returns list of open port info dicts."""
    results = []
    with ThreadPoolExecutor(max_workers=len(FINGERPRINT_PORTS)) as executor:
        futures = {executor.submit(_probe_port, ip, port): port for port in FINGERPRINT_PORTS}
        for future in as_completed(futures):
            info = future.result()
            if info:
                results.append(info)
    return results


# ═══════════════════════════════════════════════════════════════════════════════
# 3. mDNS / BONJOUR DISCOVERY
# ═══════════════════════════════════════════════════════════════════════════════

# Service types to browse and what they imply
MDNS_SERVICE_TYPES = {
    "_http._tcp.local.": "http_service",
    "_googlecast._tcp.local.": "google_cast",        # Chromecast / smart TV
    "_airplay._tcp.local.": "airplay",               # Apple TV / AirPlay
    "_ipp._tcp.local.": "ipp_printer",               # IPP printer
    "_hap._tcp.local.": "homekit",                    # HomeKit accessory
    "_spotify-connect._tcp.local.": "spotify_connect",# Spotify Connect device
    "_raop._tcp.local.": "airplay_audio",            # AirPlay audio
}


class _MDNSCollector:
    """Collects mDNS service discoveries into a dict keyed by IP."""

    def __init__(self):
        self.services: dict[str, list[str]] = {}  # ip -> [service_type, ...]
        self.names: dict[str, str] = {}           # ip -> friendly name
        self._lock = threading.Lock()

    def add_service(self, zc, type_: str, name: str) -> None:
        try:
            info = zc.get_service_info(type_, name)
            if info and info.addresses:
                for addr_bytes in info.addresses:
                    ip = socket.inet_ntoa(addr_bytes)
                    with self._lock:
                        self.services.setdefault(ip, []).append(type_)
                        if info.server:
                            self.names[ip] = info.server.rstrip(".")
        except Exception:
            pass

    def remove_service(self, zc, type_: str, name: str) -> None:
        pass  # not needed for our one-shot scan

    def update_service(self, zc, type_: str, name: str) -> None:
        self.add_service(zc, type_, name)  # treat update like add


def discover_mdns(browse_seconds: float = 2.5) -> dict[str, dict[str, Any]]:
    """Browse mDNS service types and return {ip: {services: [...], name: str}}."""
    if not _HAS_ZEROCONF:
        return {}

    collector = _MDNSCollector()
    zc = None
    browsers = []
    try:
        zc = Zeroconf()
        for stype in MDNS_SERVICE_TYPES:
            browsers.append(ServiceBrowser(zc, stype, collector))
        time.sleep(browse_seconds)
    except Exception as e:
        logger.warning("mDNS discovery error: %s", e)
    finally:
        if zc:
            try:
                zc.close()
            except Exception:
                pass

    result = {}
    for ip, svcs in collector.services.items():
        result[ip] = {
            "services": list(set(svcs)),
            "name": collector.names.get(ip),
        }
    return result


# ═══════════════════════════════════════════════════════════════════════════════
# 4. SSDP / UPnP DISCOVERY
# ═══════════════════════════════════════════════════════════════════════════════

SSDP_MULTICAST = ("239.255.255.250", 1900)
SSDP_REQUEST = (
    "M-SEARCH * HTTP/1.1\r\n"
    "HOST: 239.255.255.250:1900\r\n"
    'MAN: "ssdp:discover"\r\n'
    "MX: 2\r\n"
    "ST: ssdp:all\r\n"
    "\r\n"
)


def discover_ssdp(timeout: float = 2.0) -> dict[str, dict[str, Any]]:
    """Send SSDP M-SEARCH and parse responses. Returns {ip: {usn, server, st}}."""
    results: dict[str, dict[str, Any]] = {}
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
        sock.settimeout(timeout)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)

        # Send M-SEARCH
        sock.sendto(SSDP_REQUEST.encode(), SSDP_MULTICAST)

        end_time = time.time() + timeout
        while time.time() < end_time:
            try:
                data, addr = sock.recvfrom(4096)
                ip = addr[0]
                text = data.decode("utf-8", errors="replace")

                headers: dict[str, str] = {}
                for line in text.split("\r\n"):
                    if ":" in line:
                        key, _, val = line.partition(":")
                        headers[key.strip().upper()] = val.strip()

                entry = results.setdefault(ip, {"usn": [], "server": [], "st": []})
                usn = headers.get("USN", "")
                server = headers.get("SERVER", "")
                st = headers.get("ST", "")
                if usn and usn not in entry["usn"]:
                    entry["usn"].append(usn)
                if server and server not in entry["server"]:
                    entry["server"].append(server)
                if st and st not in entry["st"]:
                    entry["st"].append(st)
            except socket.timeout:
                break
            except Exception:
                continue
        sock.close()
    except Exception as e:
        logger.warning("SSDP discovery error: %s", e)

    return results


# ═══════════════════════════════════════════════════════════════════════════════
# 5. DEVICE CLASSIFICATION
# ═══════════════════════════════════════════════════════════════════════════════

def classify_device(signals: dict[str, Any]) -> dict[str, Any]:
    """
    Takes combined signals for one device and returns:
    {"device_type": "...", "confidence": "high"|"medium"|"low", "matched_signals": [...]}

    Signals dict may contain:
    - vendor: str | None
    - vendor_category: str | None
    - open_ports: list[int]
    - http_match: str | None  ("camera", "router", "printer")
    - rtsp_open: bool
    - telnet_open: bool
    - raw_print_open: bool  (port 9100)
    - mdns_services: list[str]
    - ssdp_server: list[str]
    - ssdp_usn: list[str]
    - is_gateway: bool
    """
    matched: list[str] = []
    device_type = "Unknown Device"
    confidence = "low"

    vendor = signals.get("vendor")
    vendor_cat = signals.get("vendor_category")
    http_match = signals.get("http_match")
    rtsp_open = signals.get("rtsp_open", False)
    telnet_open = signals.get("telnet_open", False)
    raw_print = signals.get("raw_print_open", False)
    mdns_services = signals.get("mdns_services", [])
    ssdp_servers = signals.get("ssdp_server", [])
    ssdp_usns = signals.get("ssdp_usn", [])
    is_gateway = signals.get("is_gateway", False)
    open_ports = signals.get("open_ports", [])

    # ── Priority 1: IoT Camera ───────────────────────────────────────────
    if rtsp_open:
        matched.append("RTSP port 554 open")
        device_type = "IoT Camera"
        confidence = "high"
    if http_match == "camera":
        matched.append(f"HTTP body matches camera pattern")
        device_type = "IoT Camera"
        confidence = "high"
    if vendor_cat == "camera_vendor":
        matched.append(f"Vendor '{vendor}' is a known camera manufacturer")
        if device_type != "IoT Camera":
            device_type = "IoT Camera"
            confidence = "high"

    if device_type == "IoT Camera":
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    # ── Priority 2: Smart TV / Media Device ──────────────────────────────
    cast_services = ["_googlecast._tcp.local.", "_airplay._tcp.local.",
                     "_spotify-connect._tcp.local.", "_raop._tcp.local."]
    for svc in cast_services:
        if svc in mdns_services:
            matched.append(f"mDNS service: {svc}")
    # Also check SSDP for media device hints
    ssdp_combined = " ".join(ssdp_servers + ssdp_usns).lower()
    for kw in ["chromecast", "roku", "fire tv", "android tv", "samsung", "lg webos",
               "sony bravia", "vizio", "plex", "media"]:
        if kw in ssdp_combined:
            matched.append(f"SSDP mentions '{kw}'")

    if any(svc in mdns_services for svc in cast_services) or \
       any(kw in ssdp_combined for kw in ["chromecast", "roku", "fire tv", "android tv"]):
        device_type = "Smart TV / Media Device"
        confidence = "high"
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    # ── Priority 3: Printer ──────────────────────────────────────────────
    if "_ipp._tcp.local." in mdns_services:
        matched.append("mDNS IPP printer service")
        device_type = "Printer"
        confidence = "high"
    if raw_print:
        matched.append("Port 9100 (raw print) open")
        device_type = "Printer"
        confidence = "high"
    if http_match == "printer":
        matched.append("HTTP body matches printer pattern")
        device_type = "Printer"
        confidence = "high"
    if vendor_cat == "printer_vendor":
        matched.append(f"Vendor '{vendor}' is a known printer manufacturer")
        if device_type != "Printer":
            device_type = "Printer"
            confidence = "medium"

    if device_type == "Printer":
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    # ── Priority 4: Router / Gateway ─────────────────────────────────────
    if is_gateway:
        matched.append("IP matches detected default gateway")
        device_type = "Router / Gateway"
        confidence = "high"
        if vendor:
            matched.append(f"Vendor: {vendor}")
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    if vendor_cat == "router_vendor" and http_match == "router":
        matched.append(f"Vendor '{vendor}' is a known router manufacturer")
        matched.append("HTTP body matches router admin panel")
        device_type = "Router / Gateway"
        confidence = "high"
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    if vendor_cat == "router_vendor":
        matched.append(f"Vendor '{vendor}' is a known router/network brand")
        device_type = "Router / Gateway"
        confidence = "medium"
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    # ── Priority 5: Smartphone / Computer ────────────────────────────────
    if vendor_cat == "consumer_vendor":
        matched.append(f"Vendor '{vendor}' is a consumer electronics brand")
        # With no IoT-specific ports open, likely a phone or computer
        # Note: cannot perfectly distinguish phone vs laptop from network signals alone
        device_type = "Smartphone / Computer"
        confidence = "medium"
        if not open_ports or open_ports == [443]:  # minimal footprint = likely phone
            matched.append("Minimal open ports suggest mobile device")
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    # ── Priority 6: HomeKit / Generic IoT ────────────────────────────────
    if "_hap._tcp.local." in mdns_services:
        matched.append("mDNS HomeKit accessory service")
        device_type = "Unknown IoT Device"
        confidence = "medium"
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    if vendor_cat == "iot_chipset_vendor":
        matched.append(f"Vendor '{vendor}' is a known IoT chipset maker")
        device_type = "Unknown IoT Device"
        confidence = "medium"
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    if telnet_open:
        matched.append("Telnet port 23 open (classic IoT signal)")
        device_type = "Unknown IoT Device"
        confidence = "low"
        return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}

    # ── Fallback ─────────────────────────────────────────────────────────
    if vendor:
        matched.append(f"Vendor: {vendor} (no specific device type matched)")
    if not matched:
        matched.append("No identifying signals found")

    return {"device_type": device_type, "confidence": confidence, "matched_signals": matched}


# ═══════════════════════════════════════════════════════════════════════════════
# 6. ORCHESTRATOR: fingerprint_device() and fingerprint_all()
# ═══════════════════════════════════════════════════════════════════════════════

_classification_cache: dict[str, dict[str, Any]] = {}
_CLASSIFICATION_CACHE_TTL: float = 300.0  # 5 minutes


def clear_classification_cache() -> None:
    """Clear in-memory 5-minute classification cache (for testing/maintenance)."""
    global _classification_cache
    _classification_cache.clear()


def fingerprint_device(
    ip: str,
    mac: str,
    hostname: str | None,
    gateway_ip: str | None,
    mdns_data: dict[str, dict] | None = None,
    ssdp_data: dict[str, dict] | None = None,
) -> dict[str, Any]:
    """
    Run all fingerprinting probes for a single device and classify it.
    mdns_data and ssdp_data are pre-collected broadcast results shared across all devices.
    """
    # MAC vendor
    vendor = resolve_mac_vendor(mac)
    vendor_cat = _vendor_category(vendor)

    # Port scanning (concurrent, fast)
    port_results = scan_ports(ip)
    open_ports = [p["port"] for p in port_results]

    # Extract HTTP match if any
    http_match = None
    for pr in port_results:
        if "http_match" in pr:
            http_match = pr["http_match"]
            break

    # mDNS services for this IP
    mdns_info = (mdns_data or {}).get(ip, {})
    mdns_services = mdns_info.get("services", [])
    mdns_name = mdns_info.get("name")

    # SSDP info for this IP
    ssdp_info = (ssdp_data or {}).get(ip, {})
    ssdp_server = ssdp_info.get("server", [])
    ssdp_usn = ssdp_info.get("usn", [])

    # Combine signals
    signals = {
        "vendor": vendor,
        "vendor_category": vendor_cat,
        "open_ports": open_ports,
        "http_match": http_match,
        "rtsp_open": 554 in open_ports,
        "telnet_open": 23 in open_ports,
        "raw_print_open": 9100 in open_ports,
        "mdns_services": mdns_services,
        "ssdp_server": ssdp_server,
        "ssdp_usn": ssdp_usn,
        "is_gateway": ip == gateway_ip,
    }

    classification = classify_device(signals)

    # 5-minute classification fallback cache
    now = time.time()
    clean_mac = (mac or "").upper()
    cache_key = clean_mac if clean_mac and clean_mac != "00:00:00:00:00:00" and clean_mac != "UNRESOLVED" else ip

    if classification["device_type"] != "Unknown Device" and classification["confidence"] in ("high", "medium"):
        _classification_cache[cache_key] = {
            "device_type": classification["device_type"],
            "confidence": classification["confidence"],
            "matched_signals": list(classification["matched_signals"]),
            "timestamp": now,
        }
        if ip:
            _classification_cache[ip] = _classification_cache[cache_key]
    else:
        cached = _classification_cache.get(cache_key) or (_classification_cache.get(ip) if ip else None)
        if cached and (now - cached["timestamp"] < _CLASSIFICATION_CACHE_TTL):
            age_sec = int(now - cached["timestamp"])
            logger.info("Using 5m cached classification for %s: %s (age %ds)", ip, cached["device_type"], age_sec)
            classification = {
                "device_type": cached["device_type"],
                "confidence": cached["confidence"],
                "matched_signals": list(cached["matched_signals"]) + [f"Preserved from recent successful scan ({age_sec}s ago)"],
            }

    # Use mDNS name as hostname if DNS didn't resolve one
    effective_hostname = hostname or mdns_name

    return {
        "ip": ip,
        "mac": mac,
        "vendor": vendor,
        "hostname": effective_hostname,
        "device_type": classification["device_type"],
        "confidence": classification["confidence"],
        "matched_signals": classification["matched_signals"],
        "open_ports": open_ports,
    }


def fingerprint_all(
    devices: list[dict[str, Any]],
    gateway_ip: str | None,
) -> list[dict[str, Any]]:
    """
    Fingerprint all discovered devices concurrently.
    Steps 3 (mDNS) and 4 (SSDP) are broadcast-based so run once for the whole network.
    Step 2 (port scanning) runs per-device concurrently.
    """
    # Run broadcast discoveries in parallel threads
    mdns_data: dict = {}
    ssdp_data: dict = {}

    def _run_mdns():
        nonlocal mdns_data
        mdns_data = discover_mdns(browse_seconds=2.5)

    def _run_ssdp():
        nonlocal ssdp_data
        ssdp_data = discover_ssdp(timeout=2.0)

    mdns_thread = threading.Thread(target=_run_mdns, daemon=True)
    ssdp_thread = threading.Thread(target=_run_ssdp, daemon=True)
    mdns_thread.start()
    ssdp_thread.start()
    mdns_thread.join(timeout=5)
    ssdp_thread.join(timeout=5)

    # Now fingerprint each device concurrently (port scans + classification)
    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=min(len(devices), 20)) as executor:
        futures = {
            executor.submit(
                fingerprint_device,
                d["ip"], d["mac"], d.get("hostname"),
                gateway_ip, mdns_data, ssdp_data,
            ): d["ip"]
            for d in devices
        }
        for future in as_completed(futures):
            ip = futures[future]
            try:
                result = future.result()
                results.append(result)
            except Exception as e:
                logger.error("Failed to fingerprint %s: %s", ip, e)
                # Return a minimal entry for this device
                dev = next((d for d in devices if d["ip"] == ip), {})
                results.append({
                    "ip": ip,
                    "mac": dev.get("mac", "Unknown"),
                    "vendor": None,
                    "hostname": dev.get("hostname"),
                    "device_type": "Unknown Device",
                    "confidence": "low",
                    "matched_signals": [f"Fingerprinting error: {e}"],
                    "open_ports": [],
                })

    # Sort: gateway first, then by IP
    results.sort(key=lambda d: (d["ip"] != gateway_ip, d["ip"]))
    return results
