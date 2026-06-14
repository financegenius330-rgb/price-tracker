// Local cron alternative: `npm run refresh`
// Re-scrapes every product, records history, and fires alerts.
// Schedule with Windows Task Scheduler / cron, or use Vercel Cron in prod.

// Load .env before importing anything that reads process.env (Prisma).
try {
  process.loadEnvFile();
} catch {
  /* no .env file — rely on the ambient environment */
}

async function main() {
  const { refreshAll } = await import("../src/lib/tracking/engine");
  console.log("Refreshing all tracked products…");
  const outcomes = await refreshAll();
  for (const o of outcomes) {
    if (o.error) {
      console.log(`  ✗ ${o.name}: ${o.error}`);
    } else {
      console.log(
        `  ✓ ${o.name}: ${o.oldPrice} -> ${o.newPrice}` +
          (o.alertsTriggered ? ` (${o.alertsTriggered} alert sent)` : "")
      );
    }
  }
  console.log(`Done. ${outcomes.length} products processed.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .then(() => process.exit(0));
