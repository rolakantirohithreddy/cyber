"""
Traffic timeline router for KRONOS.
Exposes time-series telemetry samples and correlated incident markers.
"""

from datetime import datetime, timedelta, timezone
from typing import Any
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.models.user import IncidentRecord, TrafficSample, User, get_db
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/traffic", tags=["traffic"])


@router.get("/timeline")
def get_traffic_timeline(
    minutes: int = Query(default=15, ge=1, le=1440, description="Time window in minutes"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Return time-ordered traffic samples (packet_rate, risk_score) and correlated
    incident markers within the specified time window.
    """
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    cutoff = now - timedelta(minutes=minutes)

    # 1. Fetch traffic samples within window
    samples_query = (
        db.query(TrafficSample)
        .filter(TrafficSample.timestamp >= cutoff)
        .order_by(TrafficSample.timestamp.asc())
        .all()
    )

    # If recent samples are sparse (< 8), also grab the most recent samples up to 60 items
    # so the chart has adequate visual density even right after server restart
    if len(samples_query) < 8:
        recent_fallback = (
            db.query(TrafficSample)
            .order_by(TrafficSample.timestamp.desc())
            .limit(30)
            .all()
        )
        if recent_fallback:
            # Merge and sort ascending
            sample_ids = {s.id for s in samples_query}
            for s in reversed(recent_fallback):
                if s.id not in sample_ids:
                    samples_query.append(s)
            samples_query.sort(key=lambda s: s.timestamp)

    # 2. Fetch incidents within window (or correlated with the sample range)
    earliest_time = samples_query[0].timestamp if samples_query else cutoff
    incidents_query = (
        db.query(IncidentRecord)
        .filter(IncidentRecord.timestamp >= min(cutoff, earliest_time))
        .order_by(IncidentRecord.timestamp.asc())
        .all()
    )

    formatted_samples = [
        {
            "id": s.id,
            "timestamp": s.timestamp.isoformat(),
            "source_ip": s.source_ip,
            "packet_rate": round(float(s.packet_rate), 2),
            "risk_score": round(float(s.risk_score), 2),
            "prediction": s.prediction,
        }
        for s in samples_query
    ]

    formatted_incidents = [
        {
            "id": inc.id,
            "request_id": inc.request_id,
            "timestamp": inc.timestamp.isoformat() if inc.timestamp else None,
            "source_ip": inc.source_ip,
            "attack_type": inc.attack_type,
            "risk_label": inc.risk_label,
            "risk_score": inc.risk_score,
            "confidence": inc.confidence,
            "mitigated": inc.mitigated,
        }
        for inc in incidents_query
    ]

    return {
        "window_minutes": minutes,
        "sample_count": len(formatted_samples),
        "incident_count": len(formatted_incidents),
        "samples": formatted_samples,
        "incidents": formatted_incidents,
    }


@router.get("/analytics")
def get_traffic_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Return comprehensive aggregate traffic and detection analytics:
    Severity distribution, status breakdown, top attack vectors, and latency metrics.
    """
    from sqlalchemy import func

    # 1. Total counts
    total_samples = db.query(func.count(TrafficSample.id)).scalar() or 0
    total_incidents = db.query(func.count(IncidentRecord.id)).scalar() or 0
    mitigated_incidents = (
        db.query(func.count(IncidentRecord.id))
        .filter(IncidentRecord.mitigated.is_(True))
        .scalar()
        or 0
    )

    # 2. Severity distribution
    severity_rows = (
        db.query(IncidentRecord.risk_label, func.count(IncidentRecord.id))
        .group_by(IncidentRecord.risk_label)
        .all()
    )
    severity_dist = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    for label, count in severity_rows:
        if label in severity_dist:
            severity_dist[label] = count

    # 3. Status distribution
    status_rows = (
        db.query(IncidentRecord.status, func.count(IncidentRecord.id))
        .group_by(IncidentRecord.status)
        .all()
    )
    status_dist = {str(status or "Awaiting Review"): count for status, count in status_rows}

    # 4. Top attack vectors
    attack_rows = (
        db.query(IncidentRecord.attack_type, func.count(IncidentRecord.id))
        .group_by(IncidentRecord.attack_type)
        .order_by(func.count(IncidentRecord.id).desc())
        .limit(6)
        .all()
    )
    top_attacks = [{"attack_type": a_type, "count": cnt} for a_type, cnt in attack_rows]

    # 5. Packet rate metrics
    avg_rate = db.query(func.avg(TrafficSample.packet_rate)).scalar() or 0.0
    max_rate = db.query(func.max(TrafficSample.packet_rate)).scalar() or 0.0

    # 6. Pipeline latency metrics
    avg_latency = db.query(func.avg(IncidentRecord.pipeline_latency_ms)).scalar() or 0.0
    max_latency = db.query(func.max(IncidentRecord.pipeline_latency_ms)).scalar() or 0.0
    min_latency = db.query(func.min(IncidentRecord.pipeline_latency_ms)).scalar() or 0.0

    return {
        "total_traffic_samples": total_samples,
        "total_incidents": total_incidents,
        "mitigated_incidents": mitigated_incidents,
        "severity_distribution": severity_dist,
        "status_distribution": status_dist,
        "top_attack_vectors": top_attacks,
        "traffic_rates": {
            "average_packet_rate": round(float(avg_rate), 2),
            "peak_packet_rate": round(float(max_rate), 2),
        },
        "pipeline_latencies_ms": {
            "average": round(float(avg_latency), 2),
            "minimum": round(float(min_latency), 2),
            "maximum": round(float(max_latency), 2),
        },
    }
