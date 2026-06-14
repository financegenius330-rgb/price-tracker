import * as cheerio from "cheerio";

// URL utilities: normalization, source detection, external-id (ASIN) extraction
// and canonicalization. Pure string/HTML logic — no network here.

const TRACKING_PARAMS = [
  /^utm_/i,
  /^ref$/i,
  /^ref_$/i,
  /^tag$/i,
  /^_encoding$/i,
  /^psc$/i,
  /^smid$/i,
  /^th$/i,
  /^gclid$/i,
  /^fbclid$/i,
  /^pd_rd_/i,
  /^pf_rd_/i,
  /^spm$/i,
];

export function looksLikeUrl(input: string): boolean {
  const s = input.trim();
  if (/\s/.test(s) && !/^https?:\/\//i.test(s)) return false;
  return /^https?:\/\//i.test(s) || /^[\w-]+(\.[\w-]+)+(\/|$)/.test(s);
}

export function normalizeUrl(input: string): string {
  let s = input.trim();
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  return s;
}

/** Map a hostname to a stable, human-friendly source id. */
export function detectSource(hostname: string): string {
  const h = hostname.replace(/^www\./, "").toLowerCase();
  if (h.includes("amazon") || h.includes("amzn")) return "amazon";
  const known = ["fnac", "cdiscount", "darty", "boulanger", "ebay", "aliexpress", "vinted", "leboncoin", "rakuten"];
  for (const k of known) if (h.includes(k)) return k;
  // Fall back to the registrable-ish domain label.
  const parts = h.split(".");
  return parts.length >= 2 ? parts[parts.length - 2] : h;
}

const ASIN_RE = /\b([A-Z0-9]{10})\b/;

/** Extract an Amazon ASIN (or null) from a URL path. */
export function extractAsin(url: string): string | null {
  try {
    const path = new URL(url).pathname;
    const m =
      path.match(/\/(?:dp|gp\/product|gp\/aw\/d|product|exec\/obidos\/asin)\/([A-Z0-9]{10})/i) ||
      path.match(/\/([A-Z0-9]{10})(?:[/?]|$)/);
    if (m) return m[1].toUpperCase();
    // Some short links carry the asin as a bare 10-char segment.
    const seg = path.split("/").find((p) => ASIN_RE.test(p) && p.length === 10);
    return seg ? seg.toUpperCase() : null;
  } catch {
    return null;
  }
}

/**
 * Produce a canonical, dedupe-friendly URL.
 * Priority:
 *   1. Amazon -> https://<host>/dp/<ASIN>
 *   2. <link rel="canonical"> from the page
 *   3. URL with tracking params + hash stripped
 */
export function canonicalizeUrl(
  finalUrl: string,
  html: string | null,
  source: string,
  externalId: string | null
): string {
  try {
    const u = new URL(finalUrl);

    if (source === "amazon" && externalId) {
      return `https://${u.hostname}/dp/${externalId}`;
    }

    if (html) {
      const $ = cheerio.load(html);
      const canonical =
        $('link[rel="canonical"]').attr("href") ||
        $('meta[property="og:url"]').attr("content");
      if (canonical) {
        try {
          return stripTracking(new URL(canonical, u).toString());
        } catch {
          /* fall through */
        }
      }
    }

    return stripTracking(finalUrl);
  } catch {
    return finalUrl;
  }
}

function stripTracking(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    const keep = new URLSearchParams();
    u.searchParams.forEach((value, key) => {
      if (!TRACKING_PARAMS.some((re) => re.test(key))) keep.set(key, value);
    });
    u.search = keep.toString();
    // Drop trailing slash on the path (but keep root "/").
    if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
      u.pathname = u.pathname.slice(0, -1);
    }
    return u.toString();
  } catch {
    return url;
  }
}
