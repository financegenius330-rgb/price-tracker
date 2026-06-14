import { USER_AGENT } from "../scraper/fetch";
import { detectSource } from "../resolver/url";
import { retailerNameFor } from "../retailers";
import type { Offer } from "./types";

// Google Shopping provider (via SerpAPI). This is the production path for real
// multi-store results: it returns the TOP merchants that actually sell the
// product, each with a real product link, a photo, a price, and often a rating
// — dynamic stores (not a hardcoded list), exactly what a comparison app needs.
//
// Enabled when SERPAPI_KEY is set. Returns [] otherwise so the aggregator can
// fall back to keyless discovery.

export function shoppingEnabled(): boolean {
  return !!process.env.SERPAPI_KEY;
}

interface SerpShoppingResult {
  title?: string;
  link?: string;
  product_link?: string;
  source?: string; // merchant name, e.g. "Fnac"
  price?: string;
  extracted_price?: number;
  thumbnail?: string;
  rating?: number;
  reviews?: number;
  delivery?: string;
}

/** Search Google Shopping for a product. Returns up to `limit` offers. */
export async function shoppingSearch(query: string, limit = 10): Promise<Offer[]> {
  if (!shoppingEnabled()) return [];

  const u = new URL("https://serpapi.com/search.json");
  u.searchParams.set("engine", "google_shopping");
  u.searchParams.set("q", query);
  u.searchParams.set("gl", "fr"); // country: France
  u.searchParams.set("hl", "fr"); // language
  u.searchParams.set("location", "France");
  u.searchParams.set("api_key", process.env.SERPAPI_KEY as string);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  let data: { shopping_results?: SerpShoppingResult[] };
  try {
    const res = await fetch(u, {
      headers: { "User-Agent": USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    data = await res.json();
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }

  const now = new Date().toISOString();
  const offers: Offer[] = [];
  const seenStores = new Set<string>(); // one (best-ranked) listing per store
  for (const r of data.shopping_results ?? []) {
    const url = r.link || r.product_link;
    if (!url || !r.title) continue;
    const price =
      typeof r.extracted_price === "number" ? r.extracted_price : null;
    let retailer = "unknown";
    try {
      retailer = r.source ? slug(r.source) : detectSource(new URL(url).hostname);
    } catch {
      retailer = r.source ? slug(r.source) : "unknown";
    }
    // One listing per store (results are already ranked best-first).
    if (seenStores.has(retailer)) continue;
    seenStores.add(retailer);
    offers.push({
      name: fixMojibake(r.title),
      retailer,
      retailerName: fixMojibake(r.source || retailerNameFor(retailer)),
      url,
      price,
      currency: "EUR",
      imageUrl: r.thumbnail,
      availability: "unknown",
      rating: typeof r.rating === "number" ? r.rating : undefined,
      reviewCount: typeof r.reviews === "number" ? r.reviews : undefined,
      lastChecked: now,
      status: price != null ? "active" : "price_missing",
      isFallback: false,
    });
    if (offers.length >= limit) break;
  }
  return offers;
}

// SerpAPI sometimes returns double-encoded UTF-8 (e.g. "Brésil" -> "Brésil").
// Re-decode when the classic mojibake markers are present.
function fixMojibake(s: string): string {
  if (!s || !/[ÃÂ][\x80-\xBF]/.test(s)) return s;
  try {
    return Buffer.from(s, "latin1").toString("utf8");
  } catch {
    return s;
  }
}

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.[a-z]{2,}$/i, "")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
}
