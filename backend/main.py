from collections import Counter
from pathlib import Path
from typing import List, Optional

import asyncio
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .config import settings
from .models import Job, JobStatus, Strategy, Task, TaskStatus, store
from .runner import run_job


app = FastAPI(title="Parallax Batch Scheduler", version="0.1.0")


class CreateJobRequest(BaseModel):
    name: str
    task_type: str
    input_dir: str
    output_dir: str
    strategy: Strategy = Strategy.short_first
    model: Optional[str] = None


class TaskSummary(BaseModel):
    total: int
    queued: int
    running: int
    succeeded: int
    failed: int
    cancelled: int


class JobResponse(BaseModel):
    id: str
    name: str
    task_type: str
    input_dir: str
    output_dir: str
    strategy: Strategy
    status: JobStatus
    task_summary: TaskSummary


class TaskResponse(BaseModel):
    id: str
    job_id: str
    input_path: str
    output_path: str
    estimated_tokens: int
    status: TaskStatus
    attempts: int
    last_error: Optional[str]


def _ensure_in_workspace(path_str: str) -> Path:
    """Resolve a path under workspace_root and reject escapes."""
    workspace_root = settings.workspace_root.resolve()
    candidate = (workspace_root / path_str).resolve()
    try:
        candidate.relative_to(workspace_root)
    except ValueError:
        raise HTTPException(status_code=400, detail="Path must stay within workspace_root")
    return candidate


def _task_summary_for_job(job_id: str) -> TaskSummary:
    tasks = store.list_tasks_for_job(job_id)
    counts = Counter(t.status for t in tasks)
    return TaskSummary(
        total=len(tasks),
        queued=counts.get(TaskStatus.queued, 0),
        running=counts.get(TaskStatus.running, 0),
        succeeded=counts.get(TaskStatus.succeeded, 0),
        failed=counts.get(TaskStatus.failed, 0),
        cancelled=counts.get(TaskStatus.cancelled, 0),
    )


def _job_to_response(job: Job) -> JobResponse:
    return JobResponse(
        id=job.id,
        name=job.name,
        task_type=job.task_type,
        input_dir=str(job.input_dir),
        output_dir=str(job.output_dir),
        strategy=job.strategy,
        status=job.status,
        task_summary=_task_summary_for_job(job.id),
    )


def _task_to_response(task: Task) -> TaskResponse:
    return TaskResponse(
        id=task.id,
        job_id=task.job_id,
        input_path=str(task.input_path),
        output_path=str(task.output_path),
        estimated_tokens=task.estimated_tokens,
        status=task.status,
        attempts=task.attempts,
        last_error=task.last_error,
    )


@app.post("/jobs", response_model=JobResponse)
async def create_job(req: CreateJobRequest) -> JobResponse:
    input_dir = _ensure_in_workspace(req.input_dir)
    output_dir = _ensure_in_workspace(req.output_dir)

    if not input_dir.exists() or not input_dir.is_dir():
        raise HTTPException(status_code=400, detail="input_dir must be an existing directory")

    output_dir.mkdir(parents=True, exist_ok=True)

    job = store.create_job(
        name=req.name,
        task_type=req.task_type,
        input_dir=input_dir,
        output_dir=output_dir,
        strategy=req.strategy,
    )

    # Kick off background job execution
    asyncio.create_task(run_job(job, model=req.model))
    return _job_to_response(job)


@app.get("/jobs", response_model=List[JobResponse])
async def list_jobs() -> List[JobResponse]:
    return [_job_to_response(j) for j in store.jobs.values()]


@app.get("/jobs/{job_id}", response_model=JobResponse)
async def get_job(job_id: str) -> JobResponse:
    job = store.jobs.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return _job_to_response(job)


@app.get("/jobs/{job_id}/tasks", response_model=List[TaskResponse])
async def list_tasks(job_id: str) -> List[TaskResponse]:
    if job_id not in store.jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    tasks = store.list_tasks_for_job(job_id)
    return [_task_to_response(t) for t in tasks]


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "parallax_base_url": settings.parallax_base_url}
