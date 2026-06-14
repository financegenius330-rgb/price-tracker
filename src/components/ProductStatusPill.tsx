const MAP: Record<string, { label: string; cls: string }> = {
  active: { label: "Tracking", cls: "bg-green-100 text-green-700" },
  price_missing: {
    label: "Price temporarily unavailable",
    cls: "bg-amber-100 text-amber-700",
  },
  failed_scrape: {
    label: "Price temporarily unavailable",
    cls: "bg-amber-100 text-amber-700",
  },
};

export function ProductStatusPill({ status }: { status: string }) {
  const s = MAP[status] ?? MAP.active;
  // Don't clutter the UI for the normal "active" case.
  if (status === "active") return null;
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${s.cls}`}>
      {s.label}
    </span>
  );
}
