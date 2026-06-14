"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const EXAMPLES = ["PlayStation 5", "adidas Samba", "iPhone 15 Pro", "AirPods Pro", "Nintendo Switch 2"];

export function HeroSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");

  function go(query: string) {
    const v = query.trim();
    if (!v) return;
    router.push(`/add?q=${encodeURIComponent(v)}`);
  }

  return (
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand via-indigo-600 to-violet-700 px-6 py-10 text-white shadow-lg sm:px-10 sm:py-14">
      <p className="text-sm font-medium text-indigo-200">💸 Compare · Track · Save</p>
      <h1 className="mt-2 max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">
        Find the best price on anything you like.
      </h1>
      <p className="mt-2 max-w-xl text-sm text-indigo-100 sm:text-base">
        Search across French stores, see who&apos;s cheapest, and get alerted the
        moment a price drops.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        className="mt-6 flex max-w-xl gap-2"
      >
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            🔍
          </span>
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
            placeholder="Search a product, or paste a link…"
            className="w-full rounded-xl border-0 bg-white py-3 pl-10 pr-3 text-sm text-slate-900 shadow-sm outline-none ring-2 ring-transparent focus:ring-white/60"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-brand shadow-sm transition hover:bg-indigo-50"
        >
          Search
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs text-indigo-200">Try:</span>
        {EXAMPLES.map((x) => (
          <button
            key={x}
            onClick={() => go(x)}
            className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur transition hover:bg-white/25"
          >
            {x}
          </button>
        ))}
      </div>
    </section>
  );
}
