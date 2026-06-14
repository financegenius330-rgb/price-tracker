import { prisma } from "../db";
import { scrapeProduct, ScrapeError } from "../scraper";
import { recommend, computeStats, alertShouldTrigger } from "../pricing/engine";
import { sendAlert } from "../notifications";

// Tracking engine: the orchestration layer between the scraper, the pricing
// engine and the notification system. It re-checks prices per retailer source,
// records history, promotes products to "active" once a price is readable,
// and fires alerts. Nothing here ever throws — products degrade gracefully to
// "price_missing" (page reachable, no price) or "failed_scrape" (unreachable).

export interface RefreshOutcome {
  productId: string;
  name: string;
  oldPrice: number | null;
  newPrice: number | null;
  status: string;
  changed: boolean;
  alertsTriggered: number;
  error?: string;
}

/** Re-check one product, record history, handle status, and fire alerts. */
export async function refreshProduct(productId: string): Promise<RefreshOutcome> {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw new Error("Product not found");

  try {
    const scraped = await scrapeProduct(product.canonicalUrl);
    const oldPrice = product.currentPrice;
    const newPrice = scraped.price;
    const changed = oldPrice == null || Math.abs(newPrice - oldPrice) > 0.001;

    await prisma.$transaction([
      prisma.product.update({
        where: { id: product.id },
        data: {
          currentPrice: newPrice,
          currency: scraped.currency || product.currency,
          imageUrl: product.imageUrl || scraped.imageUrl,
          name: product.name || scraped.name,
          status: "active", // a successful read always promotes to active
          attempts: 0,
          lastError: null,
          lastCheckedAt: new Date(),
        },
      }),
      prisma.priceHistory.create({
        data: { productId: product.id, price: newPrice },
      }),
    ]);

    // Backfill basePrice on % alerts that were created before we had a price.
    await prisma.alert.updateMany({
      where: { productId: product.id, dropPercent: { not: null }, basePrice: null },
      data: { basePrice: newPrice },
    });

    const alertsTriggered = await checkAlerts(product.id, oldPrice, newPrice, {
      name: product.name,
      url: product.canonicalUrl,
      currency: scraped.currency || product.currency,
    });

    return {
      productId: product.id,
      name: product.name,
      oldPrice,
      newPrice,
      status: "active",
      changed,
      alertsTriggered,
    };
  } catch (err) {
    // Soft failure: keep the product, bump attempts, degrade status.
    const message =
      err instanceof ScrapeError || err instanceof Error
        ? err.message
        : "Unknown error";
    // "Could not detect a price" => page reachable but unparseable => price_missing.
    // Anything else (HTTP error, timeout, network) => failed_scrape.
    const status = /detect a price/i.test(message) ? "price_missing" : "failed_scrape";
    const attempts = product.attempts + 1;

    await prisma.product.update({
      where: { id: product.id },
      data: { attempts, status, lastError: message, lastCheckedAt: new Date() },
    });

    return {
      productId: product.id,
      name: product.name,
      oldPrice: product.currentPrice,
      newPrice: product.currentPrice,
      status,
      changed: false,
      alertsTriggered: 0,
      error: message,
    };
  }
}

/**
 * Refresh every tracked product. We keep retrying price_missing/failed_scrape
 * products on each run, since retailers may unblock or restock over time.
 */
export async function refreshAll(): Promise<RefreshOutcome[]> {
  const products = await prisma.product.findMany({
    select: { id: true },
  });
  const outcomes: RefreshOutcome[] = [];
  // Sequential to stay gentle on target sites and avoid rate-limit bans.
  for (const { id } of products) {
    outcomes.push(await refreshProduct(id));
  }
  return outcomes;
}

async function checkAlerts(
  productId: string,
  oldPrice: number | null,
  newPrice: number,
  meta: { name: string; url: string; currency: string }
): Promise<number> {
  const alerts = await prisma.alert.findMany({
    where: { productId, triggered: false },
  });

  let triggered = 0;
  for (const alert of alerts) {
    if (alertShouldTrigger(newPrice, alert)) {
      await prisma.alert.update({
        where: { id: alert.id },
        data: { triggered: true, triggeredAt: new Date() },
      });

      const history = await prisma.priceHistory.findMany({
        where: { productId },
        orderBy: { timestamp: "asc" },
      });
      const rec = recommend(computeStats(history));

      await sendAlert({
        productName: meta.name,
        productUrl: meta.url,
        oldPrice: oldPrice ?? newPrice,
        newPrice,
        currency: meta.currency,
        reason: rec.reason,
      });
      triggered++;
    }
  }
  return triggered;
}
