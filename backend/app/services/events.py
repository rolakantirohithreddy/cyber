"""
Real-time Event Bus for KRONOS.

Provides an in-memory pub/sub broker supporting Server-Sent Events (SSE),
bounded ring-buffer persistence for reconnection recovery, and thread-safe
event publication from any thread or async coroutine.
"""

import asyncio
import json
import logging
import threading
from collections import deque
from datetime import datetime, timezone
from typing import Any, AsyncGenerator

logger = logging.getLogger("kronos.events")

# Bounded buffer size for recent event recovery
MAX_EVENT_HISTORY = 200

# Global lock and registry for SSE subscriber queues
_subscribers_lock = threading.Lock()
_subscribers: set[asyncio.Queue] = set()

# Ring buffer for recent events
_event_history: deque[dict[str, Any]] = deque(maxlen=MAX_EVENT_HISTORY)
_event_counter: int = 0
_counter_lock = threading.Lock()


def get_next_event_id() -> int:
    """Generate monotonically increasing event IDs."""
    global _event_counter
    with _counter_lock:
        _event_counter += 1
        return _event_counter


def publish_event(event_type: str, data: dict[str, Any]) -> dict[str, Any]:
    """
    Publish an event to all active SSE subscribers and append to history buffer.
    Thread-safe; can be called from worker threads, background tasks, or request handlers.
    """
    event_id = get_next_event_id()
    now_iso = datetime.now(timezone.utc).isoformat()
    
    event_payload = {
        "id": event_id,
        "event": event_type,
        "data": data,
        "timestamp": now_iso,
    }

    # Store in history
    with _subscribers_lock:
        _event_history.append(event_payload)
        subscribers_snapshot = list(_subscribers)

    # Dispatch to all subscriber queues (thread-safe)
    for q in subscribers_snapshot:
        try:
            q.put_nowait(event_payload)
        except asyncio.QueueFull:
            logger.warning("Subscriber queue full; dropping event %d", event_id)
        except Exception as e:
            logger.debug("Failed to deliver event %d to subscriber: %s", event_id, e)

    return event_payload


def get_recent_events(limit: int = 50, after_id: int | None = None) -> list[dict[str, Any]]:
    """Retrieve recent events from the history buffer, optionally filtering after an event ID."""
    with _subscribers_lock:
        events = list(_event_history)

    if after_id is not None:
        events = [e for e in events if e["id"] > after_id]

    if limit and limit > 0:
        events = events[-limit:]

    return events


async def event_generator(
    last_event_id: int | None = None,
    heartbeat_interval: float = 15.0,
) -> AsyncGenerator[str, None]:
    """
    Async generator yielding Server-Sent Events formatted strings.
    Replays missed events from last_event_id if available.
    """
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=100)

    with _subscribers_lock:
        _subscribers.add(queue)

    try:
        # Immediately confirm connection so browser EventSource triggers onopen without delay
        yield ": initial_connected\n\n"
        yield _format_sse(
            get_next_event_id(),
            "system",
            {
                "status": "connected",
                "message": "KRONOS real-time event bus connected",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )

        # Replay missed events if requested
        if last_event_id is not None:
            missed = get_recent_events(limit=MAX_EVENT_HISTORY, after_id=last_event_id)
            for evt in missed:
                yield _format_sse(evt["id"], evt["event"], evt["data"])

        while True:
            try:
                # Wait for next event or heartbeat timeout
                evt = await asyncio.wait_for(queue.get(), timeout=heartbeat_interval)
                yield _format_sse(evt["id"], evt["event"], evt["data"])
            except asyncio.TimeoutError:
                # Emit named heartbeat event so browser EventSource resets idle timer cleanly
                yield _format_sse(
                    get_next_event_id(),
                    "heartbeat",
                    {"status": "alive", "timestamp": datetime.now(timezone.utc).isoformat()},
                )
                yield ": keepalive\n\n"
    except asyncio.CancelledError:
        logger.debug("SSE client connection closed")
    finally:
        with _subscribers_lock:
            _subscribers.discard(queue)


def _format_sse(event_id: int, event_type: str, data: Any) -> str:
    """Format an SSE message block."""
    json_str = json.dumps(data, default=str)
    return f"id: {event_id}\nevent: {event_type}\ndata: {json_str}\n\n"
