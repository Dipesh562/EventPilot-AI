"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import { AppShell } from "@/components/AppShell";
import { MissingDraftCard } from "@/components/MissingDraftCard";
import { MAX_COORDINATORS, MIN_COORDINATORS } from "@/lib/constants";
import { formatINR } from "@/lib/format";
import { usePlan } from "@/lib/plan-context";
import { getEffectiveCoordinatorCount, type BudgetCategory } from "@/lib/schema";
import { getBudgetLineTotal, getBudgetTotal, getCategoryTotal } from "@/lib/validators";

const CATEGORY_META: Record<BudgetCategory, { label: string; color: string }> = {
  food: { label: "Food", color: "#2563EB" },
  venue: { label: "Venue", color: "#4F46E5" },
  equipment: { label: "Equipment", color: "#0284C7" },
  decoration: { label: "Decor", color: "#DB2777" },
  marketing: { label: "Marketing", color: "#EA580C" },
  logistics: { label: "Logistics", color: "#0D9488" },
  other: { label: "Other", color: "#475569" },
  contingency: { label: "Reserve", color: "#047857" },
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

function BudgetContent(): ReactElement | null {
  const { result, isRunning, add50Guests, cutBudget20, runScenario } = usePlan();
  const [customGuests, setCustomGuests] = useState("");
  const [customBudget, setCustomBudget] = useState("");
  const [customCoords, setCustomCoords] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!result) return null;

  const { input, draft } = result;
  const effectiveCoord = getEffectiveCoordinatorCount(input);

  if (!draft) {
    return <MissingDraftCard title="Budget" />;
  }

  const totalSpend = getBudgetTotal(draft.budget);
  const perGuest = Math.round(totalSpend / Math.max(1, input.guestCount));
  const categoryBreakdown = (Object.keys(CATEGORY_META) as BudgetCategory[])
    .map((cat) => ({
      category: cat,
      ...CATEGORY_META[cat],
      amount: getCategoryTotal(draft.budget, cat),
    }))
    .filter((entry) => entry.amount > 0);

  const handleScenario = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const g = customGuests.trim() ? Number(customGuests) : input.guestCount;
    const b = customBudget.trim() ? Number(customBudget) : input.budget;
    const c = customCoords.trim() ? Number(customCoords) : effectiveCoord;

    if (!Number.isInteger(g) || g < 1) {
      setError("Guests must be ≥ 1.");
      return;
    }
    if (!Number.isFinite(b) || b <= 0) {
      setError("Budget must be > ₹0.");
      return;
    }
    if (!Number.isInteger(c) || c < MIN_COORDINATORS || c > MAX_COORDINATORS) {
      setError(`Coordinators must be ${MIN_COORDINATORS}–${MAX_COORDINATORS}.`);
      return;
    }
    setError(null);
    await runScenario(
      { ...input, guestCount: g, budget: Math.round(b), coordinatorCount: c },
      `${g} guests · ${formatINR(b)} · ${c} coords`,
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Budget</h1>
          <p className="mt-0.5 text-xs text-[#475569] tabular-nums">
            {formatINR(totalSpend)} of {formatINR(input.budget)} · {formatINR(perGuest)}/guest
          </p>
        </div>
        <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
          AI estimates
        </span>
      </header>

      {totalSpend > 0 && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
            {categoryBreakdown.map((seg) => (
              <div
                key={seg.category}
                title={`${seg.label}: ${formatINR(seg.amount)}`}
                style={{
                  width: `${Math.max(2, (seg.amount / totalSpend) * 100)}%`,
                  backgroundColor: seg.color,
                }}
                className="h-full border-r border-white last:border-r-0"
              />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {categoryBreakdown.map((seg) => (
              <div key={seg.category} className="flex items-center gap-1.5 tabular-nums">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-medium text-[#334155]">{seg.label}</span>
                <span className="text-[#475569]">
                  {Math.round((seg.amount / totalSpend) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead className="bg-[#F8FAFC]">
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5 text-right">Qty × Unit</th>
                <th className="px-4 py-2.5 text-right">Share</th>
                <th className="px-4 py-2.5 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {draft.budget.map((line) => {
                const sub = getBudgetLineTotal(line);
                const share = totalSpend > 0 ? Math.round((sub / totalSpend) * 100) : 0;
                return (
                  <tr key={line.id} title={line.rationale} className="hover:bg-[#F8FAFC]/60">
                    <td className="px-4 py-3 text-xs font-medium text-[#475569]">
                      {CATEGORY_META[line.category].label}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#0F172A]">{line.item}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-[#334155] tabular-nums">
                      {line.quantity} × {formatINR(line.unitCost)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[#475569] tabular-nums">
                      {share}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-[#0F172A] tabular-nums">
                      {formatINR(sub)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-[#F8FAFC]">
              <tr className="border-t border-[#E2E8F0] font-semibold">
                <td colSpan={4} className="px-4 py-3 text-right text-xs text-[#334155]">
                  Total
                </td>
                <td className="px-4 py-3 text-right text-[#0F172A] tabular-nums">
                  {formatINR(totalSpend)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <section
        aria-labelledby="what-if-heading"
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 print:hidden"
      >
        <span role="status" aria-live="polite" className="sr-only">
          {isRunning ? "Recalculating What-If scenario." : ""}
        </span>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="what-if-heading" className="text-sm font-semibold text-[#0F172A]">
            What-If
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void add50Guests()}
              className={`rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#2563EB] disabled:opacity-50 ${FOCUS_RING}`}
            >
              {isRunning ? "Updating…" : "+50 Guests"}
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void cutBudget20()}
              className={`rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#2563EB] disabled:opacity-50 ${FOCUS_RING}`}
            >
              {isRunning ? "Updating…" : "Budget -20%"}
            </button>
            <button
              type="button"
              disabled={isRunning || effectiveCoord <= 1}
              onClick={() => {
                const nextCoord = Math.max(1, effectiveCoord - 2);
                void runScenario({ ...input, coordinatorCount: nextCoord }, "-2 Coordinators");
              }}
              className={`rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#2563EB] disabled:opacity-50 ${FOCUS_RING}`}
            >
              {isRunning ? "Updating…" : "-2 Coordinators"}
            </button>
          </div>
        </div>

        <form onSubmit={handleScenario} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end">
          <div>
            <label htmlFor="whatIfGuests" className="block text-xs font-medium text-[#334155]">
              Guests
            </label>
            <input
              id="whatIfGuests"
              type="number"
              min={1}
              disabled={isRunning}
              value={customGuests}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "whatif-error" : undefined}
              onChange={(e) => setCustomGuests(e.target.value)}
              placeholder={String(input.guestCount)}
              className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#64748B] tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            />
          </div>
          <div>
            <label htmlFor="whatIfBudget" className="block text-xs font-medium text-[#334155]">
              Budget (₹)
            </label>
            <input
              id="whatIfBudget"
              type="number"
              min={1}
              disabled={isRunning}
              value={customBudget}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "whatif-error" : undefined}
              onChange={(e) => setCustomBudget(e.target.value)}
              placeholder={String(input.budget)}
              className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#64748B] tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            />
          </div>
          <div>
            <label htmlFor="whatIfCoords" className="block text-xs font-medium text-[#334155]">
              Coordinators
            </label>
            <input
              id="whatIfCoords"
              type="number"
              min={MIN_COORDINATORS}
              max={MAX_COORDINATORS}
              disabled={isRunning}
              value={customCoords}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "whatif-error" : undefined}
              onChange={(e) => setCustomCoords(e.target.value)}
              placeholder={String(effectiveCoord)}
              className="mt-1 block w-full rounded-md border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#64748B] tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            />
          </div>
          <button
            type="submit"
            disabled={isRunning}
            className={`rounded-md bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 ${FOCUS_RING}`}
          >
            {isRunning ? "Checking…" : "Re-check"}
          </button>
        </form>
        {error && (
          <p id="whatif-error" role="alert" className="mt-2 text-xs text-[#BE123C]">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

export default function BudgetPage(): ReactElement {
  return (
    <AppShell>
      <BudgetContent />
    </AppShell>
  );
}
