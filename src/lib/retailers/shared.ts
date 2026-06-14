import { genericAdapter } from "../scraper/generic";
import type { Availability, ListingData } from "./types";

// Shared extraction helpers reused by most retailer adapters. Retailer-specific
// adapters (e.g. Amazon) override extract() but can still call these.

/**
 * Generic product extraction: JSON-LD -> OpenGraph/meta -> heuristics, plus
 * availability detection. Works on most modern shops without per-site code.
 */
export function genericExtract(html: string, url: string): ListingData | null {
  const r = genericAdapter.extract(html, url);
  const availability = detectAvailability(html);
  if (!r) {
    // Page fetched but no price found: still report availability if we can.
    return { price: null, availability };
  }
  return {
    name: r.name,
    price: Number.isFinite(r.price) ? r.price : null,
    currency: r.currency,
    imageUrl: r.imageUrl,
    availability,
  };
}

const OUT_OF_STOCK = [
  "outofstock",
  "out of stock",
  "rupture",
  "indisponible",
  "épuisé",
  "epuise",
  "sold out",
];
const LIMITED = ["limitedavailability", "stock limité", "derniers articles", "low stock"];
const IN_STOCK = ["instock", "in stock", "en stock", "disponible"];

/** Best-effort availability from schema.org availability or visible text. */
export function detectAvailability(html: string): Availability {
  const h = html.toLowerCase();
  // schema.org availability is the most reliable signal.
  const m = h.match(/"availability"\s*:\s*"([^"]+)"/);
  const hint = m ? m[1] : h;
  if (OUT_OF_STOCK.some((s) => hint.includes(s))) return "out_of_stock";
  if (LIMITED.some((s) => hint.includes(s))) return "limited";
  if (IN_STOCK.some((s) => hint.includes(s))) return "in_stock";
  return "unknown";
}
