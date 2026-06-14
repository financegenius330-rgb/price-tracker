import type { ScrapeResult } from "./types";
import { fetchPage } from "./fetch";
import { extractListing } from "../retailers";

export type { ScrapeResult } from "./types";
export { fetchPage } from "./fetch";

// The scraper is now just the fetch + dispatch layer. All retailer-specific
// extraction lives in src/lib/retailers/<store>/ behind the RetailerAdapter
// interface. This keeps one source of truth per store and no duplication.

export class ScrapeError extends Error {}

/**
 * Run extraction on already-fetched HTML, choosing the right retailer adapter.
 * Returns null if no usable price was found (a "soft" failure callers handle).
 */
export function extractFromHtml(html: string, url: string): ScrapeResult | null {
  const d = extractListing(html, url);
  if (!d || d.price == null || !Number.isFinite(d.price)) return null;
  return {
    name: d.name || "Untitled product",
    price: d.price,
    currency: d.currency || "EUR",
    imageUrl: d.imageUrl,
  };
}

/**
 * Fetch a product URL and extract { name, price, currency }.
 * Throws ScrapeError on a hard failure. Used by the tracking engine to refresh
 * a product whose canonical URL is already known.
 */
export async function scrapeProduct(url: string): Promise<ScrapeResult> {
  let page;
  try {
    page = await fetchPage(url);
  } catch (err) {
    throw new ScrapeError(
      err instanceof Error ? err.message : "Failed to fetch the page"
    );
  }
  const result = extractFromHtml(page.html, page.finalUrl);
  if (!result) {
    throw new ScrapeError(
      "Could not detect a price on this page. The site may block bots or use an unsupported layout."
    );
  }
  return result;
}
