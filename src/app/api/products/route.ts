import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { computeStats, recommend } from "@/lib/pricing/engine";
import { resolveInput } from "@/lib/resolver";
import { canonicalForOffer, retailerNameFor } from "@/lib/aggregator";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/products — list all tracked products with stats + recommendation.
export async function GET() {
  const products = await prisma.product.findMany({
    orderBy: { createdAt: "desc" },
    include: { history: { orderBy: { timestamp: "asc" } } },
  });

  const data = products.map((p) => {
    const stats = computeStats(p.history);
    return {
      id: p.id,
      name: p.name,
      retailer: p.retailer,
      retailerName: retailerNameFor(p.retailer),
      canonicalUrl: p.canonicalUrl,
      imageUrl: p.imageUrl,
      currency: p.currency,
      currentPrice: p.currentPrice,
      status: p.status,
      lastCheckedAt: p.lastCheckedAt,
      lowest: stats?.lowest ?? p.currentPrice,
      highest: stats?.highest ?? p.currentPrice,
      recommendation: recommend(stats),
      createdAt: p.createdAt,
    };
  });

  return NextResponse.json(data);
}

interface TrackBody {
  // Selected offer fields (from /api/search):
  name?: string;
  retailer?: string;
  url?: string;
  price?: number | null;
  currency?: string | null;
  imageUrl?: string;
  status?: string;
  isFallback?: boolean;
  // Or a raw URL/name (backward compatible):
  input?: string;
  // Optional alert:
  targetPrice?: number | string | null;
  dropPercent?: number | string | null;
}

/**
 * POST /api/products — start tracking a SELECTED offer.
 * Preferred body: a chosen Offer + optional { targetPrice, dropPercent }.
 * Backward-compatible: { input | url } is resolved server-side first.
 */
export async function POST(req: NextRequest) {
  let body: TrackBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Normalize to { name, retailer, url, price, currency, imageUrl, status }.
  let offer: {
    name: string;
    retailer: string;
    url: string;
    price: number | null;
    currency: string;
    imageUrl?: string;
    status: string;
  };

  if (body.url) {
    // Don't allow tracking a non-product fallback search page.
    if (body.isFallback) {
      return NextResponse.json(
        {
          error:
            "This is a retailer search link, not a specific product. Open it to pick an exact product, then track that.",
        },
        { status: 400 }
      );
    }
    offer = {
      name: body.name || "Untitled product",
      retailer: body.retailer || "unknown",
      url: body.url,
      price: body.price ?? null,
      currency: body.currency || "EUR",
      imageUrl: body.imageUrl,
      status: normalizeStatus(body.status, body.price ?? null),
    };
  } else if (body.input) {
    try {
      const r = await resolveInput(body.input);
      offer = {
        name: r.name,
        retailer: r.source,
        url: r.canonicalUrl,
        price: r.currentPrice,
        currency: r.currency || "EUR",
        imageUrl: r.imageUrl,
        status: normalizeStatus(undefined, r.currentPrice),
      };
    } catch {
      return NextResponse.json(
        { error: "Could not resolve that product." },
        { status: 422 }
      );
    }
  } else {
    return NextResponse.json(
      { error: "Select a product to track first." },
      { status: 400 }
    );
  }

  const { canonicalUrl, externalId } = canonicalForOffer(offer.url);

  const existing = await prisma.product.findUnique({ where: { canonicalUrl } });
  if (existing) {
    return NextResponse.json(
      { error: "You are already tracking this product.", id: existing.id },
      { status: 409 }
    );
  }

  const targetPrice = toNumber(body.targetPrice);
  const dropPercent = toNumber(body.dropPercent);
  const hasPrice = offer.price != null;

  const product = await prisma.product.create({
    data: {
      name: offer.name,
      retailer: offer.retailer,
      sourceUrl: offer.url,
      canonicalUrl,
      externalId,
      imageUrl: offer.imageUrl,
      currentPrice: offer.price,
      currency: offer.currency,
      status: offer.status,
      lastCheckedAt: new Date(),
      ...(hasPrice
        ? { history: { create: { price: offer.price as number } } }
        : {}),
      ...(targetPrice != null || dropPercent != null
        ? {
            alerts: {
              create: { targetPrice, dropPercent, basePrice: offer.price },
            },
          }
        : {}),
    },
  });

  return NextResponse.json(product, { status: 201 });
}

function normalizeStatus(status: string | undefined, price: number | null): string {
  if (status === "active" || status === "price_missing" || status === "failed_scrape") {
    return status;
  }
  return price != null ? "active" : "price_missing";
}

function toNumber(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}
