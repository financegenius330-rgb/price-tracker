import * as cheerio from "cheerio";
import type { SearchCandidate, SearchProvider } from "./types";
import { USER_AGENT } from "../scraper/fetch";
import { detectSource } from "./url";

// Product search by name. The SearchProvider interface keeps this swappable:
// drop in SerpAPI / Google Shopping / a vendor API without touching callers.
//
// Default = keyless DuckDuckGo HTML, so name search works with zero config.
// We prefer results from known shopping domains and de-prioritize noise.

const SHOP_DOMAINS = [
  "amazon.",
  "amzn.",
  "fnac.com",
  "cdiscount.com",
  "darty.com",
  "boulanger.com",
  "ebay.",
  "aliexpress.",
  "rakuten.",
  "apple.com",
  "samsung.com",
  "backmarket.",
];

const BLOCKED_HOSTS = [
  "wikipedia.org",
  "youtube.com",
  "reddit.com",
  "duckduckgo.com",
  "google.",
  "facebook.com",
  "twitter.com",
  "x.com",
];

/**
 * Standalone DuckDuckGo HTML search. Returns title+url candidates (region
 * biased to France). Shared by the resolver and the multi-retailer aggregator.
 * The `region` defaults to fr-fr so French retailers surface for FR queries.
 */
export async function duckDuckGoSearch(
  query: string,
  region = "fr-fr",
  timeoutMs = 9_000
): Promise<SearchCandidate[]> {
  // Primary: html endpoint. Fallback: lite endpoint (different throttling).
  const html = await ddgFetch("https://html.duckduckgo.com/html/", query, region, timeoutMs);
  let out = parseDdg(html);
  if (out.length === 0) {
    const lite = await ddgFetch("https://lite.duckduckgo.com/lite/", query, region, timeoutMs);
    out = parseDdg(lite);
  }
  return out;
}

async function ddgFetch(
  endpoint: string,
  query: string,
  region: string,
  timeoutMs: number
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "User-Agent": USER_AGENT,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ q: query, kl: region }),
      signal: controller.signal,
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function parseDdg(html: string): SearchCandidate[] {
  if (!html) return [];
  const $ = cheerio.load(html);
  const out: SearchCandidate[] = [];
  // html endpoint uses a.result__a; lite endpoint uses plain result anchors.
  const anchors = $("a.result__a").length ? $("a.result__a") : $("a.result-link, a[href]");
  anchors.each((_, el) => {
    const title = $(el).text().trim();
    const href = $(el).attr("href");
    const url = decodeDdgHref(href);
    if (!title || !url || !/^https?:\/\//.test(url)) return;
    let host: string;
    try {
      host = new URL(url).hostname;
    } catch {
      return;
    }
    if (BLOCKED_HOSTS.some((b) => host.includes(b))) return;
    if (out.some((c) => c.url === url)) return;
    out.push({ title, url, source: detectSource(host) });
  });
  return out;
}

class DuckDuckGoProvider implements SearchProvider {
  id = "duckduckgo";
  async search(query: string): Promise<SearchCandidate[]> {
    return rankByShop(await duckDuckGoSearch(query));
  }
}

class SerpApiProvider implements SearchProvider {
  id = "serpapi";
  constructor(private key: string) {}
  async search(query: string): Promise<SearchCandidate[]> {
    const u = new URL("https://serpapi.com/search.json");
    u.searchParams.set("engine", "google_shopping");
    u.searchParams.set("q", query);
    u.searchParams.set("gl", "fr");
    u.searchParams.set("hl", "fr");
    u.searchParams.set("api_key", this.key);
    const res = await fetch(u);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      shopping_results?: { title: string; link?: string; product_link?: string }[];
    };
    const out: SearchCandidate[] = [];
    for (const r of data.shopping_results ?? []) {
      const url = r.link || r.product_link;
      if (!url) continue;
      try {
        out.push({ title: r.title, url, source: detectSource(new URL(url).hostname) });
      } catch {
        /* skip bad url */
      }
    }
    return rankByShop(out);
  }
}

// Sort known shopping domains first; keep at most 6.
function rankByShop(candidates: SearchCandidate[]): SearchCandidate[] {
  const isShop = (c: SearchCandidate) =>
    SHOP_DOMAINS.some((d) => {
      try {
        return new URL(c.url).hostname.includes(d);
      } catch {
        return false;
      }
    });
  return [...candidates]
    .sort((a, b) => Number(isShop(b)) - Number(isShop(a)))
    .slice(0, 6);
}

function decodeDdgHref(href: string | undefined): string | null {
  if (!href) return null;
  try {
    // DDG wraps results as //duckduckgo.com/l/?uddg=<encoded>
    const u = new URL(href, "https://duckduckgo.com");
    const uddg = u.searchParams.get("uddg");
    if (uddg) return decodeURIComponent(uddg);
    return href.startsWith("http") ? href : null;
  } catch {
    return null;
  }
}

/** Choose the configured provider (SerpAPI if a key is set, else DuckDuckGo). */
export function getSearchProvider(): SearchProvider {
  if (process.env.SERPAPI_KEY) return new SerpApiProvider(process.env.SERPAPI_KEY);
  return new DuckDuckGoProvider();
}
