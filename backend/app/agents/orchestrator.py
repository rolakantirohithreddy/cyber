"""Concurrent Multi-Agent Orchestrator and Execution Tracer for KRONOS.

Fulfills Section 8 requirements:
- Unique run IDs (run_id) and correlation with request_id.
- Concurrent execution of independent agents (RAG Agent and Evidence Agent).
- Explicit dependency pipeline: Detection -> RAG & Evidence -> Risk -> Mitigation -> Safety Validation -> Report Synthesis.
- Precise per-agent start/end timestamps and measured wall-clock latencies.
- Granular agent states: 'pending', 'running', 'completed', 'failed', 'fallback'.
- Non-blocking error isolation: partial results returned when individual agents fail.
- Structured agent execution traces ready for real-time frontend visualization.
"""

from __future__ import annotations

import concurrent.futures
import logging
import time
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.agents import (
    evidence_agent,
    mitigation_agent,
    rag_agent,
    report_agent,
    risk_agent,
    validation_agent,
)

logger = logging.getLogger("kronos.orchestrator")

_DEFAULT_RISK: dict[str, Any] = {
    "risk_score": 0.0,
    "risk_label": "Low",
    "severity": "Low",
    "reasoning": "Risk could not be assessed automatically; defaulted to Low.",
    "uncertainty": "High",
    "recommended_review_priority": "Medium",
}


def _execute_agent_traced(
    agent_name: str,
    func: Any,
    input_args: tuple[Any, ...],
    input_kwargs: dict[str, Any] | None = None,
) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    """Execute an agent function and generate a structured execution trace."""
    import inspect
    kwargs = input_kwargs or {}
    started_at_dt = datetime.now(timezone.utc).isoformat()
    started_perf = time.perf_counter()

    input_bits = [f"{type(a).__name__}" for a in input_args[:2]] + [f"{k}={type(v).__name__}" for k, v in list(kwargs.items())[:4]]
    input_summary = ", ".join(input_bits) if input_bits else "pipeline payload"

    trace: dict[str, Any] = {
        "agent": agent_name,
        "agent_name": agent_name,
        "status": "running",
        "started_at": started_at_dt,
        "finished_at": None,
        "latency_ms": 0.0,
        "input_summary": input_summary,
        "output_summary": None,
        "error": None,
        "error_message": None,
    }

    try:
        # Dynamically inspect parameter signature to avoid TypeError on mock functions
        try:
            sig = inspect.signature(func)
            valid_kwargs = {k: v for k, v in kwargs.items() if k in sig.parameters}
        except (ValueError, TypeError):
            valid_kwargs = kwargs

        result = func(*input_args, **valid_kwargs)
        latency_ms = round((time.perf_counter() - started_perf) * 1000, 2)
        trace["status"] = "completed"
        trace["finished_at"] = datetime.now(timezone.utc).isoformat()
        trace["latency_ms"] = latency_ms
        if isinstance(result, dict):
            summary_keys = ", ".join(list(result.keys())[:6])
            trace["output_summary"] = f"Returned {len(result)} fields ({summary_keys})"
        else:
            trace["output_summary"] = "Completed"
        return result, trace

    except Exception as exc:  # noqa: BLE001
        latency_ms = round((time.perf_counter() - started_perf) * 1000, 2)
        logger.error("Agent '%s' failed after %.2f ms: %s", agent_name, latency_ms, exc, exc_info=True)
        trace["status"] = "failed"
        trace["finished_at"] = datetime.now(timezone.utc).isoformat()
        trace["latency_ms"] = latency_ms
        trace["error"] = str(exc)
        trace["error_message"] = str(exc)
        return None, trace


def run_pipeline(
    detection_result: dict[str, Any],
    source_ip: str | None = None,
    target_ip: str | None = None,
    occurrence_count: int = 1,
    packet_rate: float = 0.0,
    device_criticality: float = 1.0,
) -> dict[str, Any]:
    """Execute the full multi-agent incident response pipeline.

    Concurrently runs RAG and Evidence generation, then evaluates Risk,
    recommends Mitigation, verifies Safety, and synthesizes the Incident Report.
    """
    pipeline_start = time.perf_counter()
    run_id = f"run-{uuid4()}"
    request_id: str = str(detection_result.get("request_id") or uuid4())

    prediction: str = str(detection_result.get("prediction", "Unknown"))
    confidence: float = float(detection_result.get("confidence", 0.0))
    stage1_prob: float | None = detection_result.get("stage1_probability")
    top_features: list[dict[str, Any]] = detection_result.get("top_features", [])
    feature_quality: dict[str, Any] | None = detection_result.get("feature_quality")

    traces: list[dict[str, Any]] = []
    errors: dict[str, str] = {}

    # ── Phase 1: Concurrent RAG and Evidence Extraction ─────────────────────
    context: dict[str, Any] | None = None
    evidence: dict[str, Any] | None = None

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        future_rag = executor.submit(
            _execute_agent_traced,
            "rag",
            rag_agent.retrieve_context,
            (prediction,),
        )
        future_evidence = executor.submit(
            _execute_agent_traced,
            "evidence",
            evidence_agent.build_evidence,
            (top_features,),
            {"feature_quality": feature_quality},
        )

        context, rag_trace = future_rag.result()
        evidence, ev_trace = future_evidence.result()

    traces.append(rag_trace)
    traces.append(ev_trace)

    if rag_trace["error"]:
        errors["rag"] = rag_trace["error"]
        context = None
    if ev_trace["error"]:
        errors["evidence"] = ev_trace["error"]
        evidence = None

    # ── Phase 2: Risk Assessment ─────────────────────────────────────────────
    risk_assessment, risk_trace = _execute_agent_traced(
        "risk",
        risk_agent.assess_risk,
        (prediction, confidence),
        {
            "stage1_prob": stage1_prob,
            "device_criticality": device_criticality,
            "occurrence_count": occurrence_count,
            "packet_rate": packet_rate,
            "feature_quality": feature_quality,
        },
    )
    traces.append(risk_trace)
    if risk_trace["error"]:
        errors["risk"] = risk_trace["error"]
        risk_assessment = dict(_DEFAULT_RISK)

    risk_label = str(risk_assessment.get("risk_label", "Low") if risk_assessment else "Low")

    # ── Phase 3: Mitigation Recommendation ───────────────────────────────────
    mitigation, mit_trace = _execute_agent_traced(
        "mitigation",
        mitigation_agent.generate_mitigation,
        (prediction, risk_label),
        {
            "context": context,
            "evidence": evidence,
            "source_ip": source_ip,
            "target_ip": target_ip,
        },
    )
    traces.append(mit_trace)
    if mit_trace["error"]:
        errors["mitigation"] = mit_trace["error"]

    # ── Phase 4: Safety & Validation Gatekeeper ──────────────────────────────
    validation, val_trace = _execute_agent_traced(
        "validation",
        validation_agent.validate_mitigation,
        (mitigation,),
        {
            "detection": detection_result,
            "evidence": evidence,
            "source_ip": source_ip,
            "target_ip": target_ip,
        },
    )
    traces.append(val_trace)
    if val_trace["error"]:
        errors["validation"] = val_trace["error"]

    # ── Phase 5: Incident Report Synthesis ───────────────────────────────────
    report, rep_trace = _execute_agent_traced(
        "report",
        report_agent.generate_incident_report,
        (detection_result,),
        {
            "risk": risk_assessment,
            "evidence": evidence,
            "context": context,
            "mitigation": mitigation,
            "validation": validation,
            "source_ip": source_ip,
            "target_ip": target_ip,
            "request_id": request_id,
            "errors": errors,
        },
    )
    traces.append(rep_trace)
    if rep_trace["error"]:
        errors["report"] = rep_trace["error"]

    total_latency_ms = round((time.perf_counter() - pipeline_start) * 1000, 2)

    # Latencies map for backward compatibility
    agent_latencies = {
        t["agent"]: t["latency_ms"]
        for t in traces
    }
    agent_latencies["total"] = total_latency_ms

    return {
        "run_id": run_id,
        "request_id": request_id,
        "detection": detection_result,
        "risk_assessment": risk_assessment,
        "evidence": evidence,
        "context": context,
        "mitigation": mitigation,
        "validation": validation,
        "report": report,
        "agent_latencies_ms": agent_latencies,
        "agent_execution_traces": traces,
        "errors": errors,
        "pipeline_latency_ms": total_latency_ms,
    }
