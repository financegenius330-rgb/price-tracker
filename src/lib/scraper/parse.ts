// Shared parsing helpers used by all scraper adapters.

const CURRENCY_SYMBOLS: Record<string, string> = {
  "€": "EUR",
  $: "USD",
  "£": "GBP",
  "¥": "JPY",
  "₹": "INR",
  CHF: "CHF",
};

/**
 * Parse a human-formatted price string into a number.
 * Handles both EU ("1 299,99 €") and US ("$1,299.99") formats.
 */
export function parsePrice(raw: string | number | null | undefined): number | null {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;

  // Keep only digits and separators.
  let s = raw.replace(/[^\d.,]/g, "").trim();
  if (!s) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");

  if (lastComma > -1 && lastDot > -1) {
    // Whichever separator is last is the decimal separator.
    if (lastComma > lastDot) {
      // EU: "1.299,99" -> dot is thousands, comma is decimal.
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // US: "1,299.99" -> comma is thousands.
      s = s.replace(/,/g, "");
    }
  } else if (lastComma > -1) {
    // Only commas. If exactly 2 digits after the last comma -> decimal.
    const decimals = s.length - lastComma - 1;
    s = decimals === 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  }
  // Only dots (or none) -> already JS-parsable.

  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

/** Best-effort currency detection from a code or a price string. */
export function detectCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const upper = raw.toUpperCase().trim();
  if (/^[A-Z]{3}$/.test(upper)) return upper; // already an ISO code
  for (const [symbol, code] of Object.entries(CURRENCY_SYMBOLS)) {
    if (raw.includes(symbol)) return code;
  }
  return null;
}
