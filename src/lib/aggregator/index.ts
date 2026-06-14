import { fetchPage } from "../scraper/fetch";
import { duckDuckGoSearch } from "../resolver/search";
import { canonicalizeUrl, detectSource, extractAsin, looksLikeUrl, normalizeUrl } from "../resolver/url";
import { resolveFromUrl } from "../resolver";
import { extractListing, retailerNameFor as retailerName } from "../retailers";
import type { ListingData } from "../retailers";
import { analyzeQuery, rankRelevance, aiEnabled } from "../ai";
import { shoppingEnabled, shoppingSearch } from "./shopping";
import type { Offer } from "./types";

export type { Offer, OfferStatus } from "./types";
export { RETAILERS, retailerNameFor } from "../retailers";

// Multi-store Product Search Aggregator.
//
// Pipeline:
//   1. AI analyzes the query   — fixes typos, extracts intent + keywords.
//   2. Discover candidate offers:
//        • SERPAPI_KEY set  -> Google Shopping (dynamic top stores, photos, ratings)
//        • otherwise        -> keyless per-retailer discovery (the 5 FR stores)
//   3. AI relevance filter     — drops listings/stores that aren't the product
//                                (e.g. a store that doesn't sell football jerseys).
//   4. Rank + cap to the top results.
//
// Results only ever contain REAL product listings. We never pad the list with a
// store's search page — if a store doesn't have the product, it isn't shown.

const PRODUCT_SCRAPE_TIMEOUT = 7_000;
const RELEVANCE_THRESHOLD = 50; // 0-100; below this an offer is dropped
const MAX_RESULTS = 10;

export interface SearchResult {
  query: string; // the query we actually searched (typo-corrected)
  corrected: boolean; // true if AI changed the user's input
  aiEnabled: boolean; // whether the AI layer is active
  offers: Offer[];
}

export async function aggregateSearch(input: string): Promise<SearchResult> {
  const raw = input.trim();
  if (!raw) return { query: raw, corrected: false, aiEnabled: false, offers: [] };

  // URL input -> resolve the single product directly.
  if (looksLikeUrl(raw)) {
    return {
      query: raw,
      corrected: false,
      aiEnabled: false,
      offers: [await offerFromUrl(normalizeUrl(raw))],
    };
  }

  // 1. Understand the query (typo correction + intent).
  const intent = await analyzeQuery(raw);

  // 2. Discover candidate offers from the best available source.
  let offers = shoppingEnabled()
    ? await shoppingSearch(intent.query, 12)
    : await keylessSearch(intent.query);

  // 3. Verify relevance and drop stores/listings that aren't this product.
  offers = await filterRelevant(intent, offers);

  // 4. Rank and cap.
  return {
    query: intent.query,
    corrected: intent.corrected,
    aiEnabled: aiEnabled(),
    offers: rankOffers(offers).slice(0, MAX_RESULTS),
  };
}

// Broad set of shops we accept from a keyless web search — far wider than the
// 5 registered FR retailers, so common products (shoes, clothes, etc.) surface
// real listings from whichever stores actually carry them. Add freely.
const SHOPPING_DOMAINS = [
  "amazon.fr", "amazon.com", "fnac.com", "cdiscount.com", "darty.com",
  "boulanger.com", "zalando.", "asos.", "decathlon.", "rakuten.", "aliexpress.",
  "ebay.", "laredoute.", "rueducommerce.", "manomano.", "leboncoin.",
  "adidas.", "nike.", "courir.", "intersport.", "go-sport.", "spartoo.",
  "veepee.", "backmarket.", "ldlc.", "materiel.net", "apple.com", "samsung.com",
];

/**
 * Keyless discovery (no shopping API): one/two broad web searches, then take the
 * best product link per store across a wide shopping allowlist. Dynamic store
 * coverage — not limited to a fixed list.
 */
async function keylessSearch(query: string): Promise<Offer[]> {
  const byStore = new Map<string, { url: string; title: string }>();

  for (const q of [query, `${query} acheter`]) {
    if (byStore.size >= MAX_RESULTS) break;
    const results = await duckDuckGoSearch(q);
    for (const c of results) {
      let host: string;
      try {
        host = new URL(c.url).hostname.replace(/^www\./, "");
      } catch {
        continue;
      }
      if (!SHOPPING_DOMAINS.some((d) => host.includes(d))) continue;
      if (!looksLikeProductLink(c.url)) continue;
      const store = detectSource(host);
      if (!byStore.has(store)) byStore.set(store, { url: c.url, title: c.title });
    }
  }

  return Promise.all(
    [...byStore.entries()]
      .slice(0, MAX_RESULTS)
      .map(([store, pick]) => buildGenericOffer(store, pick))
  );
}

/** Build a product offer from a discovered link (price/image via the scraper). */
async function buildGenericOffer(
  store: string,
  pick: { url: string; title: string }
): Promise<Offer> {
  const enriched = await priceFor(pick.url);
  return {
    name: cleanTitle(enriched?.name || pick.title, store),
    retailer: store,
    retailerName: prettyStore(store),
    url: pick.url,
    price: enriched?.price ?? null,
    currency: enriched?.currency ?? "EUR",
    imageUrl: enriched?.imageUrl,
    availability: enriched?.availability ?? "unknown",
    lastChecked: new Date().toISOString(),
    status: enriched?.price != null ? "active" : "price_missing",
    isFallback: false,
  };
}

function prettyStore(store: string): string {
  const n = retailerName(store);
  if (n && n !== store) return n; // known FR retailer -> nice name
  return store.charAt(0).toUpperCase() + store.slice(1);
}

// Lenient product-link check (domain-agnostic): drop homepages and bare
// search/category landing pages, keep everything else.
function looksLikeProductLink(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    if (path === "/" || path === "") return false;
    if (
      /\/(recherche|search|searchresult|resultats)\b/.test(path) &&
      !/\d{4,}/.test(path) &&
      !/\/dp\//.test(path)
    ) {
      return false;
    }
    return path.length > 1;
  } catch {
    return false;
  }
}

/** Build a single offer from a pasted URL via the resolver. */
async function offerFromUrl(url: string): Promise<Offer> {
  const resolved = await resolveFromUrl(url);
  return {
    name: resolved.name,
    retailer: resolved.source,
    retailerName: resolved.source,
    url: resolved.canonicalUrl,
    price: resolved.currentPrice,
    currency: resolved.currency ?? "EUR",
    imageUrl: resolved.imageUrl,
    availability: "unknown",
    lastChecked: new Date().toISOString(),
    status: resolved.currentPrice != null ? "active" : "price_missing",
    isFallback: false,
  };
}

/** Use the AI layer to keep only offers that genuinely match the product. */
async function filterRelevant(
  intent: { query: string; raw: string; brand?: string; category?: string; keywords: string[]; corrected: boolean },
  offers: Offer[]
): Promise<Offer[]> {
  if (offers.length === 0) return offers;
  const scores = await rankRelevance(
    intent,
    offers.map((o, i) => ({ index: i, retailer: o.retailerName, title: o.name }))
  );
  return offers
    .map((o, i) => ({ ...o, matchScore: scores.get(i) ?? 100 }))
    .filter((o) => (o.matchScore ?? 0) >= RELEVANCE_THRESHOLD);
}

async function priceFor(url: string): Promise<ListingData | null> {
  try {
    const page = await fetchPage(url, PRODUCT_SCRAPE_TIMEOUT);
    return extractListing(page.html, page.finalUrl);
  } catch {
    return null;
  }
}

function cleanTitle(title: string, retailerName: string): string {
  return (
    title
      .replace(/\s*[|\-–]\s*(Amazon\.fr|Fnac\.com|Fnac|Cdiscount|Darty|Boulanger).*$/i, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200) || retailerName
  );
}

// Rank: priced offers first, then by price ascending; relevance breaks ties.
function rankOffers(offers: Offer[]): Offer[] {
  const tier = (o: Offer) => (o.status === "active" ? 0 : 1);
  return [...offers].sort((a, b) => {
    const t = tier(a) - tier(b);
    if (t !== 0) return t;
    const p = (a.price ?? Infinity) - (b.price ?? Infinity);
    if (p !== 0) return p;
    return (b.matchScore ?? 0) - (a.matchScore ?? 0);
  });
}

// Re-exported for the products route to canonicalize a selected offer URL.
export function canonicalForOffer(url: string): {
  canonicalUrl: string;
  externalId: string | null;
} {
  const source = url.includes("amazon") ? "amazon" : "";
  const externalId = source === "amazon" ? extractAsin(url) : null;
  return {
    canonicalUrl: canonicalizeUrl(url, null, source, externalId),
    externalId,
  };
}
