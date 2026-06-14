import * as cheerio from "cheerio";
import type { ScraperAdapter, ScrapeResult } from "./types";
import { parsePrice, detectCurrency } from "./parse";

/**
 * Generic adapter: works on most modern shops by reading structured data.
 * Strategy, in priority order:
 *   1. JSON-LD Product/Offer (schema.org)
 *   2. OpenGraph / itemprop meta tags
 *   3. Common price selectors as a last resort
 * This covers the majority of EU/global stores without per-site code.
 */
export const genericAdapter: ScraperAdapter = {
  id: "generic",
  matches: () => true,
  extract(html, url) {
    const $ = cheerio.load(html);

    // --- 1. JSON-LD ---
    const fromJsonLd = extractJsonLd($);
    if (fromJsonLd?.price) return finalize(fromJsonLd, $, url);

    // --- 2. Meta tags ---
    const metaPrice =
      $('meta[property="product:price:amount"]').attr("content") ||
      $('meta[property="og:price:amount"]').attr("content") ||
      $('meta[itemprop="price"]').attr("content") ||
      $('[itemprop="price"]').attr("content") ||
      $('[itemprop="price"]').first().text();
    const metaCurrency =
      $('meta[property="product:price:currency"]').attr("content") ||
      $('meta[property="og:price:currency"]').attr("content") ||
      $('meta[itemprop="priceCurrency"]').attr("content") ||
      $('[itemprop="priceCurrency"]').attr("content");

    const price = parsePrice(metaPrice);
    if (price != null) {
      return finalize(
        {
          name: metaTitle($),
          price,
          currency: detectCurrency(metaCurrency) || "EUR",
          imageUrl: $('meta[property="og:image"]').attr("content") || undefined,
        },
        $,
        url
      );
    }

    // --- 3. Heuristic selectors ---
    const selectors = [
      "[class*='price'] ",
      "[id*='price']",
      "[data-price]",
    ];
    for (const sel of selectors) {
      const text = $(sel).first().text();
      const p = parsePrice(text);
      if (p != null) {
        return finalize(
          {
            name: metaTitle($),
            price: p,
            currency: detectCurrency(text) || "EUR",
            imageUrl: $('meta[property="og:image"]').attr("content") || undefined,
          },
          $,
          url
        );
      }
    }

    return null;
  },
};

function metaTitle($: cheerio.CheerioAPI): string {
  return (
    $('meta[property="og:title"]').attr("content") ||
    $('meta[name="title"]').attr("content") ||
    $("title").first().text() ||
    "Untitled product"
  ).trim();
}

function finalize(
  r: ScrapeResult,
  $: cheerio.CheerioAPI,
  _url: string
): ScrapeResult {
  return {
    name: (r.name || metaTitle($)).slice(0, 200).trim(),
    price: r.price,
    currency: r.currency || "EUR",
    imageUrl:
      r.imageUrl || $('meta[property="og:image"]').attr("content") || undefined,
  };
}

function extractJsonLd($: cheerio.CheerioAPI): ScrapeResult | null {
  const blocks = $('script[type="application/ld+json"]');
  for (let i = 0; i < blocks.length; i++) {
    const raw = $(blocks[i]).contents().text();
    if (!raw) continue;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      continue;
    }
    const product = findProduct(data);
    if (product) return product;
  }
  return null;
}

// Walk arbitrarily nested JSON-LD to find a node with an offer price.
function findProduct(node: unknown): ScrapeResult | null {
  if (!node || typeof node !== "object") return null;

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findProduct(item);
      if (found) return found;
    }
    return null;
  }

  const obj = node as Record<string, any>;

  if (obj["@graph"]) {
    const found = findProduct(obj["@graph"]);
    if (found) return found;
  }

  const offers = obj.offers;
  const offer = Array.isArray(offers) ? offers[0] : offers;
  const priceRaw = offer?.price ?? offer?.lowPrice ?? obj.price;
  const price = parsePrice(priceRaw);

  if (price != null) {
    const image = Array.isArray(obj.image) ? obj.image[0] : obj.image;
    return {
      name: typeof obj.name === "string" ? obj.name : "Untitled product",
      price,
      currency:
        detectCurrency(offer?.priceCurrency ?? obj.priceCurrency) || "EUR",
      imageUrl: typeof image === "string" ? image : undefined,
    };
  }

  // Recurse into nested objects.
  for (const key of Object.keys(obj)) {
    if (key === "@graph") continue;
    const found = findProduct(obj[key]);
    if (found) return found;
  }
  return null;
}
