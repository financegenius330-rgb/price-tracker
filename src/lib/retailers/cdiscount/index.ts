import type { RetailerAdapter } from "../types";
import { genericExtract } from "../shared";

export const cdiscount: RetailerAdapter = {
  id: "cdiscount",
  name: "Cdiscount",
  domain: "cdiscount.com",
  country: "FR",
  currency: "EUR",
  matches: (hostname) => hostname.includes("cdiscount."),
  buildSearchUrl: (q) =>
    `https://www.cdiscount.com/search/10/${encodeURIComponent(q)}.html`,
  externalId: () => null,
  extract: (html, url) => genericExtract(html, url),
};
