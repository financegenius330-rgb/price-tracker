import type { Availability } from "../retailers";

export type OfferStatus = "active" | "price_missing" | "failed_scrape";

/** A single offer for a product on one retailer, returned by search. */
export interface Offer {
  name: string;
  retailer: string; // amazon | fnac | cdiscount | darty | boulanger
  retailerName: string; // "Amazon.fr", "Fnac"...
  url: string; // ALWAYS a valid, clickable URL (product page or retailer search)
  price: number | null; // null when unknown
  currency: string;
  imageUrl?: string;
  availability: Availability; // in_stock | out_of_stock | limited | unknown
  rating?: number; // 0-5 product rating, when known (for value/quality)
  reviewCount?: number;
  matchScore?: number; // 0-100 AI confidence this is the right product
  lastChecked: string; // ISO timestamp
  status: OfferStatus;
  // true when `url` points at the retailer's search page (not a product page).
  // These are NOT shown as trackable results — kept only for internal logic.
  isFallback: boolean;
}
