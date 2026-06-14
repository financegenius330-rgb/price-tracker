export interface ScrapeResult {
  name: string;
  price: number;
  currency: string;
  imageUrl?: string;
}

export interface ScraperAdapter {
  /** Human-readable id, e.g. "amazon". */
  id: string;
  /** Returns true if this adapter should handle the given hostname. */
  matches: (hostname: string) => boolean;
  /** Extract product data from already-fetched HTML. */
  extract: (html: string, url: string) => ScrapeResult | null;
}
