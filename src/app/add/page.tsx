import Link from "next/link";
import { AddProductForm } from "@/components/AddProductForm";

export default async function AddPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;

  return (
    <div className="mx-auto max-w-lg">
      <Link href="/" className="text-sm text-slate-500 hover:text-slate-700">
        ← Back to home
      </Link>
      <h1 className="mb-1 mt-3 text-2xl font-bold">Search products</h1>
      <p className="mb-6 text-sm text-slate-500">
        Compare offers across stores, then track the one you want.
      </p>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <AddProductForm initialQuery={q} />
      </div>
    </div>
  );
}
