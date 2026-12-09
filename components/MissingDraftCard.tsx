import Link from "next/link";
import type { ReactElement } from "react";

interface MissingDraftCardProps {
  title: string;
}

/** Shared empty-draft fallback card linking back to Overview. */
export function MissingDraftCard({ title }: MissingDraftCardProps): ReactElement {
  return (
    <div className="mx-auto max-w-4xl rounded-xl border border-[#E2E8F0] bg-white p-6">
      <h1 className="text-lg font-semibold text-[#0F172A]">{title}</h1>
      <Link
        href="/plan"
        className="mt-3 inline-block rounded text-xs font-medium text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
      >
        ← Back to Overview
      </Link>
    </div>
  );
}

