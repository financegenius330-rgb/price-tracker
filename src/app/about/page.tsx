import Link from "next/link";

export const metadata = {
  title: "About — Price Tracker",
};

export default function AboutPage() {
  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="rounded-2xl bg-gradient-to-br from-brand to-indigo-700 p-7 text-white shadow-sm">
        <h1 className="text-2xl font-bold">Compare prices. Track. Save.</h1>
        <p className="mt-2 max-w-xl text-sm text-indigo-100">
          Price Tracker searches major French retailers at once, shows you who
          has the best deal, and watches the price over time so you know exactly
          when to buy.
        </p>
        <Link
          href="/add"
          className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand transition hover:bg-indigo-50"
        >
          Search a product →
        </Link>
      </section>

      {/* How it works */}
      <section>
        <h2 className="mb-3 text-lg font-bold">How it works</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Step n="1" icon="🔍" title="Search">
            Type a product name (e.g. “PlayStation 5”) or paste a link.
          </Step>
          <Step n="2" icon="⚖️" title="Compare">
            See offers side by side across retailers, with the cheapest
            highlighted.
          </Step>
          <Step n="3" icon="🔔" title="Track">
            Pick one, set an alert, and we’ll watch the price and tell you when
            it drops.
          </Step>
        </div>
      </section>

      {/* Retailers */}
      <section>
        <h2 className="mb-3 text-lg font-bold">Stores we compare</h2>
        <div className="flex flex-wrap gap-2">
          {["Amazon.fr", "Fnac", "Cdiscount", "Darty", "Boulanger"].map((r) => (
            <span
              key={r}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm"
            >
              {r}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          More stores can be added easily — the system is built to be extended.
        </p>
      </section>

      {/* Features */}
      <section>
        <h2 className="mb-3 text-lg font-bold">What you get</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Feature icon="📊" title="Price history charts">
            Every product gets a chart so you can see if today’s price is
            actually a good deal.
          </Feature>
          <Feature icon="🟢" title="Buy / wait advice">
            A simple, honest recommendation based on the price history — no
            guesswork.
          </Feature>
          <Feature icon="✉️" title="Drop alerts">
            Get notified when a price hits your target or drops by a set
            percentage.
          </Feature>
          <Feature icon="🔗" title="Always a working link">
            If a price can’t be read, we still show the retailer link — never a
            dead end.
          </Feature>
        </div>
      </section>

      {/* Recommendation logic */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-bold">How the recommendation works</h2>
        <p className="mb-3 text-sm text-slate-500">
          Simple, transparent rules — no black-box AI:
        </p>
        <ul className="space-y-2 text-sm">
          <RuleRow color="bg-green-500" label="Good time to buy">
            Within 10% of the lowest price we’ve ever seen.
          </RuleRow>
          <RuleRow color="bg-red-500" label="Price is high — wait">
            At or near its highest price in the last 30 days.
          </RuleRow>
          <RuleRow color="bg-amber-500" label="Price dropping — monitor">
            Trending down over the past week; it may keep falling.
          </RuleRow>
        </ul>
      </section>

      <p className="text-center text-xs text-slate-400">
        Built as a lean MVP · prices are checked periodically and may differ
        from the retailer at the moment of purchase.
      </p>
    </div>
  );
}

function Step({
  n,
  icon,
  title,
  children,
}: {
  n: string;
  icon: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand">
          {n}
        </span>
        <span className="text-xl">{icon}</span>
      </div>
      <h3 className="mt-2 font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{children}</p>
    </div>
  );
}

function Feature({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <span className="text-2xl">{icon}</span>
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-0.5 text-sm text-slate-500">{children}</p>
      </div>
    </div>
  );
}

function RuleRow({
  color,
  label,
  children,
}: {
  color: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <span className={`mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full ${color}`} />
      <span>
        <strong className="font-semibold">{label}</strong>{" "}
        <span className="text-slate-500">— {children}</span>
      </span>
    </li>
  );
}
