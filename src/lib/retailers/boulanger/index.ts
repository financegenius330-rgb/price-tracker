import type { RetailerAdapter } from "../types";
import { genericExtract } from "../shared";

export const boulanger: RetailerAdapter = {
  id: "boulanger",
  name: "Boulanger",
  domain: "boulanger.com",
  country: "FR",
  currency: "EUR",
  matches: (hostname) => hostname.includes("boulanger."),
  buildSearchUrl: (q) =>
    `https://www.boulanger.com/resultats?tr=${encodeURIComponent(q)}`,
  externalId: () => null,
  extract: (html, url) => genericExtract(html, url),
};
