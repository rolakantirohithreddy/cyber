"""
LLM grounding and chat response service for KRONOS AI Assistant.

Grounded on:
- Last ~20 incidents from the KRONOS incident database.
- RAG MITRE ATT&CK knowledge base.
- Fuzzy matching on attack types, IP addresses, and incident IDs.
- Uses Google Gemini (google-generativeai) with intelligent grounded fallback.
"""

import json
import logging
import os
import re
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.user import IncidentRecord

logger = logging.getLogger("kronos.assistant")

KNOWLEDGE_BASE_PATH = Path(__file__).resolve().parents[1] / "data" / "knowledge_base.json"


def _load_knowledge_base() -> list[dict[str, Any]]:
    try:
        if KNOWLEDGE_BASE_PATH.exists():
            with open(KNOWLEDGE_BASE_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
    except Exception as exc:
        logger.warning(f"Could not load knowledge base: {exc}")
    return []


def _extract_ips(text: str) -> list[str]:
    return re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", text)


def _extract_incident_ids(text: str) -> list[int]:
    matches = re.findall(r"(?:incident|id|#)\s*(\d+)", text, re.IGNORECASE)
    return [int(m) for m in matches]


def _fuzzy_match_incidents(
    user_msg: str,
    recent_incidents: list[IncidentRecord],
    db: Session,
) -> list[dict[str, Any]]:
    """Match specific incidents by IP, attack type, or incident ID."""
    lower_msg = user_msg.lower()
    matched: list[IncidentRecord] = []

    # 1. Match by ID
    ids = _extract_incident_ids(user_msg)
    if ids:
        for inc_id in ids:
            rec = db.query(IncidentRecord).filter(IncidentRecord.id == inc_id).first()
            if rec and rec not in matched:
                matched.append(rec)

    # 2. Match by IP
    ips = _extract_ips(user_msg)
    for ip in ips:
        for inc in recent_incidents:
            if inc.source_ip == ip and inc not in matched:
                matched.append(inc)

    # 3. Match by attack type keyword
    known_types = [
        "ddos", "dos", "syn_flood", "mirai", "recon", "scan", "port scan",
        "spoofing", "bruteforce", "brute force", "web-based", "benign"
    ]
    for k in known_types:
        if k in lower_msg:
            for inc in recent_incidents:
                if k in inc.attack_type.lower() and inc not in matched:
                    matched.append(inc)

    return [
        {
            "id": inc.id,
            "request_id": inc.request_id,
            "timestamp": str(inc.timestamp),
            "source_ip": inc.source_ip,
            "attack_type": inc.attack_type,
            "risk_label": inc.risk_label,
            "risk_score": inc.risk_score,
            "confidence": inc.confidence,
            "mitigated": inc.mitigated,
            "evidence_summary": inc.evidence_summary,
            "occurrence_count": inc.occurrence_count,
        }
        for inc in matched[:10]
    ]


def _build_grounded_fallback_response(
    message: str,
    recent_incidents: list[IncidentRecord],
    matched_incidents: list[dict[str, Any]],
    kb: list[dict[str, Any]],
) -> str:
    """Intelligent grounded response when Gemini API key is absent or unreachable."""
    lower = message.lower()
    total = len(recent_incidents)
    high_crit = sum(1 for inc in recent_incidents if inc.risk_label in ("High", "Critical"))
    mitigated = sum(1 for inc in recent_incidents if inc.mitigated)

    # Question about summarizing or general status
    if any(q in lower for q in ("summarize", "summary", "overview", "status", "today", "recent", "how many")):
        attack_counts: dict[str, int] = {}
        for inc in recent_incidents:
            attack_counts[inc.attack_type] = attack_counts.get(inc.attack_type, 0) + 1

        top_attacks = ", ".join(f"{k} ({v})" for k, v in sorted(attack_counts.items(), key=lambda x: x[1], reverse=True)[:4])

        resp = [
            f"**KRONOS SOC Incident Summary (Last {total} Detections):**",
            f"- **Total Alerts Analyzed:** {total}",
            f"- **High / Critical Severity:** {high_crit} alerts",
            f"- **Mitigated Status:** {mitigated} / {total} neutralized",
            f"- **Dominant Attack Vectors:** {top_attacks if top_attacks else 'None detected'}",
            "",
            "**Key Observations:**",
        ]
        if high_crit > 0:
            crit_samples = [i for i in recent_incidents if i.risk_label in ("High", "Critical")][:3]
            for s in crit_samples:
                resp.append(f"- **Incident #{s.id} ({s.attack_type})** from `{s.source_ip or 'unknown'}`: Risk `{s.risk_label}` (confidence {s.confidence * 100:.1f}%). {'[MITIGATED]' if s.mitigated else '[UNMITIGATED - Action Recommended]'}")
        else:
            resp.append("- All recent traffic is classified as low/benign risk or baseline IoT telemetry.")

        return "\n".join(resp)

    # Specific IP inquiry
    ips = _extract_ips(message)
    if ips:
        target_ip = ips[0]
        ip_incidents = [i for i in recent_incidents if i.source_ip == target_ip]
        if ip_incidents:
            resp = [
                f"**Investigation Report for Source IP `{target_ip}`:**",
                f"- **Total Incidents Correlated:** {len(ip_incidents)}",
            ]
            for inc in ip_incidents[:5]:
                status = "Mitigated (Traffic Blocked)" if inc.mitigated else "Active Threat / Pending Mitigation"
                resp.append(
                    f"- **Incident #{inc.id} - {inc.attack_type}:** Risk `{inc.risk_label}`, Confidence `{inc.confidence * 100:.1f}%`, Status: `{status}`"
                )
                if inc.evidence_summary:
                    resp.append(f"  *Evidence:* {inc.evidence_summary}")
            if any(not inc.mitigated for inc in ip_incidents):
                resp.append("\n**Action:** Use the *Apply Mitigation* action in Dashboard or Devices to isolate this IP address.")
            return "\n".join(resp)
        else:
            return f"No recorded incidents or malicious detections associated with IP address `{target_ip}` were found in recent history."

    # Specific attack technique inquiry or matched MITRE
    for entry in kb:
        attack_type = entry.get("attack_type", "").lower()
        if attack_type and (attack_type in lower or attack_type.replace("-", "") in lower):
            tech_id = entry.get("mitre_technique", "T1498")
            tech_name = entry.get("technique_name", "")
            desc = entry.get("description", "")
            mit = entry.get("recommended_mitigation", "")
            impact = entry.get("typical_impact", "")

            matched_for_type = [i for i in recent_incidents if attack_type in i.attack_type.lower()]
            return (
                f"**MITRE ATT&CK Analysis: {entry.get('attack_type')} ({tech_id} — {tech_name})**\n\n"
                f"**Behavior:**\n{desc}\n\n"
                f"**Impact:**\n{impact}\n\n"
                f"**Recommended Containment:**\n{mit}\n\n"
                f"**Detections in Environment:** Found {len(matched_for_type)} incidents matching this vector in recent history."
            )

    # Matched incident details
    if matched_incidents:
        first = matched_incidents[0]
        return (
            f"**Incident #{first['id']} Details ({first['attack_type']}):**\n"
            f"- **Source IP:** `{first['source_ip'] or 'LAN Target'}`\n"
            f"- **Risk Classification:** `{first['risk_label']}` (Score: {first['risk_score']:.1f})\n"
            f"- **Confidence:** {first['confidence'] * 100:.1f}%\n"
            f"- **Status:** {'Mitigated' if first['mitigated'] else 'Unmitigated'}\n"
            f"- **Summary:** {first['evidence_summary'] or 'Multi-agent inference completed.'}\n"
            f"- **Occurrence Count:** {first['occurrence_count']} times\n"
            f"\nUse the **Reports** tab or Incident Detail drawer to download the full PDF audit report."
        )

    # General fallback
    return (
        f"KRONOS SOC Assistant analyzed your query against {total} recent telemetry records. "
        f"Currently, there are {high_crit} High/Critical alerts in the system. "
        "You can ask me to summarize attacks, inspect specific IP addresses (e.g., `192.168.1.50`), "
        "or explain MITRE ATT&CK techniques such as DDoS (T1498), Mirai (T1078), or Port Scan (T1046)."
    )


def generate_chat_response(
    message: str,
    history: list[dict[str, str]],
    db: Session,
) -> str:
    """Generate grounded chat response using Gemini API or grounded fallback."""
    settings = get_settings()

    # 1. Fetch recent incidents
    recent_records = (
        db.query(IncidentRecord)
        .order_by(IncidentRecord.id.desc())
        .limit(20)
        .all()
    )

    kb = _load_knowledge_base()
    matched_incidents = _fuzzy_match_incidents(message, recent_records, db)

    # 2. Check for Gemini API key
    api_key = settings.gemini_api_key or os.getenv("GEMINI_API_KEY") or os.getenv("KRONOS_GEMINI_API_KEY")

    if not api_key:
        logger.info("No GEMINI_API_KEY detected. Using grounded fallback generator.")
        return _build_grounded_fallback_response(message, recent_records, matched_incidents, kb)

    # 3. Call Google Gemini with grounded prompt
    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)

        # Build context
        recent_summary = []
        for rec in recent_records[:15]:
            recent_summary.append(
                f"- #{rec.id} [{rec.timestamp}] Type={rec.attack_type}, Risk={rec.risk_label}, "
                f"Confidence={rec.confidence:.2f}, IP={rec.source_ip or 'unknown'}, Mitigated={rec.mitigated}"
            )

        kb_summary = []
        for entry in kb:
            kb_summary.append(
                f"- {entry.get('attack_type')}: MITRE {entry.get('mitre_technique')} ({entry.get('technique_name')}). "
                f"Mitigation: {entry.get('recommended_mitigation')}"
            )

        system_instruction = (
            "You are KRONOS AI SOC Analyst Assistant, an expert AI cybersecurity assistant specialized "
            "in IoT network anomaly detection, multi-agent explainable incident response, and MITRE ATT&CK mapping.\n"
            "Ground your responses in the real telemetry and incidents provided below.\n"
            "Be concise, technical, structured, and actionable.\n\n"
            "CURRENT INCIDENTS FROM DATABASE (Last detections):\n"
            + "\n".join(recent_summary)
            + "\n\nMITRE ATT&CK KNOWLEDGE BASE:\n"
            + "\n".join(kb_summary)
            + (
                f"\n\nSPECIFIC MATCHED INCIDENTS FOR QUERY:\n{json.dumps(matched_incidents, indent=2)}"
                if matched_incidents
                else ""
            )
        )

        model = genai.GenerativeModel(
            model_name="gemini-1.5-flash",
            system_instruction=system_instruction,
        )

        # Build message history for Gemini
        gemini_contents = []
        for h in history[-8:]:
            role = "user" if h.get("role") == "user" else "model"
            gemini_contents.append({"role": role, "parts": [h.get("content", "")]})

        gemini_contents.append({"role": "user", "parts": [message]})

        response = model.generate_content(gemini_contents)
        if response and response.text:
            return response.text.strip()
        else:
            return _build_grounded_fallback_response(message, recent_records, matched_incidents, kb)

    except Exception as exc:
        logger.warning(f"Gemini API invocation failed ({exc}); falling back to grounded generator.")
        return _build_grounded_fallback_response(message, recent_records, matched_incidents, kb)
