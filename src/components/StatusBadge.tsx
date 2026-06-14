import type { RecommendationStatus } from "@/lib/pricing/engine";

const STYLES: Record<RecommendationStatus, string> = {
  buy: "bg-green-100 text-green-800 ring-green-600/20",
  wait: "bg-red-100 text-red-800 ring-red-600/20",
  monitor: "bg-amber-100 text-amber-800 ring-amber-600/20",
  neutral: "bg-slate-100 text-slate-700 ring-slate-500/20",
};

const ICONS: Record<RecommendationStatus, string> = {
  buy: "✅",
  wait: "⏳",
  monitor: "👀",
  neutral: "•",
};

export function StatusBadge({
  status,
  label,
}: {
  status: RecommendationStatus;
  label: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}
    >
      <span aria-hidden>{ICONS[status]}</span>
      {label}
    </span>
  );
}
