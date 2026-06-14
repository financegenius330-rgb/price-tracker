"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from "recharts";

interface Point {
  price: number;
  timestamp: string;
}

export function PriceChart({
  history,
  currency,
  lowest,
  target,
}: {
  history: Point[];
  currency: string;
  lowest?: number;
  target?: number | null;
}) {
  const data = history.map((h) => ({
    t: new Date(h.timestamp).getTime(),
    price: h.price,
  }));

  const fmt = (v: number) =>
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(v);

  if (data.length < 2) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-400">
        Price history will appear here after the next refresh.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
          <XAxis
            dataKey="t"
            type="number"
            domain={["dataMin", "dataMax"]}
            scale="time"
            tickFormatter={(t) =>
              new Intl.DateTimeFormat("fr-FR", {
                day: "2-digit",
                month: "2-digit",
              }).format(new Date(t))
            }
            tick={{ fontSize: 11, fill: "#94a3b8" }}
            stroke="#cbd5e1"
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={fmt}
            tick={{ fontSize: 11, fill: "#94a3b8" }}
            width={64}
            stroke="#cbd5e1"
          />
          <Tooltip
            formatter={(v: number) => [fmt(v), "Price"]}
            labelFormatter={(t) =>
              new Intl.DateTimeFormat("fr-FR", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(t))
            }
            contentStyle={{ borderRadius: 8, fontSize: 12 }}
          />
          {lowest != null && (
            <ReferenceLine
              y={lowest}
              stroke="#16a34a"
              strokeDasharray="4 4"
              label={{ value: "low", position: "insideTopRight", fontSize: 10, fill: "#16a34a" }}
            />
          )}
          {target != null && (
            <ReferenceLine
              y={target}
              stroke="#4f46e5"
              strokeDasharray="4 4"
              label={{ value: "target", position: "insideBottomRight", fontSize: 10, fill: "#4f46e5" }}
            />
          )}
          <Line
            type="monotone"
            dataKey="price"
            stroke="#4f46e5"
            strokeWidth={2}
            dot={{ r: 2 }}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
