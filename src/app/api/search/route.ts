import { NextRequest, NextResponse } from "next/server";
import { aggregateSearch } from "@/lib/aggregator";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST /api/search — multi-retailer product search.
// Body: { input: string }  (a product name OR a URL)
// Returns: { query, offers: Offer[] }  — every offer has a valid clickable URL.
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
      { error: "Enter a product name or a URL." },
      { status: 400 }
    );
  }

  try {
    const result = await aggregateSearch(input);
    return NextResponse.json(result);
  } catch {
    // Even a total failure shouldn't 500 — return an empty list gracefully.
    return NextResponse.json({
      query: input,
      corrected: false,
      aiEnabled: false,
      offers: [],
    });
  }
}
