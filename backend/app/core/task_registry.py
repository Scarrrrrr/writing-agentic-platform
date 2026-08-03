"""Registry of in-flight generation coroutines.

Generation runs as a bare `asyncio.create_task`, which leaves nothing to grab
hold of later. Cancelling only the database row would stop the UI from showing
progress while the LLM loop kept burning tokens and eventually overwrote the
row with a completed status. Keeping the handle lets a cancel request actually
interrupt the work.

Single-process only, like the SSE stream manager: a multi-worker deployment
would need the same signal over Redis.
"""

import asyncio

import structlog

logger = structlog.get_logger()


class TaskRegistry:
    def __init__(self):
        self._running: dict[str, asyncio.Task] = {}

    def register(self, task_id: str, runner: asyncio.Task) -> None:
        self._running[task_id] = runner
        # Self-cleaning: covers completion, failure and cancellation alike.
        runner.add_done_callback(lambda _: self._running.pop(task_id, None))

    def cancel(self, task_id: str) -> bool:
        """Interrupt the coroutine for `task_id`. False if nothing is running.

        A miss is normal and not an error: the task may have finished moments
        ago, or belong to a previous process that has since restarted.
        """
        runner = self._running.get(task_id)
        if runner is None or runner.done():
            return False
        runner.cancel()
        logger.info("generation_task_cancel_requested", task_id=task_id)
        return True

    def is_running(self, task_id: str) -> bool:
        runner = self._running.get(task_id)
        return runner is not None and not runner.done()


task_registry = TaskRegistry()
