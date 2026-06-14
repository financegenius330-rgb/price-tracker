import type { RetailerAdapter } from "../types";
import { genericExtract } from "../shared";

export const darty: RetailerAdapter = {
  id: "darty",
  name: "Darty",
  domain: "darty.com",
  country: "FR",
  currency: "EUR",
  matches: (hostname) => hostname.includes("darty."),
  buildSearchUrl: (q) =>
    `https://www.darty.com/nav/recherche?text=${encodeURIComponent(q)}`,
  externalId: () => null,
  extract: (html, url) => genericExtract(html, url),
};
