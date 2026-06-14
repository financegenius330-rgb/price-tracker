import { NextRequest, NextResponse } from "next/server";
import { resolveInput, ResolveError } from "@/lib/resolver";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST /api/resolve — turn a URL OR a product name into a confirmable
// product candidate. Does NOT persist anything; the UI confirms first.
// Body: { input: string }
export async function POST(req: NextRequest) {
  let body: { input?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const input = (body.input || "").trim();
  if (!input) {
    return NextResponse.json(
      { error: "Enter a product URL or a product name." },
      { status: 400 }
    );
  }

  try {
    const resolved = await resolveInput(input);
    return NextResponse.json(resolved);
  } catch (err) {
    const message =
      err instanceof ResolveError
        ? err.message
        : "We couldn't resolve that. Try a product link instead.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
