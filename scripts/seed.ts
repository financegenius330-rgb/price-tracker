// Optional demo seed: `npm run seed`
// Creates two sample products with 30 days of synthetic price history so you
// can see the dashboard, charts and recommendations without scraping anything.

// Load .env before importing Prisma.
try {
  process.loadEnvFile();
} catch {
  /* no .env file — rely on the ambient environment */
}

import type { PrismaClient } from "@prisma/client";

const DAY = 24 * 60 * 60 * 1000;
let prisma: PrismaClient;

async function seedProduct(opts: {
  name: string;
  url: string;
  imageUrl?: string;
  base: number;
  // generator returns price for day index 0..29 (0 = oldest)
  curve: (day: number, base: number) => number;
  targetPrice?: number;
}) {
  await prisma.product.deleteMany({ where: { canonicalUrl: opts.url } });

  const prices = Array.from({ length: 30 }, (_, d) =>
    Math.round(opts.curve(d, opts.base) * 100) / 100
  );
  const current = prices[prices.length - 1];

  await prisma.product.create({
    data: {
      name: opts.name,
      retailer: "fnac",
      sourceUrl: opts.url,
      canonicalUrl: opts.url,
      currentPrice: current,
      currency: "EUR",
      status: "active",
      imageUrl: opts.imageUrl,
      history: {
        create: prices.map((price, d) => ({
          price,
          timestamp: new Date(Date.now() - (29 - d) * DAY),
        })),
      },
      ...(opts.targetPrice
        ? { alerts: { create: { targetPrice: opts.targetPrice, basePrice: prices[0] } } }
        : {}),
    },
  });
  console.log(`Seeded: ${opts.name} (now €${current})`);
}

async function main() {
  ({ prisma } = await import("../src/lib/db"));

  // Trending down -> should recommend "monitor" or "buy".
  await seedProduct({
    name: "Sony WH-1000XM5 Wireless Headphones",
    url: "https://demo.local/sony-xm5",
    base: 379,
    curve: (d, base) => base - d * 3 + Math.sin(d) * 6,
    targetPrice: 299,
  });

  // At its 30-day high -> should recommend "wait".
  await seedProduct({
    name: "Dyson V12 Vacuum Cleaner",
    url: "https://demo.local/dyson-v12",
    base: 499,
    curve: (d, base) => base - 40 + d * 1.4 + Math.cos(d) * 4,
  });

  console.log("Seed complete. Run `npm run dev` and open http://localhost:3000");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .then(() => process.exit(0));
