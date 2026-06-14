import Link from "next/link";
import { prisma } from "@/lib/db";
import { computeStats, recommend } from "@/lib/pricing/engine";
import { formatMoney } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { ProductStatusPill } from "@/components/ProductStatusPill";
import { HeroSearch } from "@/components/HeroSearch";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await prisma.product.findMany({
    orderBy: { createdAt: "desc" },
    include: { history: { orderBy: { timestamp: "asc" } } },
  });

  return (
    <div className="space-y-8">
      <HeroSearch />

      {products.length === 0 ? (
        <HowItWorks />
      ) : (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Your tracked products</h2>
            <span className="text-sm text-slate-500">
              {products.length} tracked
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {products.map((p) => {
              const stats = computeStats(p.history);
              const rec = recommend(stats);
              const hasPrice = p.currentPrice != null;
              const lowest = stats?.lowest ?? p.currentPrice ?? 0;
              const atLowest =
                hasPrice && Math.abs((p.currentPrice as number) - lowest) < 0.01;
              return (
                <Link
                  key={p.id}
                  href={`/product/${p.id}`}
                  className="group flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand hover:shadow-md"
                >
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.imageUrl}
                      alt=""
                      className="h-20 w-20 flex-shrink-0 rounded-xl object-contain"
                    />
                  ) : (
                    <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl">
                      🛍️
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                        {p.retailer}
                      </span>
                      <ProductStatusPill status={p.status} />
                    </div>
                    <h3 className="mt-1 line-clamp-2 text-sm font-medium group-hover:text-brand">
                      {p.name}
                    </h3>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-lg font-bold">
                        {hasPrice ? formatMoney(p.currentPrice as number, p.currency) : "—"}
                      </span>
                      {hasPrice && (
                        <span className="text-xs text-slate-400">
                          low {formatMoney(lowest, p.currency)}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      {hasPrice ? (
                        <StatusBadge status={rec.status} label={rec.label} />
                      ) : (
                        <span className="text-xs text-amber-600">
                          Waiting for first price…
                        </span>
                      )}
                      {atLowest && (
                        <span className="text-xs font-medium text-green-600">
                          lowest ever
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { icon: "🔍", title: "Search", text: "Type a product or paste a link." },
    { icon: "⚖️", title: "Compare", text: "See the cheapest store, with photos." },
    { icon: "🔔", title: "Track", text: "Get alerted when the price drops." },
  ];
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">How it works</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {steps.map((s, i) => (
          <div
            key={s.title}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand">
                {i + 1}
              </span>
              <span className="text-xl">{s.icon}</span>
            </div>
            <h3 className="mt-2 font-semibold">{s.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{s.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
