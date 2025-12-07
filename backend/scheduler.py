from typing import List, Sequence

from .models import Strategy, Task, TaskStatus


def select_next_tasks(
    pending_tasks: Sequence[Task],
    strategy: Strategy,
    max_to_select: int,
) -> List[Task]:
    """Return up to max_to_select tasks to dispatch according to the strategy."""
    # Only consider tasks that are queued
    candidates = [t for t in pending_tasks if t.status == TaskStatus.queued]
    if not candidates or max_to_select <= 0:
        return []

    if strategy == Strategy.short_first:
        # Sort by estimated token count (smallest first)
        candidates.sort(key=lambda t: t.estimated_tokens)
    else:
        # FIFO: keep existing order (by creation time / insertion order)
        # Our in-memory store preserves insertion order, so just use as-is.
        pass

    return list(candidates[:max_to_select])

