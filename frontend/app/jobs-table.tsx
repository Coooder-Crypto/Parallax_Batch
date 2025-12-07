"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type TaskSummary = {
  total: number;
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  cancelled: number;
};

type Job = {
  id: string;
  name: string;
  task_type: string;
  input_dir: string;
  output_dir: string;
  strategy: string;
  status: string;
  task_summary: TaskSummary;
};

type Task = {
  id: string;
  job_id: string;
  input_path: string;
  output_path: string;
  estimated_tokens: number;
  status: string;
  attempts: number;
  last_error?: string | null;
};

const strategyOptions = [
  { value: "SHORT_FIRST", label: "Shortest first" },
  { value: "FIFO", label: "FIFO" },
];

const zeroSummary: TaskSummary = {
  total: 0,
  queued: 0,
  running: 0,
  succeeded: 0,
  failed: 0,
  cancelled: 0,
};

const statusStyles: Record<string, { bg: string; color: string }> = {
  PENDING: { bg: "rgba(148, 163, 184, 0.2)", color: "#e2e8f0" },
  RUNNING: { bg: "rgba(125, 240, 176, 0.2)", color: "#7df0b0" },
  COMPLETED: { bg: "rgba(110, 231, 183, 0.2)", color: "#6ee7b7" },
  SUCCEEDED: { bg: "rgba(110, 231, 183, 0.2)", color: "#6ee7b7" },
  FAILED: { bg: "rgba(248, 113, 113, 0.2)", color: "#fca5a5" },
  CANCELLED: { bg: "rgba(251, 191, 36, 0.2)", color: "#fcd34d" },
  QUEUED: { bg: "rgba(96, 165, 250, 0.18)", color: "#bfdbfe" },
};

function StatusPill({ value }: { value: string }) {
  const tone =
    statusStyles[value] ||
    ({
      bg: "rgba(148, 163, 184, 0.2)",
      color: "#e2e8f0",
    } as const);

  return (
    <span className="pill" style={{ backgroundColor: tone.bg, color: tone.color }}>
      {value}
    </span>
  );
}

function Progress({ summary }: { summary: TaskSummary }) {
  const percent = summary.total ? Math.round((summary.succeeded / summary.total) * 100) : 0;
  const inFlight = summary.running + summary.queued;
  return (
    <div className="progress">
      <div className="progress-meta">
        <span>Progress</span>
        <span>{percent}%</span>
      </div>
      <div className="progress-rail">
        <span className="progress-meter" style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      <p className="muted">
        {summary.succeeded} done · {inFlight} in flight · {summary.failed} failed
      </p>
    </div>
  );
}

export default function JobsTable() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "Document cleanup",
    task_type: "summarize",
    input_dir: "examples/input",
    output_dir: "examples/output",
    strategy: "SHORT_FIRST",
    model: "",
  });

  const selectedJob = useMemo(
    () => jobs.find((job) => job.id === selectedJobId) ?? null,
    [jobs, selectedJobId],
  );
  const summary = selectedJob?.task_summary ?? zeroSummary;

  const fetchJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/jobs", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch jobs");
      const data: Job[] = await res.json();
      setJobs(data);
      setSelectedJobId((prev) => {
        if (prev && data.some((job) => job.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
      setError(null);
    } catch (err) {
      setError("Backend is not reachable on http://localhost:4000.");
    }
  }, []);

  const fetchTasks = useCallback(async (jobId: string) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}/tasks`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data: Task[] = await res.json();
      setTasks(data);
    } catch {
      setTasks([]);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
    const id = setInterval(fetchJobs, 2500);
    return () => clearInterval(id);
  }, [fetchJobs]);

  useEffect(() => {
    if (!selectedJobId) {
      setTasks([]);
      return;
    }
    fetchTasks(selectedJobId);
    const id = setInterval(() => fetchTasks(selectedJobId), 2200);
    return () => clearInterval(id);
  }, [selectedJobId, fetchTasks]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.input_dir.trim() || !form.output_dir.trim()) {
      setError("Input and output directories are required.");
      return;
    }

    setCreating(true);
    setError(null);
    const payload: Record<string, string> = {
      name: form.name.trim() || "Untitled job",
      task_type: form.task_type.trim() || "general",
      input_dir: form.input_dir.trim(),
      output_dir: form.output_dir.trim(),
      strategy: form.strategy,
    };
    if (form.model.trim()) payload.model = form.model.trim();

    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as Job | null;
      if (!res.ok || !data) {
        throw new Error((data as any)?.detail || (data as any)?.error || "Failed to create job");
      }
      setJobs((prev) => [data, ...prev.filter((job) => job.id !== data.id)]);
      setSelectedJobId(data.id);
      setTasks([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create job");
    } finally {
      setCreating(false);
    }
  };

  const summaryCards = [
    { label: "Queued", value: summary.queued },
    { label: "Running", value: summary.running },
    { label: "Succeeded", value: summary.succeeded },
    { label: "Failed", value: summary.failed },
  ];

  return (
    <div className="stack">
      {error && <div className="error-banner">{error}</div>}

      <div className="grid job-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow small">Create a batch</p>
              <h2>Point the runner at a folder</h2>
              <p className="muted">
                Launch jobs against your Parallax node; paths are resolved under the workspace root.
              </p>
            </div>
          </div>

          <form className="form" onSubmit={handleCreate}>
            <div className="field">
              <label>Job name</label>
              <input
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="My nightly cleanup"
              />
            </div>

            <div className="field">
              <label>Task type (becomes the system prompt)</label>
              <input
                value={form.task_type}
                onChange={(e) => setForm((prev) => ({ ...prev, task_type: e.target.value }))}
                placeholder="summarize"
              />
            </div>

            <div className="field two-col">
              <div>
                <label>Input directory</label>
                <input
                  value={form.input_dir}
                  onChange={(e) => setForm((prev) => ({ ...prev, input_dir: e.target.value }))}
                  placeholder="examples/input"
                />
              </div>
              <div>
                <label>Output directory</label>
                <input
                  value={form.output_dir}
                  onChange={(e) => setForm((prev) => ({ ...prev, output_dir: e.target.value }))}
                  placeholder="examples/output"
                />
              </div>
            </div>

            <div className="field two-col">
              <div>
                <label>Strategy</label>
                <select
                  value={form.strategy}
                  onChange={(e) => setForm((prev) => ({ ...prev, strategy: e.target.value }))}
                >
                  {strategyOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label>Model (optional)</label>
                <input
                  value={form.model}
                  onChange={(e) => setForm((prev) => ({ ...prev, model: e.target.value }))}
                  placeholder="leave empty to use Parallax default"
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="primary" disabled={creating}>
                {creating ? "Creating…" : "Launch job"}
              </button>
              <p className="muted">This calls the FastAPI backend at POST /jobs.</p>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow small">Monitor</p>
              <h2>{selectedJob?.name ?? "No job selected"}</h2>
              <p className="muted">
                {selectedJob
                  ? `${summary.total || 0} tasks · ${selectedJob.strategy} · ${selectedJob.task_type}`
                  : "Select a job from the table to see its tasks."}
              </p>
            </div>
            {selectedJob && <StatusPill value={selectedJob.status} />}
          </div>

          <Progress summary={summary} />

          <div className="summary-grid">
            {summaryCards.map((card) => (
              <div key={card.label} className="summary-card">
                <p className="muted">{card.label}</p>
                <p className="summary-value">{card.value}</p>
              </div>
            ))}
          </div>

          {selectedJob && (
            <div className="paths">
              <div>
                <p className="muted">Input</p>
                <p className="path">{selectedJob.input_dir}</p>
              </div>
              <div>
                <p className="muted">Output</p>
                <p className="path">{selectedJob.output_dir}</p>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow small">Active jobs</p>
            <h3>Queues hitting your Parallax node</h3>
          </div>
          <p className="muted">Polling every ~2s via /api/jobs</p>
        </div>

        {jobs.length === 0 ? (
          <p className="muted">No jobs yet. Create one to start dispatching files.</p>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Task type</th>
                  <th>Strategy</th>
                  <th>Status</th>
                  <th>Progress</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => {
                  const jobSummary = job.task_summary ?? zeroSummary;
                  const completion = jobSummary.total
                    ? Math.round((jobSummary.succeeded / jobSummary.total) * 100)
                    : 0;
                  return (
                    <tr
                      key={job.id}
                      className={job.id === selectedJobId ? "selected-row" : ""}
                      onClick={() => setSelectedJobId(job.id)}
                    >
                      <td>
                        <div className="job-name">{job.name}</div>
                        <div className="job-id">{job.id}</div>
                      </td>
                      <td>{job.task_type}</td>
                      <td>{job.strategy}</td>
                      <td>
                        <StatusPill value={job.status} />
                      </td>
                      <td>
                        <div className="mini-progress">
                          <div
                            className="mini-meter"
                            style={{ width: `${Math.min(completion, 100)}%` }}
                          />
                        </div>
                        <span className="muted">{completion}%</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow small">Tasks</p>
            <h3>{selectedJob ? `Tasks in ${selectedJob.name}` : "Select a job to inspect tasks"}</h3>
          </div>
          {selectedJob && <StatusPill value={selectedJob.status} />}
        </div>

        {selectedJob == null || tasks.length === 0 ? (
          <p className="muted">
            {selectedJob == null
              ? "Pick a job to see its tasks."
              : "Tasks will appear as the job scans your input directory."}
          </p>
        ) : (
          <div className="task-list">
            {tasks.map((task) => (
              <div key={task.id} className="task-card">
                <div>
                  <div className="task-name">{task.input_path}</div>
                  <div className="task-meta">
                    <span>→ {task.output_path}</span>
                    <span>{task.estimated_tokens} est. tokens</span>
                  </div>
                  {task.last_error && <p className="task-error">{task.last_error}</p>}
                </div>
                <div className="task-status">
                  <StatusPill value={task.status} />
                  <p className="muted">Attempts: {task.attempts}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
