import type { RetailerAdapter } from "../types";
import { genericExtract } from "../shared";

export const fnac: RetailerAdapter = {
  id: "fnac",
  name: "Fnac",
  domain: "fnac.com",
  country: "FR",
  currency: "EUR",
  matches: (hostname) => hostname.includes("fnac."),
  buildSearchUrl: (q) =>
    `https://www.fnac.com/SearchResult/ResultList.aspx?Search=${encodeURIComponent(q)}`,
  externalId: () => null, // Fnac SKUs aren't reliably URL-encoded; use canonical URL.
  extract: (html, url) => genericExtract(html, url),
};
