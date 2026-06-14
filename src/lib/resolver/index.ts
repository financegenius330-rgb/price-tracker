import { fetchPage } from "../scraper/fetch";
import { extractFromHtml } from "../scraper";
import { getSearchProvider } from "./search";
import {
  looksLikeUrl,
  normalizeUrl,
  detectSource,
  extractAsin,
  canonicalizeUrl,
} from "./url";
import type { ResolvedProduct, SearchCandidate } from "./types";

export type { ResolvedProduct, SearchCandidate, ProductStatus } from "./types";

export class ResolveError extends Error {}

/**
 * Entry point for the "Smart Product Resolver".
 * Accepts EITHER a URL (any form, incl. short links) OR a product name.
 * Returns a single unified product candidate the UI can confirm before
 * tracking starts. Never throws on scraping failure — it returns an
 * "unverified" candidate so the app keeps working.
 */
export async function resolveInput(input: string): Promise<ResolvedProduct> {
  const trimmed = input.trim();
  if (!trimmed) throw new ResolveError("Please enter a product URL or name.");

  if (looksLikeUrl(trimmed)) {
    return resolveFromUrl(normalizeUrl(trimmed));
  }
  return resolveFromName(trimmed);
}

/**
 * Resolve a URL: follow redirects (amzn.eu, tracking links…), canonicalize,
 * extract the external id (ASIN), and try to read the price.
 */
export async function resolveFromUrl(
  url: string,
  extras?: { candidates?: SearchCandidate[]; sourceUrl?: string }
): Promise<ResolvedProduct> {
  const sourceUrl = extras?.sourceUrl ?? url;

  let finalUrl = url;
  let html: string | null = null;
  let note: string | undefined;

  try {
    const page = await fetchPage(url);
    finalUrl = page.finalUrl;
    html = page.html;
  } catch (err) {
    // Soft fail: we still return a trackable candidate, just unverified.
    note =
      err instanceof Error
        ? `We couldn't open the page (${err.message}).`
        : "We couldn't open the page.";
  }

  const source = detectSource(safeHost(finalUrl));
  // ASIN is Amazon-specific; other stores expose ids inconsistently, so we
  // avoid guessing and leave externalId null for them.
  const externalId = source === "amazon" ? extractAsin(finalUrl) : null;
  const canonicalUrl = canonicalizeUrl(finalUrl, html, source, externalId);

  const scraped = html ? extractFromHtml(html, finalUrl) : null;

  if (scraped) {
    return {
      name: scraped.name,
      source,
      sourceUrl,
      canonicalUrl,
      externalId,
      currentPrice: scraped.price,
      currency: scraped.currency,
      imageUrl: scraped.imageUrl,
      status: "active",
      candidates: extras?.candidates,
    };
  }

  // Couldn't read a price -> unverified, but still trackable + retryable.
  return {
    name: fallbackName(html, finalUrl),
    source,
    sourceUrl,
    canonicalUrl,
    externalId,
    currentPrice: null,
    currency: null,
    imageUrl: html ? ogImage(html) : undefined,
    status: "unverified",
    candidates: extras?.candidates,
    note:
      note ??
      "We found the page but couldn't read the price yet. We'll keep retrying automatically.",
  };
}

/**
 * Resolve by product name: search, then resolve the best match into a full
 * candidate, attaching the other matches so the user can switch in the UI.
 */
export async function resolveFromName(query: string): Promise<ResolvedProduct> {
  let candidates: SearchCandidate[] = [];
  try {
    candidates = await getSearchProvider().search(query);
  } catch {
    candidates = [];
  }

  if (candidates.length === 0) {
    throw new ResolveError(
      `No matching product found for "${query}". Try a more specific name or paste a product link instead.`
    );
  }

  const [best, ...rest] = candidates;
  const resolved = await resolveFromUrl(best.url, {
    candidates: rest,
    sourceUrl: best.url,
  });
  // Prefer the search title if scraping gave us a weak name.
  if (!resolved.name || resolved.name.length < 4) resolved.name = best.title;
  return resolved;
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function fallbackName(html: string | null, url: string): string {
  if (html) {
    const m =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) ||
      html.match(/<title[^>]*>([^<]+)</i);
    if (m) return m[1].trim().slice(0, 200);
  }
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Untitled product";
  }
}

function ogImage(html: string): string | undefined {
  const m = html.match(
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i
  );
  return m ? m[1] : undefined;
}
