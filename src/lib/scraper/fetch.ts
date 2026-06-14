// Low-level page fetching, shared by the scraper and the resolver.
// Follows redirects (so short links like amzn.eu resolve to the real page)
// and reports the FINAL url so callers can canonicalize it.

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export class FetchError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export interface FetchedPage {
  /** URL after all redirects were followed. */
  finalUrl: string;
  html: string;
  status: number;
}

export async function fetchPage(
  url: string,
  timeoutMs = 15_000
): Promise<FetchedPage> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
      },
      signal: controller.signal,
      redirect: "follow",
    });
    if (!res.ok) {
      throw new FetchError(`Site returned HTTP ${res.status}`, res.status);
    }
    return { finalUrl: res.url || url, html: await res.text(), status: res.status };
  } catch (err) {
    if (err instanceof FetchError) throw err;
    throw new FetchError(
      err instanceof Error && err.name === "AbortError"
        ? "Request timed out"
        : "Failed to fetch the page"
    );
  } finally {
    clearTimeout(timeout);
  }
}

export { USER_AGENT };
