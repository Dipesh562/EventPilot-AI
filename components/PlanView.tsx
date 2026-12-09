"use client";

import { useState } from "react";
import { formatPlanAsMarkdown } from "@/lib/export";
import type { OrchestrationResult } from "@/lib/orchestrator";
import { addDaysToDate, type EventInput, type PlanStatus } from "@/lib/schema";
import {
  formatINR,
  getBudgetLineTotal,
  getBudgetTotal,
  getCategoryTotal,
} from "@/lib/validators";

interface PlanViewProps {
  result: OrchestrationResult;
  isRunning: boolean;
  onRetry: () => void;
  onApplyAdjustedInput: (nextInput: EventInput) => void;
  onAdd50Guests?: () => void;
  onCutBudget20?: () => void;
  onInjectClash?: () => void;
}

type PlanTab = "schedule" | "budget" | "checklist" | "issues";

function StatusBadge({ status }: { status: PlanStatus }) {
  const styles: Record<PlanStatus, { bg: string; icon: string }> = {
    "Checks passed": {
      bg: "border-[#176B42]/30 bg-[#ECF7F0] text-[#176B42]",
      icon: "✓",
    },
    "Needs your decision": {
      bg: "border-[#B3261E]/30 bg-[#FDF0EF] text-[#B3261E]",
      icon: "▲",
    },
    "Not feasible as entered": {
      bg: "border-[#B3261E]/30 bg-[#FDF0EF] text-[#B3261E]",
      icon: "✕",
    },
    "Partially checked": {
      bg: "border-[#8F5600]/30 bg-[#FEF6E6] text-[#8F5600]",
      icon: "!",
    },
  };
  const cfg = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${cfg.bg}`}
    >
      <span aria-hidden="true">{cfg.icon}</span>
      <span>{status}</span>
    </span>
  );
}

export function PlanView({
  result,
  isRunning,
  onRetry,
  onApplyAdjustedInput,
  onAdd50Guests,
  onCutBudget20,
  onInjectClash,
}: PlanViewProps) {
  const [activeTab, setActiveTab] = useState<PlanTab>("schedule");
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const handleCopyPlan = async () => {
    const markdown = formatPlanAsMarkdown(result);
    try {
      await navigator.clipboard.writeText(markdown);
      setCopyFeedback("Copied Markdown to clipboard.");
      setTimeout(() => setCopyFeedback(null), 2500);
    } catch {
      setCopyFeedback("Clipboard permission blocked — select and copy from print view instead.");
    }
  };

  const {
    input,
    status,
    feasibility,
    plan,
    draft,
    checks,
    passedCount,
    totalCount,
    issues,
    resolvedIssueIds,
    changes,
    repairRounds,
    notes,
    criticSucceeded,
    error,
  } = result;

  // Infeasible state (0 AI calls)
  if (!feasibility.feasible) {
    return (
      <section aria-label="Feasibility verdict" className="space-y-4">
        <div className="rounded-xl border border-[#B3261E]/35 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF1F5] pb-3">
            <StatusBadge status={status} />
            <span className="text-xs font-semibold text-[#516075]">
              Stopped before calling AI (0 API calls)
            </span>
          </div>

          <h2 className="mt-4 font-display text-xl font-bold text-[#16202E]">
            This budget cannot cover your food floor and 5% reserve
          </h2>
          <p className="mt-1.5 text-sm text-[#3A4759]">{feasibility.reason}</p>

          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
              <dt className="text-xs font-semibold text-[#516075]">Entered budget</dt>
              <dd className="mt-1 text-lg font-bold text-[#16202E] tabular-nums">
                {formatINR(input.budget)}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
              <dt className="text-xs font-semibold text-[#516075]">
                Food floor (your assumption)
              </dt>
              <dd className="mt-1 text-lg font-bold text-[#16202E] tabular-nums">
                {formatINR(feasibility.foodTotal)}
              </dd>
            </div>
            <div className="rounded-lg border border-[#2447D8]/30 bg-[#EEF2FF] p-3">
              <dt className="text-xs font-semibold text-[#2447D8]">
                Minimum budget for {input.guestCount} guests
              </dt>
              <dd className="mt-1 text-lg font-bold text-[#16202E] tabular-nums">
                {formatINR(feasibility.minRequiredBudget)}
              </dd>
            </div>
            <div className="rounded-lg border border-[#2447D8]/30 bg-[#EEF2FF] p-3">
              <dt className="text-xs font-semibold text-[#2447D8]">
                Max guests at {formatINR(input.budget)}
              </dt>
              <dd className="mt-1 text-lg font-bold text-[#16202E] tabular-nums">
                {feasibility.maxGuestsAtBudget !== null
                  ? `${feasibility.maxGuestsAtBudget} guests`
                  : "Unlimited"}
              </dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-wrap gap-2 print:hidden">
            <button
              type="button"
              disabled={isRunning}
              onClick={() =>
                onApplyAdjustedInput({
                  ...input,
                  budget: feasibility.minRequiredBudget,
                })
              }
              className="rounded-lg bg-[#2447D8] px-4 py-2 text-xs font-bold text-white hover:bg-[#1C38B0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50"
            >
              Run with minimum budget ({formatINR(feasibility.minRequiredBudget)})
            </button>
            {feasibility.maxGuestsAtBudget !== null && feasibility.maxGuestsAtBudget >= 1 && (
              <button
                type="button"
                disabled={isRunning}
                onClick={() =>
                  onApplyAdjustedInput({
                    ...input,
                    guestCount: feasibility.maxGuestsAtBudget!,
                  })
                }
                className="rounded-lg border border-[#2447D8] bg-white px-4 py-2 text-xs font-bold text-[#2447D8] hover:bg-[#EEF2FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50"
              >
                Run with {feasibility.maxGuestsAtBudget} guests
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyPlan}
              className="rounded-lg border border-[#C6D0DC] bg-white px-3 py-2 text-xs font-bold text-[#16202E] hover:bg-[#F7F8FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8]"
            >
              Copy plan
            </button>
          </div>
          {copyFeedback && (
            <p role="status" className="mt-2 text-xs font-medium text-[#176B42] print:hidden">
              {copyFeedback}
            </p>
          )}
        </div>
      </section>
    );
  }

  const totalSpend = draft ? getBudgetTotal(draft.budget) : 0;
  const foodSpend = draft ? getCategoryTotal(draft.budget, "food") : 0;
  const contingencySpend = draft ? getCategoryTotal(draft.budget, "contingency") : 0;
  const requiredFood = Math.round(input.guestCount * input.foodFloorPerGuest * 100) / 100;
  const requiredContingency = Math.ceil(input.budget * 0.05);
  const criticalCount = issues.filter((i) => i.severity === "critical").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;

  const tabs: Array<{ id: PlanTab; label: string; count?: number }> = [
    { id: "schedule", label: "Schedule", count: draft?.schedule.length },
    { id: "budget", label: "Budget", count: draft?.budget.length },
    { id: "checklist", label: "Checklist", count: draft?.checklist.length },
    { id: "issues", label: "Issues & Checks", count: issues.length },
  ];

  return (
    <section aria-label="Verified event run sheet" className="space-y-4">
      {/* Error / Retry banner while preserving partial results */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-[#B3261E]/35 bg-[#FDF0EF] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#B3261E]">
              Step &ldquo;{error.step}&rdquo; interrupted
            </p>
            <p className="mt-0.5 text-sm text-[#4A1C19] break-words">
              {error.message}
              {draft
                ? ` Partial results (Draft v${draft.version}) are preserved below.`
                : ""}
            </p>
          </div>
          {error.retryable && (
            <button
              type="button"
              disabled={isRunning}
              onClick={onRetry}
              className="shrink-0 rounded-lg bg-[#B3261E] px-4 py-2 text-xs font-bold text-white hover:bg-[#8E1D16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B3261E] disabled:opacity-50"
            >
              Retry run
            </button>
          )}
        </div>
      )}

      {/* Status Summary Bar (F12) */}
      <div className="rounded-xl border border-[#D8DEE6] bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={status} />
            {totalCount > 0 && (
              <span className="text-sm font-bold text-[#16202E] tabular-nums">
                {passedCount} of {totalCount} checks passed
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#516075] tabular-nums">
            {draft && <span>Draft v{draft.version}</span>}
            <span>Repair rounds: {repairRounds}/2</span>
            <span>
              AI critic: {criticSucceeded ? "Completed" : "Not completed"}
            </span>
          </div>
        </div>
        <p className="mt-2 text-xs text-[#516075]">
          {status === "Checks passed"
            ? passedCount === totalCount
              ? "All 10 deterministic checks and Devil's Advocate review passed. This verifies listed rules, not real-world vendor availability."
              : `${passedCount} of ${totalCount} deterministic checks passed (only warning-level items remain) and Devil's Advocate review completed. This verifies listed rules, not real-world vendor availability.`
            : status === "Partially checked"
              ? "Deterministic code rules ran, but the AI judgement review did not finish."
              : "Critical issues remain after repair; review the Issues tab before proceeding."}
        </p>

        {/* Stress test & export actions (Phase 7) */}
        {draft && (
          <div className="mt-3 border-t border-[#EEF1F5] pt-3 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              {onAdd50Guests && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onAdd50Guests}
                  className="rounded-lg border border-[#C6D0DC] bg-[#FAFBFC] px-3 py-1.5 text-xs font-bold text-[#16202E] hover:border-[#2447D8] hover:bg-[#EEF2FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50"
                >
                  +50 guests
                </button>
              )}
              {onCutBudget20 && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onCutBudget20}
                  className="rounded-lg border border-[#C6D0DC] bg-[#FAFBFC] px-3 py-1.5 text-xs font-bold text-[#16202E] hover:border-[#2447D8] hover:bg-[#EEF2FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50"
                >
                  Budget -20%
                </button>
              )}
              {onInjectClash && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onInjectClash}
                  className="rounded-lg border border-[#8F5600]/40 bg-[#FEF6E6] px-3 py-1.5 text-xs font-bold text-[#8F5600] hover:bg-[#FDEBC8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8F5600] disabled:opacity-50"
                >
                  Inject a clash
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyPlan}
                className="rounded-lg border border-[#2447D8]/35 bg-[#EEF2FF] px-3 py-1.5 text-xs font-bold text-[#2447D8] hover:bg-[#E0E7FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8]"
              >
                Copy plan
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-[#C6D0DC] bg-white px-3 py-1.5 text-xs font-bold text-[#16202E] hover:bg-[#F7F8FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8]"
              >
                Print
              </button>
            </div>
            {copyFeedback && (
              <p role="status" className="mt-2 text-xs font-semibold text-[#176B42]">
                {copyFeedback}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Signature Revision Ledger (F9) */}
      {draft && (
        <div className="rounded-xl border border-[#D8DEE6] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#16202E]">
              Revision Ledger
            </h2>
            <span className="text-xs font-semibold text-[#516075] tabular-nums">
              {changes.length} diff{changes.length === 1 ? "" : "s"} computed in code
            </span>
          </div>
          {changes.length === 0 ? (
            <p className="mt-2 text-sm text-[#516075]">
              {repairRounds === 0
                ? "Initial draft cleared critical checks without repair edits."
                : "Repair ran without modifying tracked line items."}
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {changes.map((change) => (
                <li
                  key={change.id}
                  className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#16202E]">{change.what}</span>
                    {change.injected ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#8F5600]/30 bg-[#FEF6E6] px-2 py-0.5 text-[11px] font-bold text-[#8F5600]">
                        Injected for testing
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-bold text-[#2447D8]">
                        Round {change.round} · Issue {change.issueId}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:gap-2">
                    <span className="line-through text-[#B3261E] tabular-nums">
                      {change.before}
                    </span>
                    <span aria-hidden="true" className="hidden sm:inline text-[#516075]">
                      →
                    </span>
                    <span className="font-semibold text-[#176B42] tabular-nums">
                      {change.after}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Plan Tabs (F11) */}
      {draft && (
        <div className="rounded-xl border border-[#D8DEE6] bg-white shadow-xs">
          <div
            role="tablist"
            aria-label="Run sheet sections"
            onKeyDown={(e) => {
              const idx = tabs.findIndex((t) => t.id === activeTab);
              if (idx < 0) return;
              if (e.key === "ArrowRight") {
                e.preventDefault();
                const next = tabs[(idx + 1) % tabs.length]!;
                setActiveTab(next.id);
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                const prev = tabs[(idx - 1 + tabs.length) % tabs.length]!;
                setActiveTab(prev.id);
              }
            }}
            className="flex overflow-x-auto border-b border-[#E5EAF0] px-2 pt-2"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 border-b-2 px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2447D8] ${
                    selected
                      ? "border-[#2447D8] text-[#2447D8]"
                      : "border-transparent text-[#516075] hover:text-[#16202E]"
                  }`}
                >
                  {tab.label}
                  {typeof tab.count === "number" && (
                    <span className="ml-1.5 rounded-full bg-[#F1F4F8] px-1.5 py-0.5 text-[11px] text-[#516075] tabular-nums">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Schedule Panel */}
          {activeTab === "schedule" && (
            <div
              role="tabpanel"
              id="panel-schedule"
              aria-labelledby="tab-schedule"
              className="p-4 space-y-4"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5EAF0] text-xs uppercase tracking-wide text-[#516075]">
                      <th className="py-2 pr-3 font-semibold">Time</th>
                      <th className="py-2 pr-3 font-semibold">Activity</th>
                      <th className="py-2 pr-3 font-semibold">Location</th>
                      <th className="py-2 font-semibold">Owner role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F5]">
                    {draft.schedule.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="py-2.5 pr-3 font-semibold text-[#16202E] whitespace-nowrap tabular-nums">
                          {item.start}–{item.end}
                        </td>
                        <td className="py-2.5 pr-3 text-[#16202E]">
                          <span className="mr-1.5 text-xs font-mono text-[#516075]">{item.id}</span>
                          {item.activity}
                        </td>
                        <td className="py-2.5 pr-3 text-[#3A4759]">{item.location}</td>
                        <td className="py-2.5 text-[#3A4759]">{item.ownerRole}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {plan && (
                <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#516075]">
                    Team roles ({plan.roles.length})
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {plan.roles.map((r) => (
                      <span
                        key={r.name}
                        className="rounded-md border border-[#D8DEE6] bg-white px-2.5 py-1 text-xs font-medium text-[#16202E] tabular-nums"
                      >
                        {r.name} × {r.headcount}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Budget Panel */}
          {activeTab === "budget" && (
            <div
              role="tabpanel"
              id="panel-budget"
              aria-labelledby="tab-budget"
              className="p-4 space-y-4"
            >
              <div className="rounded-lg border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-2 text-xs text-[#3A4759]">
                <strong>Honesty note:</strong> Line unit costs are <strong>AI estimates, not vendor quotes</strong>. The food floor ({formatINR(input.foodFloorPerGuest)}/guest) is <strong>your assumption</strong>. All totals are calculated in code.
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
                  <div className="text-xs font-semibold text-[#516075]">Estimated total</div>
                  <div className="mt-1 text-lg font-bold text-[#16202E] tabular-nums">
                    {formatINR(totalSpend)}{" "}
                    <span className="text-xs font-normal text-[#516075]">
                      / {formatINR(input.budget)}
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
                  <div className="text-xs font-semibold text-[#516075]">
                    Food allocation (floor {formatINR(requiredFood)})
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#16202E] tabular-nums">
                    {formatINR(foodSpend)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
                  <div className="text-xs font-semibold text-[#516075]">
                    Contingency (min {formatINR(requiredContingency)})
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#16202E] tabular-nums">
                    {formatINR(contingencySpend)}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5EAF0] text-xs uppercase tracking-wide text-[#516075]">
                      <th className="py-2 pr-3 font-semibold">Category</th>
                      <th className="py-2 pr-3 font-semibold">Item (AI estimate)</th>
                      <th className="py-2 pr-3 text-right font-semibold">Qty × Unit</th>
                      <th className="py-2 text-right font-semibold">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F5]">
                    {draft.budget.map((line) => (
                      <tr key={line.id} className="align-top">
                        <td className="py-2.5 pr-3 text-xs font-semibold uppercase text-[#516075]">
                          {line.category}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-[#16202E]">
                            <span className="mr-1.5 text-xs font-mono text-[#516075]">{line.id}</span>
                            {line.item}
                          </div>
                          <div className="text-xs text-[#516075]">{line.rationale}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right whitespace-nowrap text-[#3A4759] tabular-nums">
                          {line.quantity} × {formatINR(line.unitCost)}
                        </td>
                        <td className="py-2.5 text-right font-semibold whitespace-nowrap text-[#16202E] tabular-nums">
                          {formatINR(getBudgetLineTotal(line))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#D8DEE6] font-bold">
                      <td colSpan={3} className="py-2.5 pr-3 text-right text-[#16202E]">
                        Code-verified total
                      </td>
                      <td className="py-2.5 text-right text-[#16202E] tabular-nums">
                        {formatINR(totalSpend)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Checklist Panel */}
          {activeTab === "checklist" && (
            <div
              role="tabpanel"
              id="panel-checklist"
              aria-labelledby="tab-checklist"
              className="p-4 space-y-4"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5EAF0] text-xs uppercase tracking-wide text-[#516075]">
                      <th className="py-2 pr-3 font-semibold">Due Date (IST)</th>
                      <th className="py-2 pr-3 font-semibold">Task</th>
                      <th className="py-2 pr-3 font-semibold">Owner</th>
                      <th className="py-2 font-semibold">Depends on</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F5]">
                    {[...draft.checklist]
                      .sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent)
                      .map((item) => {
                        const dueDate = addDaysToDate(input.eventDate, -item.daysBeforeEvent);
                        const matchingTask = plan?.tasks.find((t) => t.id === item.taskId);
                        return (
                          <tr key={item.taskId} className="align-top">
                            <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                              <div className="font-semibold text-[#16202E]">{dueDate}</div>
                              <div className="text-xs text-[#516075]">
                                {item.daysBeforeEvent === 0
                                  ? "Event day"
                                  : `${item.daysBeforeEvent}d before`}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-[#16202E]">
                              <span className="mr-1.5 text-xs font-mono text-[#516075]">
                                {item.taskId}
                              </span>
                              {item.action}
                            </td>
                            <td className="py-2.5 pr-3 text-[#3A4759]">{item.ownerRole}</td>
                            <td className="py-2.5 text-xs text-[#516075] tabular-nums">
                              {matchingTask && matchingTask.dependsOn.length > 0
                                ? matchingTask.dependsOn.join(", ")
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {plan && plan.risksToWatch.length > 0 && (
                <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#516075]">
                    Mastermind risks to watch
                  </h3>
                  <ul className="mt-1.5 list-disc pl-5 text-sm text-[#3A4759] space-y-1">
                    {plan.risksToWatch.map((risk, idx) => (
                      <li key={idx}>{risk}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Issues & Checks Panel */}
          {activeTab === "issues" && (
            <div
              role="tabpanel"
              id="panel-issues"
              aria-labelledby="tab-issues"
              className="p-4 space-y-5"
            >
              <div>
                <h3 className="text-sm font-bold text-[#16202E]">
                  Open issues ({criticalCount} critical, {warningCount} warning)
                </h3>
                {issues.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-[#176B42]/25 bg-[#ECF7F0] p-3 text-sm text-[#176B42]">
                    ✓ No open code or AI issues remain on Draft v{draft.version}.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2.5">
                    {issues.map((issue) => (
                      <li
                        key={issue.id}
                        className={`rounded-lg border p-3 ${
                          issue.severity === "critical"
                            ? "border-[#B3261E]/30 bg-[#FDF0EF]"
                            : "border-[#8F5600]/30 bg-[#FEF6E6]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-2 py-0.5 text-xs font-bold ${
                                issue.severity === "critical"
                                  ? "bg-[#B3261E] text-white"
                                  : "bg-[#8F5600] text-white"
                              }`}
                            >
                              {issue.severity === "critical" ? "▲ Critical" : "! Warning"}
                            </span>
                            <span className="text-xs font-bold text-[#16202E]">
                              {issue.id} · {issue.area}
                            </span>
                          </div>
                          <span className="text-xs font-medium text-[#516075]">
                            {issue.source === "rule" ? "Code rule" : "Devil's Advocate (AI)"}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-[#16202E]">
                          <strong>Evidence:</strong> {issue.evidence}
                        </p>
                        <p className="mt-1 text-sm text-[#273549]">
                          <strong>Fix:</strong> {issue.fix}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {resolvedIssueIds.length > 0 && (
                <div className="rounded-lg border border-[#176B42]/25 bg-[#ECF7F0] p-3 text-xs text-[#176B42]">
                  <strong>Resolved during repair:</strong> {resolvedIssueIds.join(", ")}
                </div>
              )}

              {notes.length > 0 && (
                <div className="rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-3">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#516075]">
                    Workhorse repair notes
                  </h4>
                  <ul className="mt-1.5 list-disc pl-5 text-sm text-[#3A4759] space-y-1">
                    {notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-[#16202E]">
                  Deterministic checks (V1–V10)
                </h3>
                <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {checks.map((chk) => (
                    <li
                      key={chk.id}
                      className="flex items-start gap-2 rounded-lg border border-[#E5EAF0] bg-[#FAFBFC] p-2.5 text-xs"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-bold ${
                          chk.passed
                            ? "bg-[#ECF7F0] text-[#176B42]"
                            : chk.severity === "critical"
                              ? "bg-[#FDF0EF] text-[#B3261E]"
                              : "bg-[#FEF6E6] text-[#8F5600]"
                        }`}
                      >
                        {chk.passed ? "✓" : chk.severity === "critical" ? "✕" : "!"}
                      </span>
                      <div>
                        <div className="font-bold text-[#16202E]">
                          {chk.id}: {chk.label}{" "}
                          <span className="font-normal text-[#516075]">
                            ({chk.passed ? "Passed" : "Failed"})
                          </span>
                        </div>
                        <div className="mt-0.5 text-[#516075]">{chk.detail}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

