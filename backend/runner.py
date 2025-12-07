import asyncio
from pathlib import Path
from typing import List, Optional

from .config import settings
from .models import Job, JobStatus, Strategy, Task, TaskStatus, store
from .parallax_client import generate_chat_completion
from .scheduler import select_next_tasks


def _estimate_tokens_for_file(path: Path) -> int:
    """Very rough token estimate based on file size. Good enough for scheduling."""
    try:
        size_bytes = path.stat().st_size
    except FileNotFoundError:
        return 0
    # Roughly assume 4 bytes per token
    return max(1, size_bytes // 4)


def create_tasks_for_job(job: Job) -> List[Task]:
    """Scan input_dir and create one Task per file."""
    tasks: List[Task] = []
    for path in job.input_dir.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(job.input_dir)
        out_path = job.output_dir / rel
        estimated = _estimate_tokens_for_file(path)
        task = Task(
            id=f"{job.id}:{rel}",
            job_id=job.id,
            input_path=path,
            output_path=out_path,
            estimated_tokens=estimated,
        )
        tasks.append(task)
    store.add_tasks(tasks)
    return tasks


async def _run_single_task(task: Task, job: Job, model: Optional[str] = None) -> None:
    task.status = TaskStatus.running
    task.attempts += 1

    try:
        task.input_path.parent.mkdir(parents=True, exist_ok=True)
        text = task.input_path.read_text(encoding="utf-8")
    except Exception as exc:  # noqa: BLE001
        task.status = TaskStatus.failed
        task.last_error = f"Failed to read file: {exc}"
        return

    # Very simple prompt; in a real app you'd switch on job.task_type
    messages = [
        {"role": "system", "content": f"Batch task: {job.task_type}"},
        {"role": "user", "content": text},
    ]

    try:
        output = await generate_chat_completion(messages=messages, model=model)
        task.output_path.parent.mkdir(parents=True, exist_ok=True)
        task.output_path.write_text(output, encoding="utf-8")
        task.status = TaskStatus.succeeded
        task.last_error = None
    except Exception as exc:  # noqa: BLE001
        task.status = TaskStatus.failed
        task.last_error = str(exc)


async def run_job(job: Job, model: Optional[str] = None) -> None:
    """Main loop to run a job until all tasks finish."""
    job.status = JobStatus.running
    create_tasks_for_job(job)

    semaphore = asyncio.Semaphore(settings.max_concurrent_tasks)
    # Simple loop: keep selecting next tasks until no queued tasks remain.
    while True:
        all_tasks = store.list_tasks_for_job(job.id)
        queued = [t for t in all_tasks if t.status == TaskStatus.queued]
        running = [t for t in all_tasks if t.status == TaskStatus.running]

        if not queued and not running:
            break

        to_dispatch = select_next_tasks(
            pending_tasks=all_tasks,
            strategy=job.strategy,
            max_to_select=settings.max_concurrent_tasks - len(running),
        )
        coros = []
        for task in to_dispatch:
            await semaphore.acquire()

            async def _wrap(t: Task) -> None:
                try:
                    await _run_single_task(t, job, model=model)
                finally:
                    semaphore.release()

            coros.append(_wrap(task))

        if coros:
            await asyncio.gather(*coros)
        else:
            # Nothing to dispatch right now; small sleep to avoid busy loop.
            await asyncio.sleep(0.1)

    # Final status aggregation
    all_tasks = store.list_tasks_for_job(job.id)
    if any(t.status == TaskStatus.failed for t in all_tasks):
        job.status = JobStatus.failed
    else:
        job.status = JobStatus.completed

