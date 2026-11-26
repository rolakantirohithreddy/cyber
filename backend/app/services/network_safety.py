"""Shared IP/network target validation helpers for cloud-safe operation."""

from __future__ import annotations

import ipaddress
from urllib.parse import urlparse

_AWS_METADATA_NET_V4 = ipaddress.ip_network("169.254.0.0/16")
_AWS_METADATA_NET_V6 = ipaddress.ip_network("fd00:ec2::/32")
_LINK_LOCAL_V6 = ipaddress.ip_network("fe80::/10")


def parse_clean_ip(raw_ip: str | None) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    """Extract and parse the IP address from a target or display string."""
    if not raw_ip or not isinstance(raw_ip, str):
        return None
    token = raw_ip.strip().split()[0].strip()
    if not token:
        return None
    try:
        return ipaddress.ip_address(token)
    except ValueError:
        return None


def is_forbidden_cloud_target(raw_ip: str | None) -> tuple[bool, str | None]:
    """Return True and a reason when raw_ip targets link-local, metadata, or non-host addresses."""
    ip_obj = parse_clean_ip(raw_ip)
    if ip_obj is None:
        return False, None

    if ip_obj.version == 4 and ip_obj in _AWS_METADATA_NET_V4:
        return (
            True,
            f"Target IP '{ip_obj}' is in link-local / cloud metadata range (169.254.0.0/16) and is forbidden.",
        )
    if ip_obj.version == 6 and (ip_obj in _LINK_LOCAL_V6 or ip_obj in _AWS_METADATA_NET_V6):
        return (
            True,
            f"Target IP '{ip_obj}' is in IPv6 link-local / cloud metadata range and is forbidden.",
        )
    if ip_obj.is_unspecified:
        return True, f"Target IP '{ip_obj}' is unspecified and is forbidden."
    if ip_obj.is_multicast:
        return True, f"Target IP '{ip_obj}' is multicast and is forbidden."
    if str(ip_obj) == "255.255.255.255":
        return True, "Broadcast address 255.255.255.255 is forbidden."
    return False, None


def is_valid_loopback_url(url: str) -> bool:
    """Verify a URL uses HTTP(S) on an explicit loopback hostname only."""
    try:
        parsed = urlparse((url or "").strip())
    except Exception:
        return False
    return (
        parsed.scheme in ("http", "https")
        and (parsed.hostname or "").lower() in ("127.0.0.1", "localhost", "::1")
    )


def get_internal_backend_url(port: int) -> str:
    """Return the trusted loopback URL for internal backend subprocess callbacks."""
    safe_port = max(1, min(65535, int(port)))
    return f"http://127.0.0.1:{safe_port}"
