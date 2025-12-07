import { NextResponse } from "next/server";

const BACKEND_BASE = "http://localhost:4000/jobs";

export async function GET(
  _req: Request,
  { params }: { params: { jobId: string } },
): Promise<NextResponse> {
  const url = `${BACKEND_BASE}/${encodeURIComponent(params.jobId)}/tasks`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: res.status || 500 });
  }
  const data = await res.json();
  return NextResponse.json(data);
}
