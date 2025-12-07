import { NextResponse } from "next/server";

const BACKEND_URL = "http://localhost:4000/jobs";

export async function GET() {
  const res = await fetch(BACKEND_URL, { cache: "no-store" });
  if (!res.ok) {
    return NextResponse.json({ error: "Failed to fetch jobs" }, { status: 500 });
  }
  const data = await res.json();
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const res = await fetch(BACKEND_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const detail = await res.text();
      return NextResponse.json(
        { error: "Failed to create job", detail },
        { status: res.status || 500 },
      );
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ error: "Invalid request", detail: String(err) }, { status: 400 });
  }
}
