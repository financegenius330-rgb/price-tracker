import { NextRequest, NextResponse } from "next/server";
import { refreshProduct } from "@/lib/tracking/engine";

export const dynamic = "force-dynamic";

// POST /api/products/:id/refresh — re-scrape a single product on demand.
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const outcome = await refreshProduct(id);
    const status = outcome.error ? 422 : 200;
    return NextResponse.json(outcome, { status });
  } catch {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
}
