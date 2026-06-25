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


class StreamManager:
    """Manages SSE streams for generation tasks.

    In production, this would use Redis pub/sub for multi-process support.
    For MVP, we use asyncio.Queue for single-process streaming.
    """

    def __init__(self):
        self._streams: dict[str, asyncio.Queue] = {}

    def create_stream(self, task_id: str) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue()
        self._streams[task_id] = queue
        logger.info("stream_created", task_id=task_id)
        return queue

    def get_stream(self, task_id: str) -> asyncio.Queue | None:
        return self._streams.get(task_id)

    def remove_stream(self, task_id: str) -> None:
        self._streams.pop(task_id, None)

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

    async def _emit(self, task_id: str, event: SSEEvent) -> None:
        queue = self.get_stream(task_id)
        if queue:
            await queue.put(event)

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
