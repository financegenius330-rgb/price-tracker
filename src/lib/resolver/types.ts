export type ProductStatus = "active" | "unverified" | "failed";

/** A product candidate produced by the resolver, BEFORE it is persisted. */
export interface ResolvedProduct {
  name: string;
  source: string; // "amazon" | "fnac" | hostname | "unknown"
  sourceUrl: string; // the original/raw URL the user (or search) gave us
  canonicalUrl: string; // normalized, dedupe-friendly URL we track against
  externalId: string | null; // ASIN or equivalent, when detectable
  currentPrice: number | null; // null when scraping couldn't read a price
  currency: string | null;
  imageUrl?: string;
  status: ProductStatus; // "active" if priced, "unverified" if not
  /** For name searches: other matches the user can switch to. */
  candidates?: SearchCandidate[];
  /** Human note when something went soft-wrong (still returns a candidate). */
  note?: string;
}

export interface SearchCandidate {
  title: string;
  url: string;
  source: string;
}

export interface SearchProvider {
  id: string;
  search(query: string): Promise<SearchCandidate[]>;
}
