"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatMoney, formatDate } from "@/lib/format";
import { ExternalLink } from "@/components/ExternalLink";

type Availability = "in_stock" | "out_of_stock" | "limited" | "unknown";

interface Offer {
  name: string;
  retailer: string;
  retailerName: string;
  url: string;
  price: number | null;
  currency: string;
  imageUrl?: string;
  availability: Availability;
  rating?: number;
  reviewCount?: number;
  matchScore?: number;
  lastChecked: string;
  status: "active" | "price_missing" | "failed_scrape";
  isFallback: boolean;
}

const AVAILABILITY_PILL: Record<Availability, { label: string; cls: string } | null> = {
  in_stock: { label: "In stock", cls: "bg-green-100 text-green-700" },
  out_of_stock: { label: "Out of stock", cls: "bg-rose-100 text-rose-600" },
  limited: { label: "Limited stock", cls: "bg-amber-100 text-amber-700" },
  unknown: null,
};

export function AddProductForm({ initialQuery }: { initialQuery?: string }) {
  const router = useRouter();

  const [input, setInput] = useState(initialQuery ?? "");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [query, setQuery] = useState("");
  const [typed, setTyped] = useState("");
  const [corrected, setCorrected] = useState(false);

  // Selection / tracking state
  const [selected, setSelected] = useState<string | null>(null); // offer url
  const [targetPrice, setTargetPrice] = useState("");
  const [tracking, setTracking] = useState(false);

  const runSearch = useCallback(async (q: string) => {
    const value = q.trim();
    if (!value) return;
    setError(null);
    setSearching(true);
    setOffers(null);
    setSelected(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: value }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Search failed.");
        return;
      }
      setQuery(data.query);
      setTyped(value);
      setCorrected(!!data.corrected);
      setOffers(data.offers as Offer[]);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSearching(false);
    }
  }, []);

  // Auto-run the search when arriving from the home hero (?q=...).
  const autoRan = useRef(false);
  useEffect(() => {
    if (initialQuery && !autoRan.current) {
      autoRan.current = true;
      runSearch(initialQuery);
    }
  }, [initialQuery, runSearch]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    runSearch(input);
  }

  function selectOffer(o: Offer) {
    setSelected(o.url);
    setTargetPrice(o.price ? (o.price * 0.9).toFixed(2) : "");
    setError(null);
  }

  async function track(o: Offer) {
    setError(null);
    setTracking(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: o.name,
          retailer: o.retailer,
          url: o.url,
          price: o.price,
          currency: o.currency,
          imageUrl: o.imageUrl,
          status: o.status,
          isFallback: o.isFallback,
          targetPrice: targetPrice || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.id) {
          router.push(`/product/${data.id}`);
          return;
        }
        setError(data.error || "Could not start tracking.");
        return;
      }
      router.push(`/product/${data.id}`);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setTracking(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={onSubmit} className="space-y-2">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Search "PlayStation 5" or paste a product link'
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
          />
          <button
            type="submit"
            disabled={searching}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-dark disabled:opacity-60"
          >
            {searching ? "Searching…" : "Search"}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          We compare prices across French stores, then you pick one to track.
        </p>
      </form>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-inset ring-red-600/20">
          {error}
        </div>
      )}

      {searching && (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-50"
            />
          ))}
        </div>
      )}

      {offers && (
        <div>
          {corrected && query.toLowerCase() !== typed.toLowerCase() && (
            <p className="mb-2 text-xs text-slate-500">
              Showing results for <strong className="text-slate-700">{query}</strong>{" "}
              <span className="text-slate-400">(you typed “{typed}”)</span>
            </p>
          )}

          {offers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <div className="text-3xl">🔍</div>
              <p className="mt-2 text-sm font-medium text-slate-700">
                We couldn&apos;t auto-find listings for “{query}”.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Keyless search is limited — for full results add a search API key
                (see README). Meanwhile, search it directly on a store:
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {storeSearchLinks(query).map((s) => (
                  <ExternalLink
                    key={s.name}
                    href={s.url}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-brand hover:text-brand"
                  >
                    {s.name} ↗
                  </ExternalLink>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Found it? Paste the product link in the search box above to track
                it.
              </p>
            </div>
          ) : (
            <>
              <h2 className="mb-2 text-sm font-semibold text-slate-700">
                {offers.length} offer{offers.length > 1 ? "s" : ""} for “{query}”
              </h2>
              <ComparisonSummary offers={offers} />
              <div className="space-y-2">
                {offers.map((o) => (
                  <OfferCard
                    key={o.url}
                    offer={o}
                    tag={priceTag(o, offers)}
                    avg={avgPrice(offers)}
                    expanded={selected === o.url}
                    tracking={tracking}
                    targetPrice={targetPrice}
                    onSelect={() => selectOffer(o)}
                    onCancel={() => setSelected(null)}
                    onTargetChange={setTargetPrice}
                    onTrack={() => track(o)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

type PriceTag = "cheapest" | "priciest" | null;

function pricedPrices(all: Offer[]): number[] {
  return all.filter((o) => o.price != null).map((o) => o.price as number);
}

function avgPrice(all: Offer[]): number | null {
  const p = pricedPrices(all);
  return p.length ? p.reduce((s, x) => s + x, 0) / p.length : null;
}

// Tag an offer relative to the others: cheapest / most expensive.
// Only tags when there are at least two priced offers with different prices.
function priceTag(offer: Offer, all: Offer[]): PriceTag {
  if (offer.price == null) return null;
  const prices = pricedPrices(all);
  if (prices.length < 2) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return null;
  if (offer.price === min) return "cheapest";
  if (offer.price === max) return "priciest";
  return null;
}

// Cross-retailer comparison header: best price, average, and potential savings.
function ComparisonSummary({ offers }: { offers: Offer[] }) {
  const prices = pricedPrices(offers);
  if (prices.length < 2) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const avg = prices.reduce((s, x) => s + x, 0) / prices.length;
  const best = offers.find((o) => o.price === min);
  const save = max - min;
  const savePct = max > 0 ? Math.round((save / max) * 100) : 0;
  const currency = offers.find((o) => o.price != null)?.currency || "EUR";

  return (
    <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-3 text-center shadow-sm">
      <div>
        <div className="text-[10px] uppercase tracking-wide text-slate-400">
          Best price
        </div>
        <div className="font-bold text-green-600">{formatMoney(min, currency)}</div>
        <div className="truncate text-[10px] text-slate-400">
          {best?.retailerName}
        </div>
      </div>
      <div className="border-x border-slate-100">
        <div className="text-[10px] uppercase tracking-wide text-slate-400">
          Average
        </div>
        <div className="font-bold text-slate-700">{formatMoney(avg, currency)}</div>
        <div className="text-[10px] text-slate-400">{prices.length} offers</div>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-wide text-slate-400">
          Save up to
        </div>
        <div className="font-bold text-brand">{formatMoney(save, currency)}</div>
        <div className="text-[10px] text-slate-400">−{savePct}%</div>
      </div>
    </div>
  );
}

function OfferCard({
  offer,
  tag,
  avg,
  expanded,
  tracking,
  targetPrice,
  onSelect,
  onCancel,
  onTargetChange,
  onTrack,
}: {
  offer: Offer;
  tag: PriceTag;
  avg: number | null;
  expanded: boolean;
  tracking: boolean;
  targetPrice: string;
  onSelect: () => void;
  onCancel: () => void;
  onTargetChange: (v: string) => void;
  onTrack: () => void;
}) {
  const priceLabel =
    offer.price != null
      ? formatMoney(offer.price, offer.currency)
      : "Prix temporairement indisponible";

  // Value vs the average of the other offers (a simple price-position signal).
  const delta =
    offer.price != null && avg && avg > 0
      ? Math.round(((offer.price - avg) / avg) * 100)
      : null;

  const ring = expanded
    ? "border-brand ring-1 ring-brand/30"
    : tag === "cheapest"
      ? "border-green-300 ring-1 ring-green-400/40"
      : "border-slate-200";

  return (
    <div className={`rounded-xl border bg-white p-3 shadow-sm transition ${ring}`}>
      <div className="flex gap-3">
        {offer.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={offer.imageUrl}
            alt={offer.name}
            className="h-20 w-20 flex-shrink-0 rounded-lg border border-slate-100 bg-white object-contain p-1"
          />
        ) : (
          <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-2xl">
            🛍️
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              {offer.retailerName}
            </span>
            {AVAILABILITY_PILL[offer.availability] && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                  AVAILABILITY_PILL[offer.availability]!.cls
                }`}
              >
                {AVAILABILITY_PILL[offer.availability]!.label}
              </span>
            )}
            {offer.rating != null && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-600">
                ★ {offer.rating.toFixed(1)}
                {offer.reviewCount ? (
                  <span className="text-slate-400">
                    ({formatCount(offer.reviewCount)})
                  </span>
                ) : null}
              </span>
            )}
            <span className="text-[10px] text-slate-400">
              updated {formatDate(offer.lastChecked)}
            </span>
          </div>
          <h3 className="mt-1 line-clamp-2 text-sm font-medium">{offer.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span
              className={`font-bold ${
                offer.price != null
                  ? "text-slate-900"
                  : "text-xs font-medium text-amber-600"
              }`}
            >
              {priceLabel}
            </span>
            {tag === "cheapest" && (
              <span className="inline-flex flex-shrink-0 items-center gap-0.5 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-green-700">
                ↓ Cheapest
              </span>
            )}
            {tag === "priciest" && (
              <span className="inline-flex flex-shrink-0 items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-500">
                ↑ Most expensive
              </span>
            )}
            {delta != null && delta !== 0 && tag == null && (
              <span
                className={`text-[11px] font-medium ${
                  delta < 0 ? "text-green-600" : "text-slate-400"
                }`}
              >
                {delta > 0 ? "+" : ""}
                {delta}% vs avg
              </span>
            )}
          </div>
          <ExternalLink
            href={offer.url}
            className="mt-1 inline-block text-xs text-brand hover:underline"
          >
            View on {offer.retailerName} ↗ (opens in a new tab)
          </ExternalLink>
        </div>
      </div>

      {/* Track action */}
      <div className="mt-3 border-t border-slate-100 pt-3">
        {offer.isFallback ? (
          <p className="text-xs text-slate-500">
            Couldn&apos;t pin a single product here. Open the link above to pick
            the exact product, then paste it back to track.
          </p>
        ) : expanded ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-medium text-slate-500">
                Alert when price ≤ (optional)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={targetPrice}
                onChange={(e) => onTargetChange(e.target.value)}
                placeholder="e.g. 399.99"
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
              />
            </div>
            <button
              onClick={onTrack}
              disabled={tracking}
              className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white transition hover:bg-brand-dark disabled:opacity-60"
            >
              {tracking ? "Starting…" : "Start tracking"}
            </button>
            <button
              onClick={onCancel}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={onSelect}
            className="w-full rounded-lg bg-brand/10 px-3 py-1.5 text-sm font-medium text-brand transition hover:bg-brand/20"
          >
            Track this {offer.price == null ? "(price will update later)" : ""}
          </button>
        )}
      </div>
    </div>
  );
}

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

// Honest fallback for the empty state: direct "search this store" links for the
// big general retailers (these clearly say "search", they're not fake offers).
function storeSearchLinks(q: string): { name: string; url: string }[] {
  const e = encodeURIComponent(q);
  return [
    { name: "Amazon.fr", url: `https://www.amazon.fr/s?k=${e}` },
    { name: "Cdiscount", url: `https://www.cdiscount.com/search/10/${e}.html` },
    { name: "Fnac", url: `https://www.fnac.com/SearchResult/ResultList.aspx?Search=${e}` },
    { name: "Zalando", url: `https://www.zalando.fr/recherche/?q=${e}` },
    { name: "eBay", url: `https://www.ebay.fr/sch/i.html?_nkw=${e}` },
    { name: "Google", url: `https://www.google.com/search?tbm=shop&q=${e}` },
  ];
}
