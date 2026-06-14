import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { computeStats, recommend } from "@/lib/pricing/engine";
import { formatMoney, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { ProductStatusPill } from "@/components/ProductStatusPill";
import { PriceChart } from "@/components/PriceChart";
import { ProductActions } from "@/components/ProductActions";
import { retailerNameFor } from "@/lib/aggregator";
import { ExternalLink } from "@/components/ExternalLink";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      history: { orderBy: { timestamp: "asc" } },
      alerts: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!product) notFound();

  const stats = computeStats(product.history);
  const rec = recommend(stats);
  const hasPrice = product.currentPrice != null;
  const activeAlert = product.alerts.find((a) => !a.triggered) ?? product.alerts[0];
  const money = (v: number | null | undefined) =>
    v != null ? formatMoney(v, product.currency) : "—";

  return (
    <div>
      <Link href="/" className="text-sm text-slate-500 hover:text-slate-700">
        ← Back to dashboard
      </Link>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt=""
            className="h-32 w-32 flex-shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-2"
          />
        ) : (
          <div className="flex h-32 w-32 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100 text-4xl">
            🛍️
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
              {product.retailer}
            </span>
            <ProductStatusPill status={product.status} />
            {product.externalId && (
              <span className="text-[10px] text-slate-400">
                {product.externalId}
              </span>
            )}
          </div>
          <h1 className="mt-1 text-lg font-bold leading-snug">{product.name}</h1>
          <ExternalLink
            href={product.sourceUrl || product.canonicalUrl}
            className="text-xs text-brand hover:underline"
          >
            {hostOf(product.canonicalUrl)} ↗
          </ExternalLink>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl font-bold">{money(product.currentPrice)}</span>
            {hasPrice && <StatusBadge status={rec.status} label={rec.label} />}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {hasPrice ? (
              rec.reason
            ) : (
              <>
                Price temporarily unavailable from {retailerNameFor(product.retailer)}.
                We&apos;ll keep checking automatically —{" "}
                <ExternalLink
                  href={product.sourceUrl || product.canonicalUrl}
                  className="text-brand hover:underline"
                >
                  view it on the retailer&apos;s site
                </ExternalLink>
                .
              </>
            )}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <ProductActions id={product.id} />
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Current" value={money(product.currentPrice)} />
        <Stat label="Lowest" value={money(stats?.lowest)} accent="text-green-600" />
        <Stat label="Highest" value={money(stats?.highest)} />
        <Stat label="Average" value={money(stats?.average)} />
      </div>

      {/* Chart */}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">
          Price history
        </h2>
        <PriceChart
          history={product.history.map((h) => ({
            price: h.price,
            timestamp: h.timestamp.toISOString(),
          }))}
          currency={product.currency}
          lowest={stats?.lowest}
          target={activeAlert?.targetPrice ?? null}
        />
      </section>

      {/* Alert */}
      {activeAlert && (
        <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
          <h2 className="mb-1 font-semibold text-slate-700">Alert</h2>
          {activeAlert.targetPrice != null && (
            <p>
              Notify when price ≤{" "}
              <strong>{money(activeAlert.targetPrice)}</strong>
            </p>
          )}
          {activeAlert.dropPercent != null && (
            <p>
              Notify on a <strong>{activeAlert.dropPercent}%</strong> drop
              {activeAlert.basePrice != null
                ? ` from ${money(activeAlert.basePrice)}`
                : " (baseline set on first price)"}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500">
            {activeAlert.triggered
              ? `Triggered ${activeAlert.triggeredAt ? formatDate(activeAlert.triggeredAt) : ""}`
              : "Active — waiting for the condition to be met."}
          </p>
        </section>
      )}

      {/* Raw history table */}
      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">
          Recorded prices
        </h2>
        {product.history.length === 0 ? (
          <p className="text-sm text-slate-400">
            No prices recorded yet. Use “Check price now” or wait for the next
            automatic refresh.
          </p>
        ) : (
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-sm">
              <tbody>
                {[...product.history].reverse().map((h) => (
                  <tr key={h.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 text-slate-500">
                      {formatDate(h.timestamp)}
                    </td>
                    <td className="py-1.5 text-right font-medium">
                      {money(h.price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-0.5 font-semibold ${accent ?? ""}`}>{value}</div>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
