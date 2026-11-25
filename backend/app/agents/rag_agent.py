"""Threat Intelligence / RAG Agent for KRONOS.

Retrieves verified threat intelligence from the versioned local knowledge base:
- Normalized mapping for all 33 CICIoT2023 Stage-2 attack labels + canonical families.
- Token-based lexical & semantic relevance scoring and ranking.
- MITRE ATT&CK techniques, NIST guidelines, and CISA advisories.
- Completely offline and local operation.
- Never invents unverified CVEs; returns explicit fallback when unmapped.
"""

from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Any

from app.agents.base_agent import BaseAgent, resolve_attack_family
from app.config import get_settings

logger = logging.getLogger("kronos.rag_agent")

_KB_VERSION = "2026.11"
_KB_UPDATED_AT = "2026-11-24"

_FALLBACK_ENTRY: dict[str, Any] = {
    "attack_type": "Unknown",
    "category": "Unknown",
    "mitre_technique": "UNKNOWN",
    "technique_name": "Unrecognized Activity",
    "description": (
        "The detected activity does not match any verified attack signature in "
        "the local threat intelligence database. Manual review is recommended."
    ),
    "typical_impact": (
        "Impact cannot be determined automatically; treat as potentially "
        "malicious until reviewed by an analyst."
    ),
    "recommended_mitigation": (
        "Isolate the affected IoT device, capture raw traffic for forensic review, "
        "and escalate to the security operations center."
    ),
    "nist_reference": "NIST SP 800-61 Rev 2 (Computer Security Incident Handling Guide)",
    "cisa_reference": "No verified mapping available",
    "source_url": "https://attack.mitre.org/",
    "relevance_score": 0.0,
    "kb_version": _KB_VERSION,
}


def _tokenize(text: str) -> set[str]:
    """Tokenize query string into normalized lowercase alphanumeric terms."""
    cleaned = re.sub(r"[_\-–/]+", " ", text.lower())
    return set(re.findall(r"\b[a-z0-9]{2,}\b", cleaned))


def load_knowledge_base() -> list[dict[str, Any]]:
    """Read the JSON knowledge base from the configured path."""
    kb_path = get_settings().knowledge_base_path
    if not Path(kb_path).exists():
        kb_path = Path(__file__).resolve().parent.parent / "data" / "knowledge_base.json"

    with open(kb_path, encoding="utf-8") as fh:
        data: list[dict[str, Any]] = json.load(fh)
    return data


def retrieve_context(attack_type: str) -> dict[str, Any]:
    """Retrieve ranked threat intelligence context for a given attack label.

    Performs exact match lookup, canonical family matching, and lexical relevance scoring.
    """
    entries = load_knowledge_base()
    canonical = resolve_attack_family(attack_type)
    query_tokens = _tokenize(f"{attack_type} {canonical}")

    # 1. Exact match by attack_type
    target_clean = attack_type.strip().upper()
    for entry in entries:
        if entry.get("attack_type", "").strip().upper() == target_clean:
            result = dict(entry)
            result["relevance_score"] = 1.0
            result["kb_version"] = _KB_VERSION
            result["kb_updated_at"] = _KB_UPDATED_AT
            return result

    # 2. Canonical category match
    canonical_clean = canonical.strip().upper()
    for entry in entries:
        if entry.get("attack_type", "").strip().upper() == canonical_clean:
            result = dict(entry)
            result["attack_type"] = attack_type
            result["category"] = canonical
            result["relevance_score"] = 0.90
            result["kb_version"] = _KB_VERSION
            result["kb_updated_at"] = _KB_UPDATED_AT
            return result

    # 3. Lexical relevance scoring (Jaccard similarity on tokens)
    best_entry: dict[str, Any] | None = None
    best_score = 0.0

    for entry in entries:
        doc_tokens = _tokenize(
            f"{entry.get('attack_type', '')} {entry.get('technique_name', '')} {entry.get('description', '')}"
        )
        if not doc_tokens:
            continue
        intersection = query_tokens.intersection(doc_tokens)
        union = query_tokens.union(doc_tokens)
        score = len(intersection) / len(union) if union else 0.0

        if score > best_score:
            best_score = score
            best_entry = entry

    if best_entry and best_score >= 0.15:
        result = dict(best_entry)
        result["attack_type"] = attack_type
        result["relevance_score"] = round(float(best_score), 3)
        result["kb_version"] = _KB_VERSION
        result["kb_updated_at"] = _KB_UPDATED_AT
        return result

    # 4. Safe fallback
    logger.warning("No verified knowledge base mapping for '%s'; returning safe fallback.", attack_type)
    return {
        **_FALLBACK_ENTRY,
        "attack_type": attack_type,
        "category": canonical,
    }


class RAGAgent(BaseAgent):
    """Threat Intelligence and Knowledge Retrieval Agent."""

    @property
    def name(self) -> str:
        return "rag"

    def run(self, input_data: dict[str, Any]) -> dict[str, Any]:
        """Execute RAG retrieval for the given attack_type."""
        attack_type = input_data.get("attack_type") or input_data.get("prediction", "Unknown")
        return retrieve_context(str(attack_type))
