import enum
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional


class JobStatus(str, enum.Enum):
    pending = "PENDING"
    running = "RUNNING"
    completed = "COMPLETED"
    failed = "FAILED"
    cancelled = "CANCELLED"


class TaskStatus(str, enum.Enum):
    queued = "QUEUED"
    running = "RUNNING"
    succeeded = "SUCCEEDED"
    failed = "FAILED"
    cancelled = "CANCELLED"


class Strategy(str, enum.Enum):
    fifo = "FIFO"
    short_first = "SHORT_FIRST"


@dataclass
class Job:
    """A batch job grouping multiple file-processing tasks."""

    id: str
    name: str
    task_type: str
    input_dir: Path
    output_dir: Path
    strategy: Strategy
    status: JobStatus = JobStatus.pending


@dataclass
class Task:
    """A single file-processing task within a job."""

    id: str
    job_id: str
    input_path: Path
    output_path: Path
    estimated_tokens: int
    status: TaskStatus = TaskStatus.queued
    attempts: int = 0
    last_error: Optional[str] = None


@dataclass
class InMemoryStore:
    """Very simple in-memory storage for jobs and tasks.

    For hackathon / prototype purposes. In a real system this would be replaced
    with a database or durable storage layer.
    """

    jobs: Dict[str, Job] = field(default_factory=dict)
    tasks: Dict[str, Task] = field(default_factory=dict)

    def create_job(
        self,
        name: str,
        task_type: str,
        input_dir: Path,
        output_dir: Path,
        strategy: Strategy,
    ) -> Job:
        job_id = str(uuid.uuid4())
        job = Job(
            id=job_id,
            name=name,
            task_type=task_type,
            input_dir=input_dir,
            output_dir=output_dir,
            strategy=strategy,
        )
        self.jobs[job_id] = job
        return job

    def add_tasks(self, tasks: List[Task]) -> None:
        for task in tasks:
            self.tasks[task.id] = task

    def list_tasks_for_job(self, job_id: str) -> List[Task]:
        return [t for t in self.tasks.values() if t.job_id == job_id]


store = InMemoryStore()

