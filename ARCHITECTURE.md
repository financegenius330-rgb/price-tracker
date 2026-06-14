# Price Tracker — v2 Architecture Audit & Rebuild Plan

_Senior architect review. Goal: evolve a working MVP into a platform that can
support **100k+ tracked products, thousands of users, multiple retailers and
countries** without a rewrite._

This document is the strategic deliverable. It states honestly **what is built
now**, **what changed in this pass**, and **what is planned** with concrete
schemas and module designs so the work can be executed incrementally.

---

## 1. Architecture review (current state)

```
Next.js (App Router) ── API routes ──┬── aggregator/  (multi-retailer search)
                                      ├── resolver/    (single-URL → product)
                                      ├── retailers/   (per-store adapters)   ← NEW
                                      ├── scraper/     (fetch + dispatch)
                                      ├── tracking/    (refresh + alerts)
                                      ├── pricing/     (rule-based advice)
                                      └── notifications/(email/webhook)
Prisma + SQLite (dev) / Postgres (prod target)
```

What already works well:
- Clean layer separation; pure pricing engine; append-only `PriceHistory`.
- Graceful degradation everywhere (never crashes; `price_missing`/`failed_scrape`).
- A real search→compare→track flow across 5 French retailers.

---

## 2. Identified weaknesses (and disposition)

| # | Weakness | Risk | Status |
|---|----------|------|--------|
| W1 | Retailer logic duplicated across `scraper/` and `aggregator/` | Maintainability | **Fixed this pass** — unified `retailers/` adapter registry |
| W2 | Price discovery depends on keyless DuckDuckGo (throttles) | Reliability | Mitigated (fewer requests, fallback); **needs paid search API / official feeds** (roadmap P1) |
| W3 | Refreshes run in the request path; no queue/workers | Scalability | **Roadmap P1** — background job system |
| W4 | One listing == one product; no canonical grouping | Data quality | **Roadmap P1** — canonical products + matching |
| W5 | No confidence scoring on matches | Data quality | **Roadmap P1** |
| W6 | Availability not persisted; no availability history | Data quality | Detection **added this pass**; persistence roadmap P1 |
| W7 | France/EUR assumptions; no country dimension | Extensibility | Adapters now carry `country`+`currency`; **schema multi-country roadmap P1** |
| W8 | SQLite single-writer; fine for dev, not for scale | Scalability | **Roadmap P0** — move prod to Postgres (Prisma provider swap) |
| W9 | No admin/observability of scraper health | Maintainability | **Roadmap P2** — admin dashboard + analytics tables |
| W10 | `Product` row is mutated on refresh (`currentPrice`) | Data quality | Acceptable (history is the source of truth); keep |

---

## 3. Refactoring plan (delivered this pass)

- **Retailer Adapter System** (`src/lib/retailers/`): a single `RetailerAdapter`
  interface implemented per store (`amazon/`, `fnac/`, `cdiscount/`, `darty/`,
  `boulanger/`) + a generic fallback + a registry. Each adapter declares
  `id, name, domain, country, currency, matches(), buildSearchUrl(),
  extract() → ListingData, externalId()`.
- `scraper/` reduced to **fetch + dispatch** (`extractFromHtml` delegates to the
  registry). `aggregator/` now consumes the registry (no duplicated config).
- **Availability detection** added to extraction (`in_stock | out_of_stock |
  limited | unknown`) and surfaced in the UI.
- Adding a retailer is now: create `retailers/<store>/index.ts`, register it.
  **No core logic changes** — satisfies requirement #1 and #14.

---

## 4. Target folder structure

```
src/lib/
  retailers/                 # ← retailer adapter system (DELIVERED)
    types.ts                 # RetailerAdapter, ListingData, Availability
    shared.ts                # generic extract + availability detection
    index.ts                 # registry + adapterForUrl + extractListing
    amazon/ fnac/ cdiscount/ darty/ boulanger/
  resolver/                  # URL → canonical product (DELIVERED)
  aggregator/                # multi-retailer search (DELIVERED, now uses registry)
  scraper/                   # fetch + dispatch (DELIVERED, slimmed)
  tracking/                  # refresh + alerts (DELIVERED)
  pricing/                   # rule-based advice (DELIVERED)
  notifications/             # email/webhook (DELIVERED)
  matching/                  # canonical product matching + confidence  (PLANNED P1)
  jobs/                      # queue, workers, schedulers               (PLANNED P1)
  analytics/                 # event capture + rollups                  (PLANNED P2)
app/
  admin/                     # internal ops dashboard                   (PLANNED P2)
```

---

## 5. Database improvements (target schema, PLANNED P1)

Move prod to **Postgres**. Introduce a **canonical product** above retailer
**listings**, make history the immutable source of truth, and add country.

```prisma
model CanonicalProduct {        // one real-world product
  id          String   @id @default(cuid())
  title       String
  brand       String?
  model       String?            // model number / GTIN / EAN when known
  category    String?
  imageUrl    String?
  country     String             // FR | BE | DE | ES | GB
  createdAt   DateTime @default(now())
  listings    Listing[]
}

model Listing {                  // one product on one retailer
  id            String   @id @default(cuid())
  canonicalId   String
  retailer      String           // adapter id
  url           String   @unique
  externalId    String?          // ASIN/SKU
  currency      String
  matchScore    Int              // 0–100 confidence vs canonical (req #4)
  currentPrice  Float?
  availability  String           // in_stock | out_of_stock | limited | unknown
  status        String           // active | price_missing | failed_scrape
  priorityTier  Int     @default(2) // adaptive refresh tier (req #9)
  lastCheckedAt DateTime?
  attempts      Int      @default(0)
  lastError     String?
  canonical     CanonicalProduct @relation(fields: [canonicalId], references: [id])
  history       PriceObservation[]
  @@index([retailer, status])
}

model PriceObservation {         // append-only; never overwritten (req #5,#6)
  id           String   @id @default(cuid())
  listingId    String
  price        Float?
  currency     String
  availability String
  observedAt   DateTime @default(now())
  listing      Listing  @relation(fields: [listingId], references: [id])
  @@index([listingId, observedAt])
}

model TrackedProduct {           // a user's subscription to a canonical product
  id          String @id @default(cuid())
  userId      String
  canonicalId String
  createdAt   DateTime @default(now())
  alerts      Alert[]
}

model ScrapeRun {                // observability (req #11)
  id        String   @id @default(cuid())
  retailer  String
  ok        Boolean
  ms        Int
  error     String?
  runAt     DateTime @default(now())
  @@index([retailer, runAt])
}
```

Migration path from the current `Product`/`PriceHistory`: backfill each
`Product` → one `CanonicalProduct` + one `Listing`; `PriceHistory` →
`PriceObservation`. Reversible, no data loss.

---

## 6. New services / modules (designs)

- **`matching/` — normalization + confidence (req #2,#3,#4).**
  `matchScore(listing, canonical)` = weighted blend of normalized **title
  similarity** (token-set / Jaro-Winkler), **brand** equality, **model/EAN/GTIN**
  exact match (dominant signal), and **price sanity** (within a band). Bands:
  `95+` exact, `80–94` probable (auto-link), `60–79` uncertain (hold for review),
  `<60` never auto-track. Users see only `≥80` by default.

- **`jobs/` — background workers + queue (req #8,#9,#10).**
  Use **BullMQ + Redis** (or Postgres-backed `pg-boss` to avoid a new service).
  Producers: a cron scheduler enqueues `refresh(listingId)` jobs. Workers run
  outside the request path, rate-limited per retailer domain, with retry/backoff.
  **Adaptive scheduling**: `nextCheckAt = now + tierInterval(priorityTier)`,
  where tier is derived from tracker count (popularity), recent price volatility,
  and last-change recency. Failures preserve data, bump `attempts`, reschedule.

- **`analytics/` — capture now, expose later (req #12).**
  Append events (`product_viewed`, `tracked`, `alert_fired`, `price_drop`) to an
  events table; nightly rollups for "most tracked", "biggest drops", "retailer
  performance" (success rate, latency from `ScrapeRun`).

- **`app/admin/` — ops dashboard (req #11).**
  Server-rendered, auth-gated: retailer success rates & latencies, recent
  failures, tracking counts, active alerts, refresh queue depth/lag, product
  stats. Reads `ScrapeRun` + aggregates.

---

## 7. Implementation roadmap

**P0 — Production foundation (1–2 days)**
- Swap Prisma provider to Postgres for prod (Neon/Supabase); keep SQLite for dev.
- Add `country`/`currency` end-to-end (adapters already carry them).

**P1 — Data quality & scale (1–2 weeks)**
- Canonical product + Listing + PriceObservation schema (section 5) + backfill.
- `matching/` with confidence scoring; show only ≥80 matches.
- `jobs/` queue + workers + adaptive scheduler; move all scraping off-request.
- Persist availability history.

**P2 — Operate & grow (ongoing)**
- Admin dashboard + `ScrapeRun` instrumentation.
- Analytics events + rollups.
- More retailers (just add adapters) and more countries (BE/DE/ES/GB).
- Replace keyless search with a paid Search API / official retailer feeds (W2).

---

## Requirement coverage map

| Req | Topic | Status |
|-----|-------|--------|
| 1 | Retailer adapter system | ✅ Delivered |
| 2 | Product resolver layer | ✅ Exists (`resolver/`) |
| 3 | Product normalization (grouping) | 🔜 P1 (`matching/`) |
| 4 | Confidence scoring | 🔜 P1 |
| 5 | Historical price DB (append-only) | ✅ Exists; → `PriceObservation` P1 |
| 6 | Availability tracking | ◑ Detection delivered; history P1 |
| 7 | Product images | ✅ Captured + displayed |
| 8 | Background job system | 🔜 P1 (`jobs/`) |
| 9 | Adaptive refresh | 🔜 P1 |
| 10 | Failure recovery | ✅ Delivered |
| 11 | Admin dashboard | 🔜 P2 |
| 12 | Analytics layer | 🔜 P2 |
| 13 | Multi-country | ◑ Adapters carry country/currency; schema P1 |
| 14 | Search experience (no Amazon default) | ✅ Delivered |
| 15 | Scalability audit | ✅ This document |
```
