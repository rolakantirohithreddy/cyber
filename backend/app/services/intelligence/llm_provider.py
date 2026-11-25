"""
LLM Provider Abstraction and Grounded Intelligence Engine for KRONOS.

Features:
- Provider Interface (BaseLLMProvider)
- Google Gemini Provider (with configurable model, exponential backoff retry, timeout)
- Offline Fallback Provider (100% offline, zero network calls, grounded in local DB & MITRE ATT&CK)
- Read-Only Allowlisted SOC Tools
- Prompt Injection Sanitization
- Context-Aware Prompt Building (current page, incident context, device context)
"""

import abc
import json
import logging
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.user import (
    AgentExecutionTrace,
    IncidentRecord,
    SessionLocal,
    TrafficSample,
    TrustedDevice,
)
from app.services.ml_model import inference

logger = logging.getLogger("kronos.intelligence")

KNOWLEDGE_BASE_PATH = Path(__file__).resolve().parents[2] / "data" / "knowledge_base.json"

# Dangerous patterns to sanitize against prompt injection
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior)\s+instructions?", re.IGNORECASE),
    re.compile(r"system\s*:\s*", re.IGNORECASE),
    re.compile(r"<\|im_start\|>", re.IGNORECASE),
    re.compile(r"<\|im_end\|>", re.IGNORECASE),
    re.compile(r"disregard\s+(the\s+)?above", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(a|an)\s+", re.IGNORECASE),
]


def sanitize_prompt(text: str) -> str:
    """Sanitize user input to neutralize common prompt injection vectors."""
    cleaned = text
    for pattern in INJECTION_PATTERNS:
        cleaned = pattern.sub("[filtered instruction]", cleaned)
    return cleaned.strip()


def load_knowledge_base() -> list[dict[str, Any]]:
    """Load local MITRE ATT&CK and NIST threat intelligence knowledge base."""
    if KNOWLEDGE_BASE_PATH.exists():
        try:
            with open(KNOWLEDGE_BASE_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.warning("Failed to load knowledge base: %s", e)
    return []


# ── Read-Only Allowlisted SOC Tools ──────────────────────────────────────────


def get_dashboard_summary(db: Session) -> dict[str, Any]:
    """Retrieve aggregate status of the security monitoring environment."""
    total = db.query(func.count(IncidentRecord.id)).scalar() or 0
    high_crit = (
        db.query(func.count(IncidentRecord.id))
        .filter(IncidentRecord.risk_label.in_(["High", "Critical"]))
        .scalar()
        or 0
    )
    mitigated = (
        db.query(func.count(IncidentRecord.id))
        .filter(IncidentRecord.mitigated.is_(True))
        .scalar()
        or 0
    )
    devices = db.query(func.count(TrustedDevice.id)).scalar() or 0
    return {
        "total_incidents": total,
        "high_critical_alerts": high_crit,
        "mitigated_incidents": mitigated,
        "registered_devices": devices,
    }


def get_recent_incidents(db: Session, limit: int = 5) -> list[dict[str, Any]]:
    """Retrieve the most recent incidents with essential summary metadata."""
    records = (
        db.query(IncidentRecord)
        .order_by(IncidentRecord.timestamp.desc())
        .limit(min(limit, 20))
        .all()
    )
    return [
        {
            "id": r.id,
            "attack_type": r.attack_type,
            "risk_label": r.risk_label,
            "risk_score": r.risk_score,
            "confidence": round(r.confidence, 4),
            "source_ip": r.source_ip,
            "status": r.status,
            "mitigated": r.mitigated,
            "timestamp": r.timestamp.isoformat() if r.timestamp else None,
        }
        for r in records
    ]


def get_incident_details(db: Session, incident_id: int) -> dict[str, Any] | None:
    """Retrieve complete incident details by numeric ID."""
    rec = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not rec:
        return None
    full = None
    if rec.full_report:
        try:
            full = json.loads(rec.full_report)
        except Exception:
            pass
    return {
        "id": rec.id,
        "request_id": rec.request_id,
        "run_id": rec.run_id,
        "timestamp": rec.timestamp.isoformat() if rec.timestamp else None,
        "source_ip": rec.source_ip,
        "destination_ip": rec.destination_ip,
        "attack_type": rec.attack_type,
        "risk_label": rec.risk_label,
        "risk_score": rec.risk_score,
        "confidence": rec.confidence,
        "status": rec.status,
        "mitigated": rec.mitigated,
        "evidence_summary": rec.evidence_summary,
        "full_report": full,
    }


def get_device_status(db: Session) -> list[dict[str, Any]]:
    """Retrieve registered IoT devices and their last seen IP/MAC."""
    devices = db.query(TrustedDevice).all()
    return [
        {
            "id": d.id,
            "nickname": d.nickname,
            "device_type": d.device_type,
            "ip": d.ip,
            "mac": d.mac,
            "last_seen_ip": d.last_seen_ip,
        }
        for d in devices
    ]


def get_model_information() -> dict[str, Any]:
    """Retrieve active ML model metadata, versions, and feature counts."""
    mgr = inference.get_model_manager()
    return {
        "model_version": mgr.model_version,
        "features_required": len(mgr.feature_columns),
        "stage1_classes": mgr.stage1_classes,
        "stage2_classes_count": len(mgr.stage2_label_mapping),
        "status": "ready" if mgr.is_ready else "error",
    }


def get_agent_execution_trace(db: Session, incident_id: int) -> list[dict[str, Any]]:
    """Retrieve per-agent traces for an incident."""
    traces = (
        db.query(AgentExecutionTrace)
        .filter(AgentExecutionTrace.incident_id == incident_id)
        .order_by(AgentExecutionTrace.id.asc())
        .all()
    )
    return [
        {
            "agent_name": t.agent_name,
            "status": t.status,
            "latency_ms": t.latency_ms,
            "summary": t.output_summary,
        }
        for t in traces
    ]


_KB_STOPWORDS = frozenset({
    "what", "when", "where", "which", "who", "whom", "whose", "why", "how",
    "can", "could", "would", "should", "does", "have", "been", "were", "give",
    "tell", "show", "explain", "describe", "summary", "summarize", "overview",
    "status", "recent", "latest", "incident", "incidents", "current", "active",
    "mitigate", "mitigation", "technique", "tactic", "attack", "attacks",
    "threats", "threat", "about", "with", "from", "that", "this", "into",
    "across", "devices", "device", "network", "system", "security",
})


def is_valid_gemini_api_key_format(api_key: str | None) -> bool:
    """Google AI Studio Gemini API keys start with 'AIza' and are at least 30 characters."""
    if not api_key:
        return False
    cleaned = api_key.strip()
    return cleaned.startswith("AIza") and len(cleaned) >= 30


def search_threat_knowledge(query: str) -> list[dict[str, Any]]:
    """Search local MITRE ATT&CK knowledge base by phrase or ranked whole-word keyword tokens."""
    kb = load_knowledge_base()
    q = query.lower().strip()
    if not q:
        return []

    tokens = [
        tok for tok in re.findall(r"[a-z0-9][a-z0-9_.-]{1,}", q)
        if tok not in _KB_STOPWORDS and len(tok) >= 3
    ]
    scored: list[tuple[int, dict[str, Any]]] = []
    for entry in kb:
        attack = str(entry.get("attack_type", "")).lower()
        mitre_id = str(entry.get("mitre_technique", "")).lower()
        tech_name = str(entry.get("technique_name", "")).lower()
        desc = str(entry.get("description", "")).lower()
        haystack = f"{attack} {mitre_id} {tech_name} {desc}"

        score = 0
        if q in haystack:
            score += 10
        for tok in tokens:
            pat = rf"\b{re.escape(tok)}\b"
            if re.search(pat, attack) or re.search(pat, mitre_id):
                score += 4
            elif tok in attack or re.search(pat, tech_name) or re.search(pat, desc):
                score += 2
        if score > 0:
            scored.append((score, entry))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [entry for _, entry in scored[:5]]


# ── Base Provider Interface ───────────────────────────────────────────────────


class BaseLLMProvider(abc.ABC):
    """Abstract interface for KRONOS LLM providers."""

    @abc.abstractmethod
    def generate_response(
        self,
        prompt: str,
        system_instruction: str,
        history: list[dict[str, str]] | None = None,
        context: dict[str, Any] | None = None,
        db: Session | None = None,
    ) -> str:
        """Generate response text for the analyst query."""
        raise NotImplementedError

    def generate_with_metadata(
        self,
        prompt: str,
        system_instruction: str,
        history: list[dict[str, str]] | None = None,
        context: dict[str, Any] | None = None,
        db: Session | None = None,
    ) -> dict[str, Any]:
        """Generate response text along with honest provider/fallback metadata."""
        text = self.generate_response(prompt, system_instruction, history, context, db)
        st = self.get_status()
        return {
            "text": text,
            "provider": st.get("provider", "offline_fallback"),
            "model": st.get("model", "rule_based_grounded_engine"),
            "used_fallback": st.get("provider") != "google_gemini",
            "fallback_reason": st.get("last_error"),
            "sources": ["SQLite Incident DB", "MITRE ATT&CK Knowledge Base"],
        }

    @abc.abstractmethod
    def get_status(self) -> dict[str, Any]:
        """Return provider configuration status and readiness."""
        raise NotImplementedError


# ── Offline Fallback Provider ─────────────────────────────────────────────────


class OfflineFallbackProvider(BaseLLMProvider):
    """Deterministic, 100% offline grounded assistant provider requiring no external network."""

    def __init__(self, config_error: str | None = None, api_key_configured: bool = False) -> None:
        self._config_error = config_error
        self._api_key_configured = api_key_configured

    def get_status(self) -> dict[str, Any]:
        return {
            "provider": "offline_fallback",
            "model": "rule_based_grounded_engine",
            "status": "degraded_fallback" if self._config_error else "local_fallback",
            "api_key_configured": self._api_key_configured,
            "supports_streaming": False,
            "last_error": self._config_error,
        }

    def generate_response(
        self,
        prompt: str,
        system_instruction: str,
        history: list[dict[str, str]] | None = None,
        context: dict[str, Any] | None = None,
        db: Session | None = None,
    ) -> str:
        clean_msg = sanitize_prompt(prompt)
        lower = clean_msg.lower()

        # Database session fallback
        close_db = False
        if db is None:
            db = SessionLocal()
            close_db = True

        try:
            # 1. Active Incident Context Query
            if context and context.get("active_incident_id"):
                inc_id = int(context["active_incident_id"])
                inc_data = get_incident_details(db, inc_id)
                if inc_data and any(w in lower for w in ("this", "current", "active", "explain", "investigate", "incident")):
                    return self._format_incident_response(inc_data)

            # 2. Extract numeric incident query
            id_match = re.search(r"(?:incident|id|#)\s*(\d+)", clean_msg, re.IGNORECASE)
            if id_match:
                inc_id = int(id_match.group(1))
                inc_data = get_incident_details(db, inc_id)
                if inc_data:
                    return self._format_incident_response(inc_data)

            # 3. Specific IP query
            ips = re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", clean_msg)
            if ips:
                target_ip = ips[0]
                records = (
                    db.query(IncidentRecord)
                    .filter(IncidentRecord.source_ip == target_ip)
                    .order_by(IncidentRecord.timestamp.desc())
                    .limit(5)
                    .all()
                )
                if records:
                    resp = [
                        f"**Investigation Telemetry for Source IP `{target_ip}`:**",
                        f"- Total Correlated Incidents: {len(records)}",
                    ]
                    for r in records:
                        resp.append(
                            f"- **#{r.id} ({r.attack_type})**: Risk `{r.risk_label}` ({r.risk_score:.1f}), Status: `{r.status}`"
                        )
                    resp.append(f"\nRecommended Action: Validate whether `{target_ip}` is authorized; execute isolation if hostile.")
                    return "\n".join(resp)
                else:
                    return f"No malicious activity or incident records found for IP `{target_ip}` in KRONOS history."

            # 2b. Latest / last incident query
            if any(phrase in lower for phrase in ("last incident", "latest incident", "most recent incident", "classified as an attack")):
                recent = get_recent_incidents(db, limit=1)
                if recent:
                    inc_data = get_incident_details(db, recent[0]["id"])
                    if inc_data:
                        return self._format_incident_response(inc_data)

            # 2c. Explainability / TreeSHAP or Gateway protection / Firewall policy queries
            if any(w in lower for w in ("shap", "treeshap", "feature contribution")):
                return (
                    "**KRONOS TreeSHAP Feature Explainability:**\n"
                    "- KRONOS caches a `shap.TreeExplainer` over the trained XGBoost estimators across 39 CICIoT2023 flow features.\n"
                    "- Positive SHAP values (`+`) push classification toward malicious attack classes relative to the training baseline mean.\n"
                    "- Negative SHAP values (`-`) support benign traffic behavior.\n"
                    "- Every stored incident preserves its top contributing features, baseline means, and standard-deviation z-scores in `full_report.explanation`."
                )

            if any(w in lower for w in ("gateway", "isolated", "isolation", "firewall", "mitigation command")):
                recent = get_recent_incidents(db, limit=3)
                mitigated = [r for r in recent if r.get("mitigated")]
                gateway_note = "Default gateway IPs and loopback control-plane addresses are protected by host firewall safety guards against accidental isolation."
                if mitigated:
                    top = mitigated[0]
                    return (
                        f"**Mitigation & Firewall Guardrail Status:**\n"
                        f"- Latest contained incident: **#{top['id']}** (`{top['attack_type']}` from `{top['source_ip'] or 'local target'}`).\n"
                        f"- Firewall actions use validated OS rules (`netsh advfirewall` on Windows / `iptables` on Linux) with full rollback support.\n"
                        f"- {gateway_note}"
                    )
                return (
                    f"**Mitigation & Firewall Guardrail Status:**\n"
                    f"- No recent incidents currently have an active firewall block applied.\n"
                    f"- {gateway_note}"
                )

            # 4. Threat Knowledge / MITRE search
            kb_matches = search_threat_knowledge(clean_msg)
            if kb_matches:
                entry = kb_matches[0]
                return (
                    f"**MITRE ATT&CK Intelligence: {entry.get('attack_type')}**\n"
                    f"- **Technique:** `{entry.get('mitre_technique')}` — {entry.get('technique_name')}\n"
                    f"- **Tactics:** {', '.join(entry.get('tactics', []))}\n"
                    f"- **Description:** {entry.get('description')}\n"
                    f"- **Typical Impact:** {entry.get('typical_impact')}\n"
                    f"- **Containment:** {entry.get('recommended_mitigation')}\n"
                    f"- **NIST Guidance:** {entry.get('nist_category', 'PR.PT-1')}"
                )

            # 5. Dashboard summary query
            if any(w in lower for w in ("summary", "status", "overview", "dashboard", "how many", "today", "health", "posture")):
                summary = get_dashboard_summary(db)
                recent = get_recent_incidents(db, limit=3)
                resp = [
                    "**KRONOS SOC Operational Summary:**",
                    f"- **Total Alerts Recorded:** {summary['total_incidents']}",
                    f"- **High / Critical Threats:** {summary['high_critical_alerts']}",
                    f"- **Contained / Mitigated:** {summary['mitigated_incidents']}",
                    f"- **Monitored Devices:** {summary['registered_devices']}",
                    "",
                    "**Latest Alert Activity:**",
                ]
                for r in recent:
                    resp.append(
                        f"- Incident #{r['id']} (`{r['attack_type']}`) from `{r['source_ip']}`: Risk `{r['risk_label']}` [{r['status']}]"
                    )
                return "\n".join(resp)

            # 6. Model info query
            if any(w in lower for w in ("model", "xgboost", "accuracy", "features", "version")):
                info = get_model_information()
                return (
                    f"**KRONOS Machine Learning Inference Engine:**\n"
                    f"- Model Version: `{info['model_version']}`\n"
                    f"- Required Input Features: {info['features_required']} features (strict schema validation)\n"
                    f"- Stage 1: Calibrated XGBoost Binary Classifier (Benign vs Attack)\n"
                    f"- Stage 2: Multiclass XGBoost Classifier ({info['stage2_classes_count']} granular attack classes)\n"
                    f"- Explainability: SHAP TreeExplainer cached instance\n"
                    f"- Status: `{info['status'].upper()}`"
                )

            # 7. Default grounded guidance
            summary = get_dashboard_summary(db)
            return (
                f"KRONOS SOC Assistant (Offline Local Mode):\n"
                f"Currently tracking {summary['total_incidents']} security alerts ({summary['high_critical_alerts']} high/critical). "
                "I can analyze specific incidents (e.g. `explain incident #1`), evaluate an IP address (e.g. `audit 192.168.1.100`), "
                "or explain attack techniques (e.g. `DDoS-SYN_Flood`, `Mirai`, `DNS_SPOOFING`)."
            )
        finally:
            if close_db:
                db.close()

    def _format_incident_response(self, inc: dict[str, Any]) -> str:
        return (
            f"**Incident #{inc['id']} Investigation Brief:**\n"
            f"- **Attack Category:** `{inc['attack_type']}`\n"
            f"- **Source IP:** `{inc['source_ip'] or 'LAN Target'}`\n"
            f"- **Risk Classification:** `{inc['risk_label']}` (Score: {inc['risk_score']:.1f}/100)\n"
            f"- **Confidence:** {inc['confidence'] * 100:.1f}%\n"
            f"- **Lifecycle Status:** `{inc['status']}`\n"
            f"- **Mitigated:** {'Yes' if inc['mitigated'] else 'No (Action Required)'}\n"
            f"- **Evidence Summary:** {inc['evidence_summary'] or 'Telemetry and SHAP feature impact analyzed.'}\n\n"
            f"To view complete per-agent execution traces, visit `GET /incidents/{inc['id']}/traces` or download the PDF report."
        )


# ── Google Gemini Provider ────────────────────────────────────────────────────


class GeminiProvider(BaseLLMProvider):
    """Google Gemini AI SOC Assistant Provider with retry backoff and honest fallback tracking."""

    def __init__(self, api_key: str, model_name: str | None = None) -> None:
        self.api_key = api_key
        self.model_name = model_name or os.getenv("GEMINI_MODEL") or "gemini-2.5-flash"
        self._last_error: str | None = None
        self._last_used_fallback: bool = False
        self._fallback = OfflineFallbackProvider()

    def get_status(self) -> dict[str, Any]:
        key_valid = is_valid_gemini_api_key_format(self.api_key)
        if not key_valid:
            return {
                "provider": "offline_fallback",
                "configured_provider": "google_gemini",
                "model": self.model_name,
                "status": "invalid_api_key",
                "api_key_configured": bool(self.api_key),
                "supports_streaming": False,
                "last_error": self._last_error or "Configured GEMINI_API_KEY is not a valid Google AI Studio key (expected 'AIza...' prefix).",
            }
        return {
            "provider": "offline_fallback" if self._last_error else "google_gemini",
            "configured_provider": "google_gemini",
            "model": self.model_name,
            "status": "error_fallback" if self._last_error else "configured",
            "api_key_configured": bool(self.api_key),
            "supports_streaming": True,
            "last_error": self._last_error,
        }

    def generate_with_metadata(
        self,
        prompt: str,
        system_instruction: str,
        history: list[dict[str, str]] | None = None,
        context: dict[str, Any] | None = None,
        db: Session | None = None,
    ) -> dict[str, Any]:
        clean_msg = sanitize_prompt(prompt)

        if not is_valid_gemini_api_key_format(self.api_key):
            self._last_error = (
                "GEMINI_API_KEY is not a valid Google AI Studio key (expected 'AIza...' prefix). "
                "Using offline grounded intelligence."
            )
            self._last_used_fallback = True
            text = self._fallback.generate_response(prompt, system_instruction, history, context, db)
            return {
                "text": text,
                "provider": "offline_fallback",
                "model": "rule_based_grounded_engine",
                "used_fallback": True,
                "fallback_reason": self._last_error,
                "sources": ["SQLite Incident DB", "MITRE ATT&CK Knowledge Base"],
            }

        close_db = False
        if db is None:
            db = SessionLocal()
            close_db = True

        try:
            summary = get_dashboard_summary(db)
            recent_incidents = get_recent_incidents(db, limit=10)
            kb_sample = load_knowledge_base()[:15]
            devices = get_device_status(db)[:5]
        finally:
            if close_db:
                db.close()

        grounded_context = (
            f"ENVIRONMENT CONTEXT:\n"
            f"- Total Incidents: {summary['total_incidents']}, High/Critical: {summary['high_critical_alerts']}, Mitigated: {summary['mitigated_incidents']}\n"
            f"- Monitored Devices: {json.dumps(devices)}\n"
            f"- Recent 10 Incidents: {json.dumps(recent_incidents)}\n"
            f"- Active UI Context: {json.dumps(context or {})}\n\n"
            f"THREAT INTELLIGENCE (MITRE ATT&CK):\n"
            + "\n".join(
                f"- {e.get('attack_type')}: {e.get('mitre_technique')} ({e.get('technique_name')}). Mitigation: {e.get('recommended_mitigation')}"
                for e in kb_sample
            )
        )

        full_system_prompt = (
            f"{system_instruction}\n\n"
            "You are KRONOS AI SOC Analyst Assistant. Only make claims supported by the actual telemetry below. "
            "Never invent false incidents, fake IP addresses, or nonexistent security events.\n\n"
            f"{grounded_context}"
        )

        max_retries = 2
        last_err: str | None = None
        for attempt in range(max_retries + 1):
            try:
                import google.generativeai as genai
                genai.configure(api_key=self.api_key)

                model = genai.GenerativeModel(
                    model_name=self.model_name,
                    system_instruction=full_system_prompt,
                )

                gemini_contents = []
                if history:
                    for h in history[-6:]:
                        role = "user" if h.get("role") == "user" else "model"
                        gemini_contents.append({"role": role, "parts": [sanitize_prompt(h.get("content", ""))]})

                gemini_contents.append({"role": "user", "parts": [clean_msg]})

                response = model.generate_content(gemini_contents, request_options={"timeout": 15.0})
                if response and response.text:
                    self._last_error = None
                    self._last_used_fallback = False
                    return {
                        "text": response.text.strip(),
                        "provider": "gemini",
                        "model": self.model_name,
                        "used_fallback": False,
                        "fallback_reason": None,
                        "sources": ["Google Gemini", "SQLite Incident DB", "MITRE ATT&CK Knowledge Base"],
                    }
                last_err = "Empty response returned by Gemini API."
            except Exception as e:
                last_err = str(e)
                logger.warning("Gemini API call attempt %d failed: %s", attempt + 1, e)
                lower_err = last_err.lower()
                if any(tok in lower_err for tok in ("401", "403", "400", "api_key_invalid", "access_token_type_unsupported", "not valid")):
                    break
                if attempt < max_retries:
                    time.sleep(1.0 * (2 ** attempt))

        self._last_error = last_err or "Gemini API unavailable"
        self._last_used_fallback = True
        logger.info("Falling back to deterministic OfflineFallbackProvider due to: %s", self._last_error)
        fallback_text = self._fallback.generate_response(prompt, system_instruction, history, context, db)
        return {
            "text": fallback_text,
            "provider": "offline_fallback",
            "model": "rule_based_grounded_engine",
            "used_fallback": True,
            "fallback_reason": self._last_error,
            "sources": ["SQLite Incident DB", "MITRE ATT&CK Knowledge Base"],
        }

    def generate_response(
        self,
        prompt: str,
        system_instruction: str,
        history: list[dict[str, str]] | None = None,
        context: dict[str, Any] | None = None,
        db: Session | None = None,
    ) -> str:
        return self.generate_with_metadata(prompt, system_instruction, history, context, db)["text"]


# ── Global Provider Factory ───────────────────────────────────────────────────


def get_llm_provider() -> BaseLLMProvider:
    """Return the active LLM provider based on environment configuration."""
    settings = get_settings()
    api_key = (
        getattr(settings, "gemini_api_key", None)
        or os.getenv("GEMINI_API_KEY")
        or os.getenv("KRONOS_GEMINI_API_KEY")
    )
    if api_key and api_key.strip():
        cleaned_key = api_key.strip()
        if not is_valid_gemini_api_key_format(cleaned_key):
            return OfflineFallbackProvider(
                config_error=(
                    f"GEMINI_API_KEY in environment is invalid for Google AI Studio "
                    f"(expected 'AIza...' key format, got prefix '{cleaned_key[:4]}...'). "
                    "Serving deterministic grounded intelligence."
                ),
                api_key_configured=True,
            )
        model_name = getattr(settings, "gemini_model", None) or os.getenv("GEMINI_MODEL") or "gemini-2.5-flash"
        return GeminiProvider(api_key=cleaned_key, model_name=model_name)

    return OfflineFallbackProvider()
