// The common contract every retailer must implement. Adding a new store means
// dropping a new folder under src/lib/retailers/<store>/ that exports a
// RetailerAdapter and registering it in ./index.ts — no core logic changes.

export type Availability =
  | "in_stock"
  | "out_of_stock"
  | "limited"
  | "unknown";

/** Normalized data extracted from a single retailer product page. */
export interface ListingData {
  name?: string;
  price: number | null; // null when the price can't be read
  currency?: string;
  imageUrl?: string;
  availability: Availability;
}

export interface RetailerAdapter {
  /** Stable id, e.g. "amazon". */
  id: string;
  /** Display name, e.g. "Amazon.fr". */
  name: string;
  /** Primary domain used to match URLs/search results, e.g. "amazon.fr". */
  domain: string;
  /** ISO country this storefront serves. Multi-country ready. */
  country: string; // "FR" | "BE" | "DE" | "ES" | "GB" ...
  /** Default currency for this storefront. */
  currency: string; // "EUR" | "GBP" | "USD" ...

  /** True if this adapter handles the given hostname. */
  matches(hostname: string): boolean;
  /** A real, openable search-results URL for the query (used as fallback link). */
  buildSearchUrl(query: string): string;
  /** Extract normalized listing data from a product page's HTML. */
  extract(html: string, url: string): ListingData | null;
  /** Extract a stable external id (ASIN/SKU) from a product URL, if any. */
  externalId(url: string): string | null;
}
