"""Incident endpoints: save, list, stats, traces, and mitigation management."""

import json
import logging
import time
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.models.schemas import NetworkFlowRequest
from app.models.user import (
    AgentExecutionTrace,
    IncidentNote,
    IncidentRecord,
    MitigationAction,
    User,
    get_db,
)
from app.services.auth_service import (
    get_current_user,
    record_audit_event,
    require_role,
)
from app.services.detection.pipeline_service import get_detection_pipeline
from app.services.events import publish_event
from app.services.logger_service import log_exchange
from app.services.mitigation.host_firewall import apply_host_block, rollback_host_block
from app.services.report_service import generate_incident_pdf

logger = logging.getLogger("kronos")

router = APIRouter(tags=["incident"])


class MitigateRequest(BaseModel):
    approved_by: str = "analyst"
    force_simulation: bool | None = None


class StatusUpdateRequest(BaseModel):
    status: str
    note: str | None = None


class IncidentNoteRequest(BaseModel):
    note: str


# ── POST /incident ─────────────────────────────────────────────────────────────


@router.post("/incident")
async def create_incident(
    sample: NetworkFlowRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Detect a network flow, run the full agent pipeline, and persist the result."""
    endpoint_started_at = time.perf_counter()
    request_id = getattr(request.state, "request_id", str(uuid4()))

    pipeline = get_detection_pipeline()
    incident_report = await run_in_threadpool(
        pipeline.process_flow,
        features=sample.root,
        metadata={
            "source": "manual_simulate",
            "request_id": request_id,
            "source_ip": "192.0.2.1 (simulated)",
        },
        wait_for_agents=True,
    )

    endpoint_latency_ms = round(
        (time.perf_counter() - endpoint_started_at) * 1000,
        2,
    )

    log_exchange(
        request_id=request_id,
        endpoint="/incident",
        request_data=sample.root,
        response_data=incident_report,
        latency_ms=endpoint_latency_ms,
        status=200,
    )
    return incident_report


# ── GET /incidents ─────────────────────────────────────────────────────────────


@router.get("/incidents")
def list_incidents(
    source: str | None = Query(default=None, description="Filter by source: live|test|manual_simulate|virtual_lab|dataset_replay|pcap_offline"),
    status: str | None = Query(default=None, description="Filter by status: Detected|Analyzing|Awaiting Review|Approved|Responding|Contained|Verified|Resolved|Rejected|Failed|Rolled Back"),
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Return a compact list of incidents, newest first."""
    query = db.query(IncidentRecord).order_by(IncidentRecord.timestamp.desc())
    if source:
        query = query.filter(IncidentRecord.source == source)
    if status:
        query = query.filter(IncidentRecord.status == status)
    records = query.limit(limit).all()

    return [_to_summary(r) for r in records]


# ── GET /incidents/stats ───────────────────────────────────────────────────────


@router.get("/incidents/stats")
def incident_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return aggregate statistics over stored incidents."""
    total = db.query(func.count(IncidentRecord.id)).scalar() or 0

    high_critical = (
        db.query(func.count(IncidentRecord.id))
        .filter(IncidentRecord.risk_label.in_(["High", "Critical"]))
        .scalar()
        or 0
    )

    avg_latency_row = db.query(
        func.avg(IncidentRecord.pipeline_latency_ms)
    ).scalar()
    avg_latency = round(float(avg_latency_row), 2) if avg_latency_row is not None else 0.0

    contained_count = (
        db.query(func.count(IncidentRecord.id))
        .filter(IncidentRecord.status.in_(["Contained", "Resolved"]))
        .scalar()
        or 0
    )

    return {
        "total_incidents": total,
        "high_critical_count": high_critical,
        "avg_pipeline_latency_ms": avg_latency,
        "contained_incidents": contained_count,
    }


# ── GET /incidents/{id} ────────────────────────────────────────────────────────


def _normalize_top_features(raw_list: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_list, list):
        return []
    normalized: list[dict[str, Any]] = []
    for item in raw_list:
        if not isinstance(item, dict):
            continue
        shap_val = item.get("shap_value")
        if shap_val is None:
            shap_val = item.get("contribution", 0.0)
        mean_val = item.get("training_mean")
        if mean_val is None:
            mean_val = item.get("baseline_mean")
        std_val = item.get("training_std")
        if std_val is None:
            std_val = item.get("baseline_std")
        z_val = item.get("z_score")
        if z_val is None:
            z_val = item.get("deviation_sigmas")
        shap_f = float(shap_val or 0.0)
        val_f = float(item.get("value") or 0.0)
        normalized.append({
            "feature": str(item.get("feature", "unknown")),
            "value": val_f,
            "shap_value": shap_f,
            "contribution": shap_f,
            "direction": item.get("direction") or ("increases risk" if shap_f >= 0 else "decreases risk"),
            "training_mean": float(mean_val) if mean_val is not None else None,
            "baseline_mean": float(mean_val) if mean_val is not None else None,
            "training_std": float(std_val) if std_val is not None else None,
            "baseline_std": float(std_val) if std_val is not None else None,
            "z_score": float(z_val) if z_val is not None else None,
            "deviation_sigmas": float(z_val) if z_val is not None else None,
        })
    return normalized


def _normalize_context(ctx: Any) -> dict[str, Any] | None:
    if not isinstance(ctx, dict):
        return None
    out = dict(ctx)
    if out.get("mitre_technique") and not out.get("mitre_attack_id"):
        out["mitre_attack_id"] = out["mitre_technique"]
    if out.get("nist_reference") and not out.get("nist_guidelines"):
        out["nist_guidelines"] = [out["nist_reference"]] if isinstance(out["nist_reference"], str) else out["nist_reference"]
    if out.get("cisa_reference") and not out.get("cisa_advisories"):
        out["cisa_advisories"] = [out["cisa_reference"]] if isinstance(out["cisa_reference"], str) else out["cisa_reference"]
    return out


def _normalize_mitigation_plan(plan: Any, record: IncidentRecord) -> dict[str, Any] | None:
    if isinstance(plan, dict):
        out = dict(plan)
        if not out.get("recommended_actions") and out.get("firewall_commands"):
            out["recommended_actions"] = out.get("firewall_commands")
        return out
    return None


@router.get("/incidents/{incident_id}")
def get_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return the full pipeline report for a single incident, with lifted telemetry for frontend views."""
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")
    result = _to_summary(record)
    if record.full_report:
        try:
            full_rep = json.loads(record.full_report)
            result["full_report"] = full_rep

            # Lift detection metrics
            det = full_rep.get("detection") if isinstance(full_rep.get("detection"), dict) else {}
            s1_prob = det.get("stage1_probability")
            s2_prob = det.get("stage2_probability")
            result["stage1_probability"] = s1_prob if s1_prob is not None else det.get("confidence", result["confidence"])
            result["stage2_probability"] = s2_prob if s2_prob is not None else det.get("confidence", result["confidence"])
            result["stage1_prediction"] = det.get("stage1_prediction") or det.get("binary_prediction") or ("Attack" if result["attack_type"] != "Benign" else "Benign")
            result["stage2_prediction"] = det.get("stage2_prediction") or det.get("multiclass_prediction") or result["attack_type"]

            # Lift SHAP explainability from all possible nesting structures
            shap_data = full_rep.get("shap") if isinstance(full_rep.get("shap"), dict) else {}
            ev = full_rep.get("evidence") if isinstance(full_rep.get("evidence"), dict) else {}
            rep = full_rep.get("report") if isinstance(full_rep.get("report"), dict) else {}
            raw_top_features = (
                shap_data.get("top_features")
                or det.get("top_features")
                or det.get("top_shap_features")
                or ev.get("raw_features")
                or rep.get("top_features")
                or []
            )
            result["top_features"] = _normalize_top_features(raw_top_features)
            result["shap_base_value"] = (
                shap_data.get("base_value")
                or det.get("shap_base_value")
                or 0.0
            )

            # Lift agent intelligence outputs
            result["context"] = _normalize_context(full_rep.get("context"))
            raw_mitigation = full_rep.get("mitigation_plan") or full_rep.get("mitigation")
            result["mitigation_plan"] = _normalize_mitigation_plan(raw_mitigation, record)
            result["validation"] = full_rep.get("validation")
            result["evidence"] = full_rep.get("evidence")
            result["risk_assessment"] = full_rep.get("risk_assessment")
        except json.JSONDecodeError:
            result["full_report"] = None

    # Attach response notes & mitigation action audit history
    notes = (
        db.query(IncidentNote)
        .filter(IncidentNote.incident_id == incident_id)
        .order_by(IncidentNote.created_at.desc())
        .all()
    )
    result["notes"] = [
        {
            "id": n.id,
            "incident_id": n.incident_id,
            "author_email": n.author_email,
            "note": n.note,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in notes
    ]
    actions = (
        db.query(MitigationAction)
        .filter(MitigationAction.incident_id == incident_id)
        .order_by(MitigationAction.created_at.desc())
        .all()
    )
    result["mitigation_actions"] = [
        {
            "id": a.id,
            "action_type": a.action_type,
            "target": a.target,
            "status": a.status,
            "approved_by": a.approved_by,
            "is_simulated": bool(a.is_simulated),
            "executed_at": a.executed_at.isoformat() if a.executed_at else None,
            "rolled_back_at": a.rolled_back_at.isoformat() if a.rolled_back_at else None,
            "audit_log": a.audit_log,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in actions
    ]
    return result


# ── GET /incidents/{id}/traces ─────────────────────────────────────────────────


@router.get("/incidents/{incident_id}/traces")
def get_incident_traces(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Return the telemetry traces of all agents executed for this incident."""
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")

    traces = (
        db.query(AgentExecutionTrace)
        .filter(
            (AgentExecutionTrace.incident_id == incident_id)
            | ((AgentExecutionTrace.run_id == record.run_id) if record.run_id else False)
        )
        .order_by(AgentExecutionTrace.id.asc())
        .all()
    )

    if traces:
        return [
            {
                "id": t.id,
                "incident_id": t.incident_id or incident_id,
                "run_id": t.run_id or record.run_id or record.request_id,
                "agent_name": t.agent_name,
                "status": t.status,
                "latency_ms": float(t.latency_ms or 0.0),
                "input_summary": t.input_summary,
                "output_summary": t.output_summary,
                "error_message": t.error_message,
                "timestamp": t.timestamp.isoformat() if t.timestamp else None,
                "created_at": t.timestamp.isoformat() if t.timestamp else None,
            }
            for t in traces
        ]

    # Reconstruct recorded agent execution telemetry if stored inline on full_report
    if record.full_report:
        try:
            full_rep = json.loads(record.full_report)
            inline_traces = full_rep.get("agent_execution_traces")
            if isinstance(inline_traces, list) and inline_traces:
                ts_iso = record.timestamp.isoformat() if record.timestamp else None
                run_ref = record.run_id or full_rep.get("run_id") or record.request_id
                out = []
                for idx, t in enumerate(inline_traces, start=1):
                    if not isinstance(t, dict):
                        continue
                    created = t.get("finished_at") or t.get("started_at") or ts_iso
                    out.append({
                        "id": idx,
                        "incident_id": incident_id,
                        "run_id": run_ref,
                        "agent_name": t.get("agent_name") or t.get("agent") or "unknown",
                        "status": t.get("status", "completed"),
                        "latency_ms": float(t.get("latency_ms") or 0.0),
                        "input_summary": t.get("input_summary"),
                        "output_summary": t.get("output_summary"),
                        "error_message": t.get("error_message") or t.get("error"),
                        "timestamp": created,
                        "created_at": created,
                    })
                if out:
                    return out
        except Exception:
            pass

    return []


# ── GET /incidents/{id}/report ─────────────────────────────────────────────────


@router.get("/incidents/{incident_id}/report")
def get_incident_report(
    incident_id: int,
    format: str = Query(default="pdf"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Download incident report as a PDF."""
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")
    pdf_bytes = generate_incident_pdf(record)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="kronos-incident-{incident_id}.pdf"',
        },
    )


# ── POST /incidents/{id}/mitigate ──────────────────────────────────────────────


def block_ip(ip: str) -> bool:
    """Block traffic from an attacking source IP at host level."""
    res = apply_host_block(target_ip=ip, force_simulation=False)
    return res.get("rule_applied", False) or res.get("is_simulated", False)


@router.post("/incidents/{incident_id}/mitigate")
def apply_mitigation_endpoint(
    incident_id: int,
    body: MitigateRequest = MitigateRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Apply guarded mitigation for an incident by blocking the attacking source IP."""
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")

    source_ip = record.source_ip
    if not source_ip:
        raise HTTPException(status_code=400, detail="Incident does not have a valid source IP to mitigate.")

    clean_ip = source_ip.split()[0].strip()
    blocked = block_ip(source_ip)
    action = (
        db.query(MitigationAction)
        .filter((MitigationAction.target == clean_ip) | (MitigationAction.target == source_ip))
        .order_by(MitigationAction.id.desc())
        .first()
    )
    if action and (action.incident_id is None or action.incident_id == incident_id):
        action.incident_id = incident_id
        action.approved_by = current_user.email
    record.mitigated = True
    record.status = "Contained" if blocked else "Awaiting Review"
    record_audit_event(
        db,
        action="mitigation_applied",
        category="mitigation",
        actor_email=current_user.email,
        actor_role=current_user.role,
        target_type="incident",
        target_id=str(incident_id),
        details={"source_ip": source_ip, "firewall_rule_applied": blocked},
    )
    db.commit()
    publish_event("mitigation_applied", {
        "incident_id": record.id,
        "source_ip": source_ip,
        "firewall_rule_applied": blocked,
    })

    return {
        "status": "mitigated",
        "incident_id": record.id,
        "source_ip": source_ip,
        "firewall_rule_applied": blocked,
        "message": f"Mitigation applied for {source_ip}",
    }


# ── POST /incidents/{id}/rollback ──────────────────────────────────────────────


@router.post("/incidents/{incident_id}/rollback")
def rollback_mitigation_endpoint(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Rollback the latest active mitigation applied for an incident."""
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")

    clean_ip = record.source_ip.split()[0].strip() if record.source_ip else ""
    action = (
        db.query(MitigationAction)
        .filter(
            (MitigationAction.incident_id == incident_id)
            | (MitigationAction.target == clean_ip)
            | (MitigationAction.target == record.source_ip)
        )
        .order_by(MitigationAction.id.desc())
        .first()
    )
    if not action:
        raise HTTPException(status_code=404, detail="No mitigation action found for this incident.")

    res = rollback_host_block(action.id)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("message", "Rollback failed."))

    if record:
        record.mitigated = False
        record.status = "Rolled Back"
        record_audit_event(
            db,
            action="mitigation_rolled_back",
            category="mitigation",
            actor_email=current_user.email,
            actor_role=current_user.role,
            target_type="incident",
            target_id=str(incident_id),
            details={"action_id": action.id, "target": action.target},
        )
        db.commit()
        publish_event("incident_updated", {
            "id": record.id,
            "status": record.status,
            "mitigated": record.mitigated,
        })

    return res


@router.patch("/incidents/{incident_id}/status")
def update_incident_status(
    incident_id: int,
    payload: StatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    """Transition an incident lifecycle status and persist an audit trail."""
    allowed = {
        "Detected", "Analyzing", "Awaiting Review", "Investigating",
        "Approved", "Responding", "Contained", "Verified",
        "Resolved", "Dismissed", "Rejected", "Failed", "Rolled Back",
    }
    target_status = payload.status.strip()
    if target_status not in allowed:
        raise HTTPException(status_code=400, detail=f"Invalid incident status '{target_status}'.")

    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")

    prev_status = record.status
    record.status = target_status
    actor_email = current_user.email
    actor_role = current_user.role

    if payload.note and payload.note.strip():
        db.add(IncidentNote(
            incident_id=incident_id,
            author_email=actor_email,
            note=payload.note.strip(),
        ))

    record_audit_event(
        db,
        action="incident_status_updated",
        category="incidents",
        actor_email=actor_email,
        actor_role=actor_role,
        target_type="incident",
        target_id=str(incident_id),
        details={"from": prev_status, "to": target_status, "note": payload.note},
    )
    db.commit()
    db.refresh(record)

    publish_event("incident_updated", {
        "id": record.id,
        "status": record.status,
        "mitigated": record.mitigated,
        "previous_status": prev_status,
    })
    summary = _to_summary(record)
    summary["incident_id"] = record.id
    return summary


@router.get("/incidents/{incident_id}/notes")
def list_incident_notes(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")
    notes = (
        db.query(IncidentNote)
        .filter(IncidentNote.incident_id == incident_id)
        .order_by(IncidentNote.created_at.desc())
        .all()
    )
    return [
        {
            "id": n.id,
            "incident_id": n.incident_id,
            "author_email": n.author_email,
            "note": n.note,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in notes
    ]


@router.post("/incidents/{incident_id}/notes")
def add_incident_note(
    incident_id: int,
    payload: IncidentNoteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role("analyst")),
) -> dict[str, Any]:
    text = payload.note.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Note content cannot be empty.")
    record = db.query(IncidentRecord).filter(IncidentRecord.id == incident_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Incident not found.")

    actor_email = current_user.email
    actor_role = current_user.role
    entry = IncidentNote(incident_id=incident_id, author_email=actor_email, note=text)
    db.add(entry)
    record_audit_event(
        db,
        action="incident_note_added",
        category="incident",
        actor_email=actor_email,
        actor_role=actor_role,
        target_type="incident",
        target_id=str(incident_id),
    )
    db.commit()
    db.refresh(entry)
    return {
        "id": entry.id,
        "incident_id": entry.incident_id,
        "author_email": entry.author_email,
        "note": entry.note,
        "created_at": entry.created_at.isoformat() if entry.created_at else None,
    }


# ── helpers ────────────────────────────────────────────────────────────────────


def _normalize_risk_score(raw_score: float | None, risk_label: str | None) -> float:
    score = float(raw_score or 0.0)
    if 0.0 < score <= 1.0 and (risk_label or "") in ("Medium", "High", "Critical"):
        return round(score * 100.0, 2)
    return round(score, 2)


def _to_summary(r: IncidentRecord) -> dict[str, Any]:
    return {
        "id": r.id,
        "request_id": r.request_id,
        "run_id": getattr(r, "run_id", None),
        "timestamp": r.timestamp.isoformat() if r.timestamp else None,
        "source_ip": r.source_ip,
        "destination_ip": getattr(r, "destination_ip", None),
        "protocol": getattr(r, "protocol", None),
        "attack_type": r.attack_type,
        "risk_label": r.risk_label,
        "risk_score": _normalize_risk_score(r.risk_score, r.risk_label),
        "confidence": r.confidence,
        "status": getattr(r, "status", "Awaiting Review"),
        "mitigated": r.mitigated,
        "source": r.source,
        "evidence_summary": r.evidence_summary,
        "pipeline_latency_ms": r.pipeline_latency_ms,
        "occurrence_count": getattr(r, "occurrence_count", 1) or 1,
        "last_seen_at": r.last_seen_at.isoformat() if getattr(r, "last_seen_at", None) else None,
    }
