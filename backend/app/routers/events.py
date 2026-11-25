"""
Real-Time Event Stream Router for KRONOS.

Provides authenticated Server-Sent Events (SSE) endpoint at /events/stream,
heartbeats, reconnection catch-up, and recent event history retrieval.
"""

from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.models.user import User, get_db
from app.services.auth_service import get_current_user, get_user_from_token, require_role
from app.services.events import event_generator, get_recent_events, publish_event

router = APIRouter(prefix="/events", tags=["events"])


@router.get("/stream")
async def stream_events(
    last_event_id_header: int | None = Header(default=None, alias="Last-Event-ID"),
    last_event_id_query: int | None = Query(default=None, alias="last_event_id"),
    token: str | None = Query(default=None),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """
    Authenticated Server-Sent Events (SSE) real-time event stream.
    Supports Bearer token in Authorization header or ?token= for browser EventSource.
    """
    raw_token = token
    if not raw_token and authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization[7:].strip()

    user = get_user_from_token(raw_token, db)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required for SSE stream.")

    last_id = last_event_id_query if last_event_id_query is not None else last_event_id_header
    return StreamingResponse(
        event_generator(last_event_id=last_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/recent")
def recent_events(
    limit: int = Query(default=50, ge=1, le=200),
    after_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Retrieve recent events from the in-memory ring buffer."""
    return get_recent_events(limit=limit, after_id=after_id)


@router.post("/broadcast")
def broadcast_event(
    event_type: str,
    data: dict[str, Any],
    admin_user: User = Depends(require_role("admin")),
) -> dict[str, Any]:
    """Publish a custom event to all active real-time subscribers (Admin only)."""
    return publish_event(event_type=event_type, data=data)
