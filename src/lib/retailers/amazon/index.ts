import * as cheerio from "cheerio";
import type { RetailerAdapter, ListingData } from "../types";
import { parsePrice, detectCurrency } from "../../scraper/parse";
import { genericExtract, detectAvailability } from "../shared";

export const amazon: RetailerAdapter = {
  id: "amazon",
  name: "Amazon.fr",
  domain: "amazon.fr",
  country: "FR",
  currency: "EUR",

  matches: (hostname) => hostname.includes("amazon.") || hostname.includes("amzn."),

  buildSearchUrl: (q) => `https://www.amazon.fr/s?k=${encodeURIComponent(q)}`,

  externalId(url) {
    try {
      const path = new URL(url).pathname;
      const m =
        path.match(/\/(?:dp|gp\/product|gp\/aw\/d|product)\/([A-Z0-9]{10})/i) ||
        path.match(/\/([A-Z0-9]{10})(?:[/?]|$)/);
      return m ? m[1].toUpperCase() : null;
    } catch {
      return null;
    }
  },

  extract(html): ListingData | null {
    const $ = cheerio.load(html);
    const name =
      $("#productTitle").text().trim() ||
      $('meta[property="og:title"]').attr("content") ||
      "";
    const priceText =
      $(".a-price .a-offscreen").first().text() ||
      $("#priceblock_ourprice").text() ||
      $("#priceblock_dealprice").text() ||
      $('span[data-a-color="price"] .a-offscreen').first().text();
    const price = parsePrice(priceText);

    // Fall back to the generic extractor if Amazon's markup changed.
    if (price == null) return genericExtract(html, "");

    return {
      name: name.slice(0, 200) || undefined,
      price,
      currency: detectCurrency(priceText) || "EUR",
      imageUrl: $("#landingImage").attr("src") || undefined,
      availability: detectAvailability(html),
    };
  },
};
