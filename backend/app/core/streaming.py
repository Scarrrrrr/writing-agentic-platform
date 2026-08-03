"""SSE streaming manager for generation tasks."""

import asyncio
import json
from collections.abc import AsyncGenerator
from datetime import datetime, timezone

import structlog

logger = structlog.get_logger()


class SSEEvent:
    """Represents a single SSE event."""

    def __init__(self, event: str, data: dict):
        self.event = event
        self.data = data

    def to_sse(self) -> str:
        return f"event: {self.event}\ndata: {json.dumps(self.data, ensure_ascii=False)}\n\n"


# A reader that stops consuming (browser tab closed, network stall) must never
# grow the producer's memory without bound. Node-level runs stay far under this;
# a token stream hits it only when nobody is draining it, and then dropping the
# oldest tokens is strictly better than retaining the whole draft in RAM.
MAX_QUEUED_EVENTS = 512


class _Subscriber:
    """One connected SSE reader of a subscriber-owned stream."""

    __slots__ = ("queue", "include_tokens")

    def __init__(self, include_tokens: bool):
        self.queue: asyncio.Queue = asyncio.Queue(maxsize=MAX_QUEUED_EVENTS)
        self.include_tokens = include_tokens


class StreamManager:
    """Manages SSE streams for generation tasks.

    In production, this would use Redis pub/sub for multi-process support.
    For MVP, we use asyncio.Queue for single-process streaming.

    Two ownership models coexist:

    * **Producer-owned** (`create_stream`) — chapter generation registers a queue
      before it starts working, so tokens emitted before the client connects are
      buffered and a reconnect resumes where it left off.
    * **Subscriber-owned** (`subscribe_events`) — the queue exists only while a
      client is connected. With nobody listening, `_emit` discards events and the
      run costs no memory at all, which is what long background jobs need when
      the user is expected to navigate away.
    """

    def __init__(self):
        self._streams: dict[str, asyncio.Queue] = {}
        self._subscribers: dict[str, set[_Subscriber]] = {}

    def create_stream(self, task_id: str) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=MAX_QUEUED_EVENTS)
        self._streams[task_id] = queue
        logger.info("stream_created", task_id=task_id)
        return queue

    def get_stream(self, task_id: str) -> asyncio.Queue | None:
        return self._streams.get(task_id)

    def remove_stream(self, task_id: str) -> None:
        self._streams.pop(task_id, None)

    def has_subscribers(self, task_id: str) -> bool:
        return bool(self._subscribers.get(task_id))

    async def emit_node_start(self, task_id: str, node: str) -> None:
        await self._emit(task_id, SSEEvent("node_start", {
            "node": node,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }))

    async def emit_token(self, task_id: str, text: str, node: str = "write_draft") -> None:
        await self._emit(task_id, SSEEvent("token", {"text": text, "node": node}))

    async def emit_node_complete(self, task_id: str, node: str, output_preview: str = "") -> None:
        await self._emit(task_id, SSEEvent("node_complete", {
            "node": node,
            "output_preview": output_preview[:100],
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }))

    async def emit_interrupt(self, task_id: str, node: str, reason: str, state: dict | None = None) -> None:
        await self._emit(task_id, SSEEvent("interrupt", {
            "node": node,
            "reason": reason,
            "state": state or {},
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }))

    async def emit_complete(self, task_id: str, chapter_id: str, version: int, word_count: int) -> None:
        await self._emit(task_id, SSEEvent("complete", {
            "chapter_id": chapter_id,
            "version": version,
            "word_count": word_count,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }))

    async def emit_error(self, task_id: str, error_code: str, message: str, retryable: bool = False) -> None:
        await self._emit(task_id, SSEEvent("error", {
            "error_code": error_code,
            "message": message,
            "retryable": retryable,
        }))

    async def emit_heartbeat(self, task_id: str) -> None:
        await self._emit(task_id, SSEEvent("heartbeat", {"timestamp": datetime.now(timezone.utc).isoformat()}))

    async def close_stream(self, task_id: str) -> None:
        """Signal stream end by putting None sentinel."""
        queue = self.get_stream(task_id)
        if queue:
            await queue.put(None)
        for sub in tuple(self._subscribers.get(task_id, ())):
            self._offer(sub.queue, None, task_id)

    async def _emit(self, task_id: str, event: SSEEvent) -> None:
        queue = self.get_stream(task_id)
        if queue:
            self._offer(queue, event, task_id)
        for sub in tuple(self._subscribers.get(task_id, ())):
            if event.event == "token" and not sub.include_tokens:
                continue
            self._offer(sub.queue, event, task_id)

    @staticmethod
    def _offer(queue: asyncio.Queue, event: "SSEEvent | None", task_id: str) -> None:
        """Enqueue without ever blocking the generation pipeline.

        A blocking `put` would let a stalled reader stall the LLM loop itself.
        When the buffer is full the oldest event is dropped instead, so the
        newest state — and the terminal event — still reaches the client.
        """
        try:
            queue.put_nowait(event)
        except asyncio.QueueFull:
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:  # pragma: no cover - drained concurrently
                pass
            logger.warning("stream_buffer_full_dropped_event", task_id=task_id)
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:  # pragma: no cover - refilled concurrently
                pass

    async def subscribe_events(
        self, task_id: str, include_tokens: bool = False
    ) -> AsyncGenerator[str, None]:
        """Consume events over a queue that lives only as long as this client.

        Used by background jobs that keep no producer-side buffer: a late joiner
        sees events from the moment it connects onward, and a disconnect frees
        the buffer immediately.
        """
        sub = _Subscriber(include_tokens)
        self._subscribers.setdefault(task_id, set()).add(sub)
        logger.info("stream_subscribed", task_id=task_id)
        try:
            heartbeat_counter = 0
            while True:
                try:
                    event = await asyncio.wait_for(sub.queue.get(), timeout=15.0)
                except asyncio.TimeoutError:
                    heartbeat_counter += 1
                    yield SSEEvent(
                        "heartbeat", {"timestamp": datetime.now(timezone.utc).isoformat()}
                    ).to_sse()
                    if heartbeat_counter > 20:  # 5 minutes of no events
                        yield SSEEvent(
                            "error",
                            {"error_code": "STREAM_TIMEOUT", "message": "Stream timed out"},
                        ).to_sse()
                        break
                    continue

                if event is None:
                    break
                heartbeat_counter = 0
                yield event.to_sse()
                # Terminal events end the run: close instead of leaving the
                # client parked on a queue that will never fill again.
                if event.event in ("complete", "error"):
                    break
        finally:
            subs = self._subscribers.get(task_id)
            if subs is not None:
                subs.discard(sub)
                if not subs:
                    self._subscribers.pop(task_id, None)
            logger.info("stream_unsubscribed", task_id=task_id)

    async def stream_events(self, task_id: str) -> AsyncGenerator[str, None]:
        """Consume SSE events from a stream. Used by the SSE endpoint."""
        # The producer creates the stream synchronously before returning the
        # task id, but the SSE client may connect a hair earlier than the
        # producer registers it (or just after a reconnect). Wait briefly
        # before giving up so we don't surface a spurious "Stream not found".
        queue = self.get_stream(task_id)
        for _ in range(20):
            if queue is not None:
                break
            await asyncio.sleep(0.1)
            queue = self.get_stream(task_id)
        if queue is None:
            yield SSEEvent("error", {"error_code": "STREAM_NOT_FOUND", "message": "Stream not found"}).to_sse()
            return

        heartbeat_counter = 0
        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=15.0)
                if event is None:
                    break
                yield event.to_sse()
                heartbeat_counter = 0
            except asyncio.TimeoutError:
                heartbeat_counter += 1
                yield SSEEvent("heartbeat", {"timestamp": datetime.now(timezone.utc).isoformat()}).to_sse()
                if heartbeat_counter > 20:  # 5 minutes of no events
                    yield SSEEvent("error", {"error_code": "STREAM_TIMEOUT", "message": "Stream timed out"}).to_sse()
                    break


# Global singleton
stream_manager = StreamManager()
