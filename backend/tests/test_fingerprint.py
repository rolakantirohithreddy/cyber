"""Tests for multi-signal device classification (fingerprint_service.classify_device).

All tests use synthetic signal dicts -- no real network calls.
"""

import pytest
from app.services.fingerprint_service import classify_device


# ── IoT Camera classification ───────────────────────────────────────────────

def test_rtsp_open_classifies_as_camera():
    signals = {"rtsp_open": True, "open_ports": [554]}
    result = classify_device(signals)
    assert result["device_type"] == "IoT Camera"
    assert result["confidence"] == "high"
    assert any("RTSP" in s for s in result["matched_signals"])


def test_http_camera_match_classifies_as_camera():
    signals = {"http_match": "camera", "open_ports": [80, 8080]}
    result = classify_device(signals)
    assert result["device_type"] == "IoT Camera"
    assert result["confidence"] == "high"
    assert any("camera" in s.lower() for s in result["matched_signals"])


def test_camera_vendor_classifies_as_camera():
    signals = {"vendor": "Hikvision Technology", "vendor_category": "camera_vendor"}
    result = classify_device(signals)
    assert result["device_type"] == "IoT Camera"
    assert result["confidence"] == "high"


# ── Smart TV / Media Device ─────────────────────────────────────────────────

def test_googlecast_mdns_classifies_as_smart_tv():
    signals = {"mdns_services": ["_googlecast._tcp.local."]}
    result = classify_device(signals)
    assert result["device_type"] == "Smart TV / Media Device"
    assert result["confidence"] == "high"
    assert any("googlecast" in s for s in result["matched_signals"])


def test_airplay_mdns_classifies_as_smart_tv():
    signals = {"mdns_services": ["_airplay._tcp.local."]}
    result = classify_device(signals)
    assert result["device_type"] == "Smart TV / Media Device"
    assert result["confidence"] == "high"


def test_ssdp_chromecast_classifies_as_smart_tv():
    signals = {"ssdp_server": ["Linux/3.8 UPnP/1.0 Chromecast/1.0"], "ssdp_usn": []}
    result = classify_device(signals)
    assert result["device_type"] == "Smart TV / Media Device"
    assert result["confidence"] == "high"


# ── Printer ─────────────────────────────────────────────────────────────────

def test_ipp_mdns_classifies_as_printer():
    signals = {"mdns_services": ["_ipp._tcp.local."]}
    result = classify_device(signals)
    assert result["device_type"] == "Printer"
    assert result["confidence"] == "high"


def test_port_9100_classifies_as_printer():
    signals = {"raw_print_open": True, "open_ports": [9100]}
    result = classify_device(signals)
    assert result["device_type"] == "Printer"
    assert result["confidence"] == "high"
    assert any("9100" in s for s in result["matched_signals"])


def test_http_printer_match_classifies_as_printer():
    signals = {"http_match": "printer", "open_ports": [80]}
    result = classify_device(signals)
    assert result["device_type"] == "Printer"
    assert result["confidence"] == "high"


def test_printer_vendor_classifies_as_printer():
    signals = {"vendor": "Brother Industries, Ltd.", "vendor_category": "printer_vendor"}
    result = classify_device(signals)
    assert result["device_type"] == "Printer"
    assert result["confidence"] in ("medium", "high")


# ── Router / Gateway ────────────────────────────────────────────────────────

def test_gateway_ip_classifies_as_router():
    signals = {"is_gateway": True, "vendor": "TP-Link Technologies"}
    result = classify_device(signals)
    assert result["device_type"] == "Router / Gateway"
    assert result["confidence"] == "high"
    assert any("gateway" in s.lower() for s in result["matched_signals"])


def test_router_vendor_with_http_match_classifies_as_router():
    signals = {"vendor": "NETGEAR Inc.", "vendor_category": "router_vendor", "http_match": "router"}
    result = classify_device(signals)
    assert result["device_type"] == "Router / Gateway"
    assert result["confidence"] == "high"


def test_router_vendor_alone_classifies_as_router_medium():
    signals = {"vendor": "Cisco Systems", "vendor_category": "router_vendor"}
    result = classify_device(signals)
    assert result["device_type"] == "Router / Gateway"
    assert result["confidence"] == "medium"


# ── Smartphone / Computer ──────────────────────────────────────────────────

def test_consumer_vendor_classifies_as_smartphone_computer():
    signals = {"vendor": "Apple, Inc.", "vendor_category": "consumer_vendor", "open_ports": []}
    result = classify_device(signals)
    assert result["device_type"] == "Smartphone / Computer"
    assert result["confidence"] == "medium"
    assert any("consumer" in s.lower() or "Apple" in s for s in result["matched_signals"])


def test_samsung_no_iot_ports_classifies_as_smartphone():
    signals = {"vendor": "Samsung Electronics", "vendor_category": "consumer_vendor", "open_ports": [443]}
    result = classify_device(signals)
    assert result["device_type"] == "Smartphone / Computer"


# ── Unknown IoT Device ─────────────────────────────────────────────────────

def test_espressif_vendor_classifies_as_unknown_iot():
    signals = {"vendor": "Espressif Inc.", "vendor_category": "iot_chipset_vendor"}
    result = classify_device(signals)
    assert result["device_type"] == "Unknown IoT Device"
    assert result["confidence"] == "medium"
    assert any("IoT chipset" in s for s in result["matched_signals"])


def test_homekit_mdns_classifies_as_unknown_iot():
    signals = {"mdns_services": ["_hap._tcp.local."]}
    result = classify_device(signals)
    assert result["device_type"] == "Unknown IoT Device"
    assert result["confidence"] == "medium"


def test_telnet_open_classifies_as_unknown_iot():
    signals = {"telnet_open": True, "open_ports": [23]}
    result = classify_device(signals)
    assert result["device_type"] == "Unknown IoT Device"
    assert result["confidence"] == "low"
    assert any("Telnet" in s for s in result["matched_signals"])


# ── Unknown Device (fallback) ──────────────────────────────────────────────

def test_empty_signals_classifies_as_unknown():
    signals = {}
    result = classify_device(signals)
    assert result["device_type"] == "Unknown Device"
    assert result["confidence"] == "low"


def test_only_vendor_no_match_classifies_as_unknown():
    signals = {"vendor": "SomeObscureBrand Ltd."}
    result = classify_device(signals)
    assert result["device_type"] == "Unknown Device"
    assert result["confidence"] == "low"


# ── Priority ordering ──────────────────────────────────────────────────────

def test_camera_beats_router_when_both_signals_present():
    """Camera signal should take priority over router vendor."""
    signals = {
        "rtsp_open": True,
        "vendor": "TP-Link Technologies",
        "vendor_category": "router_vendor",
        "open_ports": [554, 80],
    }
    result = classify_device(signals)
    assert result["device_type"] == "IoT Camera"
    assert result["confidence"] == "high"


def test_camera_beats_consumer_vendor():
    """Camera HTTP match should take priority over consumer vendor."""
    signals = {
        "http_match": "camera",
        "vendor": "Samsung Electronics",
        "vendor_category": "consumer_vendor",
        "open_ports": [80, 8080],
    }
    result = classify_device(signals)
    assert result["device_type"] == "IoT Camera"
