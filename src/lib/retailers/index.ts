import type { RetailerAdapter, ListingData } from "./types";
import { genericExtract } from "./shared";
import { amazon } from "./amazon";
import { fnac } from "./fnac";
import { cdiscount } from "./cdiscount";
import { darty } from "./darty";
import { boulanger } from "./boulanger";

export type { RetailerAdapter, ListingData, Availability } from "./types";

// The retailer registry. To support a new store, add its adapter here.
// Multi-country ready: each adapter declares its country + currency, so the
// same architecture supports FR/BE/DE/ES/GB storefronts side by side.
export const RETAILERS: RetailerAdapter[] = [
  amazon,
  fnac,
  cdiscount,
  darty,
  boulanger,
];

/** Generic fallback adapter for hosts we don't have a dedicated adapter for. */
export const genericRetailer: RetailerAdapter = {
  id: "generic",
  name: "Other",
  domain: "",
  country: "FR",
  currency: "EUR",
  matches: () => true,
  buildSearchUrl: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
  externalId: () => null,
  extract: (html, url) => genericExtract(html, url),
};

export function adapterForHost(hostname: string): RetailerAdapter {
  const h = hostname.replace(/^www\./, "");
  return RETAILERS.find((r) => r.matches(h)) ?? genericRetailer;
}

export function adapterForUrl(url: string): RetailerAdapter {
  try {
    return adapterForHost(new URL(url).hostname);
  } catch {
    return genericRetailer;
  }
}

export function retailerNameFor(id: string): string {
  return RETAILERS.find((r) => r.id === id)?.name ?? id;
}

/** Extract listing data for a product page, choosing the right adapter. */
export function extractListing(html: string, url: string): ListingData | null {
  return adapterForUrl(url).extract(html, url);
}
