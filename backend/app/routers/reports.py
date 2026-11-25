"""Router for SOC PDF summary reports."""

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.models.user import IncidentRecord, User, get_db
from app.services.auth_service import get_current_user
from app.services.report_service import generate_session_summary_pdf

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/session-summary")
def get_session_summary_report(
    format: str = Query(default="pdf"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """Download executive session summary report as a PDF."""
    records = db.query(IncidentRecord).order_by(IncidentRecord.id.desc()).all()
    pdf_bytes = generate_session_summary_pdf(records)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="kronos-session-summary.pdf"',
        },
    )
