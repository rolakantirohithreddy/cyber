"""
Router for KRONOS AI SOC Assistant.

Provides:
- Context-aware chat grounded in live incidents, telemetry, and MITRE knowledge base
- Conversation lifecycle management (list, create, detail, delete)
- SSE streaming response for real-time assistant responses
- Provider status reporting (Gemini vs Grounded Offline Fallback)
"""

import asyncio
import json
import logging
import time
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.models.user import ChatConversation, ChatMessage as DBChatMessage, User, get_db
from app.services.auth_service import get_current_user, get_user_from_token
from app.services.intelligence.llm_provider import get_llm_provider, sanitize_prompt

logger = logging.getLogger("kronos.assistant")

router = APIRouter(prefix="/assistant", tags=["assistant"])


# ── Schemas ────────────────────────────────────────────────────────────────────


class ChatMessageSchema(BaseModel):
    role: str = Field(..., description="'user' or 'assistant' or 'model'")
    content: str = Field(..., description="Message text")


class ChatContext(BaseModel):
    current_page: str | None = None
    active_incident_id: int | None = None
    selected_device_id: int | None = None


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, description="Analyst prompt or question")
    conversation_id: str | None = Field(default=None, description="Optional UUID to persist conversation")
    history: list[ChatMessageSchema] = Field(default_factory=list, description="Recent conversation history")
    context: ChatContext | None = Field(default=None, description="Active UI context")


class ChatResponse(BaseModel):
    reply: str
    response: str
    provider: str = "offline_fallback"
    model: str | None = None
    used_fallback: bool = True
    fallback_reason: str | None = None
    sources: list[str] = Field(default_factory=list)
    latency_ms: float = 0.0
    conversation_id: str | None = None
    provider_status: dict[str, Any] | None = None


class ConversationCreate(BaseModel):
    title: str = Field(default="New SOC Consultation", max_length=100)


# ── Chat Endpoints ─────────────────────────────────────────────────────────────


@router.post("/chat", response_model=ChatResponse)
def assistant_chat(
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChatResponse:
    """Answer analyst questions grounded in recent incidents, telemetry, and MITRE knowledge base."""
    started = time.perf_counter()
    provider = get_llm_provider()

    history_dicts = [{"role": m.role, "content": m.content} for m in request.history]
    context_dict = request.context.model_dump() if request.context else {}

    conversation_id = request.conversation_id or str(uuid4())
    conv = db.query(ChatConversation).filter(ChatConversation.id == conversation_id).first()
    if conv and conv.user_id not in (None, current_user.id) and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied to another user's conversation.")
    if not conv:
        conv = ChatConversation(
            id=conversation_id,
            title=request.message.strip()[:60] or "SOC Consultation",
            user_id=current_user.id,
        )
        db.add(conv)
        db.commit()

    db.add(
        DBChatMessage(
            conversation_id=conversation_id,
            sender="user",
            content=request.message,
        )
    )
    db.commit()

    system_instruction = (
        "You are KRONOS AI SOC Analyst Assistant, an intelligent, grounded cybersecurity operations assistant. "
        "Provide factual, objective, evidence-based responses. Cite incident IDs, IP addresses, and MITRE ATT&CK techniques."
    )

    meta = provider.generate_with_metadata(
        prompt=request.message,
        system_instruction=system_instruction,
        history=history_dicts,
        context=context_dict,
        db=db,
    )
    reply = meta["text"]
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

    db.add(
        DBChatMessage(
            conversation_id=conversation_id,
            sender="assistant",
            content=reply,
            citations_json=json.dumps(meta.get("sources") or []),
        )
    )
    conv.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()

    return ChatResponse(
        reply=reply,
        response=reply,
        provider=meta.get("provider", "offline_fallback"),
        model=meta.get("model"),
        used_fallback=bool(meta.get("used_fallback", True)),
        fallback_reason=meta.get("fallback_reason"),
        sources=list(meta.get("sources") or []),
        latency_ms=latency_ms,
        conversation_id=conversation_id,
        provider_status=provider.get_status(),
    )


@router.get("/chat/stream")
async def assistant_chat_stream(
    message: str = Query(..., min_length=1),
    incident_id: int | None = Query(default=None),
    token: str | None = Query(default=None),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Stream assistant response tokens via Server-Sent Events."""
    raw_token = token
    if not raw_token and authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization[7:].strip()
    if not get_user_from_token(raw_token, db):
        raise HTTPException(status_code=401, detail="Authentication required.")

    provider = get_llm_provider()
    context = {"active_incident_id": incident_id} if incident_id else {}

    reply = provider.generate_response(
        prompt=message,
        system_instruction="You are KRONOS AI SOC Analyst Assistant.",
        context=context,
        db=db,
    )

    async def sse_tokens():
        # Stream word-by-word chunks for responsive UI experience
        words = reply.split(" ")
        for i, word in enumerate(words):
            chunk = word + (" " if i < len(words) - 1 else "")
            payload = json.dumps({"token": chunk})
            yield f"data: {payload}\n\n"
            await asyncio.sleep(0.02)
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        sse_tokens(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/provider/status")
def get_provider_status(
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Return the active AI intelligence provider status."""
    provider = get_llm_provider()
    return provider.get_status()


# ── Conversation Management Endpoints ──────────────────────────────────────────


@router.get("/conversations")
def list_conversations(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """List recent assistant chat sessions belonging to the authenticated user."""
    query = db.query(ChatConversation)
    if current_user.role != "admin":
        query = query.filter(
            (ChatConversation.user_id == current_user.id) | (ChatConversation.user_id.is_(None))
        )
    convs = query.order_by(ChatConversation.updated_at.desc()).limit(limit).all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        }
        for c in convs
    ]


@router.post("/conversations")
def create_conversation(
    body: ConversationCreate = ConversationCreate(),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Create a new chat conversation session."""
    conv_id = str(uuid4())
    conv = ChatConversation(id=conv_id, title=body.title, user_id=current_user.id)
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return {
        "id": conv.id,
        "title": conv.title,
        "created_at": conv.created_at.isoformat(),
    }


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Retrieve conversation details and message history."""
    conv = db.query(ChatConversation).filter(ChatConversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    if conv.user_id not in (None, current_user.id) and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied to another user's conversation.")

    messages = (
        db.query(DBChatMessage)
        .filter(DBChatMessage.conversation_id == conversation_id)
        .order_by(DBChatMessage.id.asc())
        .all()
    )

    return {
        "id": conv.id,
        "title": conv.title,
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
        "messages": [
            {
                "id": m.id,
                "sender": m.sender,
                "content": m.content,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in messages
        ],
    }


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Delete a chat conversation and all associated messages."""
    conv = db.query(ChatConversation).filter(ChatConversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    if conv.user_id not in (None, current_user.id) and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied to another user's conversation.")

    db.query(DBChatMessage).filter(DBChatMessage.conversation_id == conversation_id).delete()
    db.delete(conv)
    db.commit()

    return {"success": True, "message": f"Conversation {conversation_id} deleted."}
