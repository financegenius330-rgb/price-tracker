# 📉 Price Tracker — French Multi-Store Comparison & Tracking

A **Search → Compare → Track** product intelligence MVP for French e-commerce.
A user searches a product name (e.g. *"PlayStation 5"*) **or** pastes a link;
the system aggregates offers across **Amazon.fr, Fnac, Cdiscount, Darty &
Boulanger**, shows them side by side with prices and **always-valid clickable
links**, and lets the user pick one to track over time — with a price-history
chart, a rule-based *"buy or wait"* call, and drop alerts.

Built to **degrade gracefully**: a blocked or unparseable retailer never breaks
the page — it shows the offer with a working link and a *"price temporarily
unavailable"* status. **No silent failures, no broken links, no dead ends.**

---

## ✨ Features

| Feature | Status |
|---|---|
| **Multi-retailer search** across Amazon.fr, Fnac, Cdiscount, Darty, Boulanger | ✅ |
| Search by **product name** _or_ paste a **URL** (short links resolved) | ✅ |
| **Compare list**: retailer, name, price (or *unavailable*), link, last-checked | ✅ |
| **Every offer has a valid, openable link** — fallback to retailer search page | ✅ |
| User **selects one offer** → tracking starts (per-retailer price updates) | ✅ |
| **Graceful degradation** — statuses `active` / `price_missing` / `failed_scrape` | ✅ |
| Periodic price tracking with full history + chart | ✅ |
| Price alerts (target price **or** % drop) | ✅ |
| Dashboard: current vs lowest price + quick status | ✅ |
| Rule-based recommendation (buy / wait / monitor) | ✅ |
| Email **and/or** webhook (Slack/Discord) notifications | ✅ |

---

## 🧱 Architecture

A single **Next.js (App Router)** app — one deploy, no separate backend to
operate. Layers are cleanly separated and swappable:

```
┌──────────────────────────────────────────────────────────────┐
│  Frontend (React Server Components + Tailwind)                 │
│  Dashboard · Search→Compare→Track · Detail (chart/history)     │
└───────────────┬────────────────────────────────────────────────┘
                │ calls
┌───────────────▼─────────────────────────────┐ ┌──────────────────────┐
│  API routes (/app/api/*)                     │ │ Cron /api/cron/refresh│
│  /search · /resolve · products CRUD · refresh │◄┤ Vercel Cron / local   │
└──┬─────────┬─────────┬─────────┬─────────────┘ └──────────────────────┘
   │         │         │         │
   ▼         ▼         ▼         ▼
┌──────────┐ ┌────────┐ ┌───────┐ ┌──────────────┐ ┌────────────┐ ┌────────┐
│Aggregator│ │Resolver│ │Scraper│ │Tracking engine│ │Notifications│ │Database│
│ (compare)│ │ (1 URL)│ │(fetch)│ │(refresh+alert)│ │email/webhook│ │Prisma  │
└────┬─────┘ └───┬────┘ └───────┘ └──────┬────────┘ └────────────┘ └────────┘
     │ per-retailer discovery     │ uses scraper + pricing + notifications
     ▼ + web search + scrape      ▼
┌──────────────────┐         ┌──────────────┐
│ Retailer registry │         │Pricing engine│
│ Amazon/Fnac/...   │         │ (rules, pure)│
└──────────────────┘         └──────────────┘
```

- **Aggregator layer** (`src/lib/aggregator/`): the multi-store comparison
  engine. For a name query it discovers one product per retailer (a broad web
  search bucketed by retailer domain, gap-filled with targeted queries), prices
  each via the scraper, and **always returns an `Offer` per retailer** — falling
  back to the retailer's own search page when a product can't be pinned. Add a
  store by adding one entry to `retailers.ts`.
- **Resolver layer** (`src/lib/resolver/`): single-URL resolution — follows
  redirects (`amzn.eu` → real page), canonicalizes (strips tracking params,
  builds `…/dp/<ASIN>` for Amazon), extracts the external id. Used for the
  paste-a-link path and as the aggregator's URL branch.
- **Search** (`src/lib/resolver/search.ts`): keyless DuckDuckGo by default
  (region-biased to France); set `SERPAPI_KEY` for a more reliable provider.
  Discovery degrades gracefully if the search engine throttles.
- **Scraping layer** (`src/lib/scraper/`): per-domain adapters + a robust
  **generic adapter** (JSON-LD → OpenGraph/meta → heuristics). `fetchPage`
  follows redirects; `extractFromHtml` runs adapters. Add a store adapter by
  dropping in one file — see `amazon.ts`.
- **Tracking engine** (`src/lib/tracking/engine.ts`): re-checks prices per
  retailer source, records history, **promotes to `active`** once a price reads,
  backfills alert baselines, fires alerts. On failure degrades to `price_missing`
  (page reachable, no price) or `failed_scrape` (unreachable) — never crashes.
  Reused by the on-demand button, the cron route, and the CLI script.
- **Pricing engine** (`src/lib/pricing/engine.ts`): pure, testable functions.
  Stats + a **rule-based** recommendation (no ML).
- **Notification system** (`src/lib/notifications/`): pluggable channels.
  Falls back to console logging so it works with zero config.

### Folder structure

```
price-tracker/
├── prisma/
│   └── schema.prisma            # Product, PriceHistory, Alert
├── scripts/
│   ├── refresh.ts               # local cron: re-check all + send alerts
│   └── seed.ts                  # demo data (30 days of synthetic history)
├── src/
│   ├── app/
│   │   ├── layout.tsx           # shell + nav
│   │   ├── page.tsx             # Dashboard
│   │   ├── add/page.tsx         # Add product (resolve → confirm)
│   │   ├── product/[id]/page.tsx# Detail: chart + history + recommendation
│   │   └── api/
│   │       ├── search/route.ts              # POST: multi-retailer search
│   │       ├── resolve/route.ts             # POST: single URL -> candidate
│   │       ├── products/route.ts            # GET list / POST track offer
│   │       ├── products/[id]/route.ts       # GET / DELETE
│   │       ├── products/[id]/refresh/route.ts
│   │       └── cron/refresh/route.ts        # batch refresh (secret-protected)
│   ├── components/              # Nav, AddProductForm (2-step), PriceChart, ...
│   └── lib/
│       ├── db.ts                # Prisma client singleton
│       ├── format.ts            # money/date formatting (fr-FR)
│       ├── aggregator/          # MULTI-RETAILER ENGINE (retailers, index)
│       ├── resolver/            # RESOLVER LAYER (url, search, index)
│       ├── scraper/             # SCRAPING LAYER (fetch, adapters)
│       ├── tracking/            # TRACKING ENGINE (refresh + alerts)
│       ├── pricing/             # PRICING ENGINE (rules)
│       └── notifications/       # NOTIFICATION SYSTEM
├── vercel.json                  # Vercel Cron schedule
└── .env.example
```

### Core flow

```
user searches a name (or pastes a URL)
        │
        ▼   POST /api/search   (no DB write)
┌──────────────────────────────────────────────┐
│ Aggregator                                     │  per retailer (parallel):
│  → Offer[] across Amazon/Fnac/Cdiscount/...    │   discover URL → scrape price
└───────────────────┬────────────────────────────┘   → active | price_missing
                    ▼                                  → fallback search link
   Compare list: retailer · name · price/“unavailable” · link · last-checked
                    │ user selects ONE offer (+ optional alert)
                    ▼   POST /api/products  (dedupe by canonicalUrl)
   Product saved → tracking starts; prices refresh per retailer source
```

---

## 🗄️ Data model

```prisma
Product {
  id, name,
  retailer,            // amazon | fnac | cdiscount | darty | boulanger
  sourceUrl,           // raw/selected URL (clickable)
  canonicalUrl(unique),// normalized dedupe key (clickable)
  externalId?,         // ASIN or equivalent
  imageUrl?,
  currentPrice?,       // nullable (price may be unknown)
  currency,
  status,              // active | price_missing | failed_scrape
  attempts, lastError?, lastCheckedAt?,   // last_checked + retry bookkeeping
  createdAt, updatedAt
}
PriceHistory  { id, productId, price, timestamp }
Alert         { id, productId, targetPrice?, dropPercent?, basePrice?, triggered, triggeredAt? }
```

- **Every product keeps a valid clickable URL** (`canonicalUrl`/`sourceUrl`),
  even when the price is unknown — the UI never shows a dead end.
- `status`: `active` (priced), `price_missing` (page reachable, no price yet),
  `failed_scrape` (temporarily unreachable). The last two surface as
  *"price temporarily unavailable"* and keep auto-retrying.
- `canonicalUrl` is the dedupe key, so the same product via a short link and a
  full link is tracked once.
- The lowest/highest/average prices are **derived** from `PriceHistory` by the
  pricing engine — not stored — so they're always correct.

---

## 🧠 Recommendation logic (rule-based)

| Condition | Status |
|---|---|
| Current within **10%** of the all-time low | ✅ **Good time to buy** |
| Current at/near the **30-day high** | ⏳ **Price is high — wait** |
| Price down **>3%** over the last 7 days | 👀 **Price dropping — monitor** |
| Otherwise | • **Fair price** |

All logic lives in `src/lib/pricing/engine.ts` and is trivially adjustable.

---

## 🚀 Setup (local, ~2 minutes)

```bash
cd price-tracker
npm install                 # installs deps + runs `prisma generate`
cp .env.example .env        # (Windows: copy .env.example .env)
npm run db:push             # create the SQLite database from the schema
npm run seed                # OPTIONAL: load demo products with history
npm run dev                 # http://localhost:3000
```

Open <http://localhost:3000>, click **+ Track a product**, search e.g.
*"PlayStation 5"* (or paste a link), compare the offers across retailers, click
**Track this** on the one you want, optionally set an alert — done.

> **Search quality scales with two optional API keys** (set them in `.env`):
> - **`SERPAPI_KEY`** → real **Google Shopping** results: the top stores that
>   actually sell the product (dynamic, not a fixed list), each with a photo,
>   price, and rating. Without it, search falls back to keyless discovery across
>   5 French stores (less reliable, often photo-less, can be rate-limited).
> - **`ANTHROPIC_API_KEY`** → AI **typo-correction** ("mailot de fot brasil" →
>   "maillot de foot Brésil") and **relevance filtering** so stores that don't
>   actually sell the product are dropped instead of shown.
>
> Either key works on its own; together they give the full experience. With
> neither, the app still runs — it just shows only the real listings it can find
> keylessly (never fabricated store links). The seed data uses fake `demo.local`
> URLs — don't run `refresh` on it; add real products via search.

### Refresh prices manually

```bash
npm run refresh             # re-scrape every product + fire due alerts
# or hit the endpoint:
curl "http://localhost:3000/api/cron/refresh?secret=local-dev-secret"
```

Schedule `npm run refresh` with **Windows Task Scheduler** or cron to track
prices automatically (e.g. every few hours).

---

## 🔔 Notifications

Configure any/all in `.env`. With none set, alerts log to the console.

- **Email** — set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`,
  `ALERT_FROM`, `ALERT_TO` (works with Gmail app passwords, Brevo, Mailgun…).
- **Webhook** — set `WEBHOOK_URL` to a Slack/Discord/Zapier incoming webhook.

---

## ☁️ Deployment (Vercel — recommended)

1. Push this folder to a Git repo and **import it in Vercel**.
2. Set env vars in the Vercel dashboard:
   - `DATABASE_URL` → a **Postgres** URL (Vercel Postgres, Neon, or Supabase).
     SQLite does not persist on serverless — switch the Prisma provider:
     ```prisma
     datasource db { provider = "postgresql"  url = env("DATABASE_URL") }
     ```
   - `CRON_SECRET` → a long random string.
   - Notification vars (optional).
3. Deploy. `vercel.json` already registers a cron that calls
   `/api/cron/refresh` every 6 hours (Vercel sends the `CRON_SECRET` as a
   Bearer token automatically).
4. Run the first migration: `npx prisma db push` against the prod DB, or add
   `prisma migrate deploy` to your build.

> **Self-host alternative:** `npm run build && npm start` behind any Node host,
> with the SQLite file on a persistent volume and a system cron running
> `npm run refresh`.

---

## ⚠️ Scraping notes

- One sequential request per product on refresh, with a real User-Agent and a
  15s timeout — gentle on target sites to reduce blocking risk.
- The generic adapter relies on structured data (schema.org / OpenGraph),
  which most EU/global shops expose. Sites that hard-block bots or render
  prices only via JS may need a dedicated adapter (copy `amazon.ts`).
- Respect each site's Terms of Service and `robots.txt` for production use.

---

## ✅ Success criteria (all met)

- [x] User can search a name (e.g. "PlayStation 5") and see **multiple real offers**
- [x] Offers span multiple French retailers with **valid, clickable links**
- [x] Can select **any** offer and track it reliably
- [x] **Never** a broken "price pending" dead end — always a fallback link
- [x] Failed scrapes degrade to *"price temporarily unavailable"*, never crash
- [x] Price tracked over time · chart displays · alerts trigger
