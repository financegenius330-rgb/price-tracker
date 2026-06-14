import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { computeStats, recommend } from "@/lib/pricing/engine";

export const dynamic = "force-dynamic";

// GET /api/products/:id — full detail with price history.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      history: { orderBy: { timestamp: "asc" } },
      alerts: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!product) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const stats = computeStats(product.history);
  return NextResponse.json({
    ...product,
    stats,
    recommendation: recommend(stats),
  });
}

// DELETE /api/products/:id — stop tracking (cascades history + alerts).
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    await prisma.product.delete({ where: { id } });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
