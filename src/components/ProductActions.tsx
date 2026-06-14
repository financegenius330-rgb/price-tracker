"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ProductActions({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"refresh" | "delete" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    setBusy("refresh");
    setMsg(null);
    try {
      const res = await fetch(`/api/products/${id}/refresh`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error || "Refresh failed.");
      } else if (data.changed) {
        setMsg(`Updated to ${data.newPrice}.`);
        router.refresh();
      } else {
        setMsg("Checked — price unchanged.");
        router.refresh();
      }
    } catch {
      setMsg("Network error.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm("Stop tracking this product? Its history will be deleted."))
      return;
    setBusy("delete");
    try {
      const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={refresh}
        disabled={busy !== null}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
      >
        {busy === "refresh" ? "Checking…" : "↻ Check price now"}
      </button>
      <button
        onClick={remove}
        disabled={busy !== null}
        className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-60"
      >
        Delete
      </button>
      {msg && <span className="text-xs text-slate-500">{msg}</span>}
    </div>
  );
}
