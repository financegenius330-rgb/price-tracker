import { NextRequest, NextResponse } from "next/server";
import { refreshAll } from "@/lib/tracking/engine";

export const dynamic = "force-dynamic";
// Allow up to 60s on Vercel for the batch refresh.
export const maxDuration = 60;

// GET /api/cron/refresh — refresh every product and fire alerts.
// Protected by CRON_SECRET. Vercel Cron sends `Authorization: Bearer <secret>`.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    const fromQuery = req.nextUrl.searchParams.get("secret");
    const ok = auth === `Bearer ${secret}` || fromQuery === secret;
    if (!ok) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const outcomes = await refreshAll();
  return NextResponse.json({
    refreshed: outcomes.length,
    changed: outcomes.filter((o) => o.changed).length,
    alerts: outcomes.reduce((s, o) => s + o.alertsTriggered, 0),
    errors: outcomes.filter((o) => o.error).length,
    outcomes,
  });
}
