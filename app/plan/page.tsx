"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import { AppShell } from "@/components/AppShell";
import { InfeasibleCard } from "@/components/InfeasibleCard";
import { IssueDecisionList } from "@/components/IssueDecisionList";
import { TeamWorkloadCard } from "@/components/TeamWorkloadCard";
import { computeReadinessScore, formatINR } from "@/lib/format";
import { usePlan } from "@/lib/plan-context";
import { getEffectiveCoordinatorCount } from "@/lib/schema";
import { getBudgetTotal } from "@/lib/validators";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

function PlanOverviewContent(): ReactElement | null {
  const {
    result,
    isRunning,
    completedTaskIds,
    acknowledgedIssueIds,
    applyAdjustedInput,
    retryRun,
    toggleAcknowledgeIssue,
  } = usePlan();

  if (!result) return null;

  const { input, status, feasibility, draft, checks, passedCount, totalCount, issues, changes, error } =
    result;

  if (!feasibility.feasible) {
    return (
      <InfeasibleCard
        input={input}
        feasibility={feasibility}
        isRunning={isRunning}
        onApply={applyAdjustedInput}
      />
    );
  }

  const effectiveCoord = getEffectiveCoordinatorCount(input);
  const readinessScore = computeReadinessScore(passedCount, totalCount);
  const totalSpend = draft ? getBudgetTotal(draft.budget) : 0;
  const perGuest = input.guestCount > 0 ? Math.round(totalSpend / input.guestCount) : 0;
  const scheduleClean = ["V4", "V5", "V12"].every(
    (id) => checks.find((c) => c.id === id)?.passed ?? true,
  );
  const totalTasks = draft?.checklist.length ?? 0;
  const doneTasks = draft
    ? draft.checklist.filter((c) => completedTaskIds.has(c.taskId)).length
    : 0;
  const isReady = status === "Checks passed";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              {input.eventType}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isReady ? "bg-[#ECFDF5] text-[#065F46]" : "bg-[#FFFBEB] text-[#92400E]"
              }`}
            >
              {isReady ? "Ready to Execute" : "Action Needed"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#475569] tabular-nums">
            {input.eventDate} · {input.guestCount} Guests · {effectiveCoord} Coordinators ·{" "}
            {input.startTime} ({input.durationHours}h)
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs"
        >
          <span className="font-medium text-[#BE123C]">{error.message}</span>
          {error.retryable && (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void retryRun()}
              className={`rounded-md bg-[#BE123C] px-3 py-1.5 font-semibold text-white ${FOCUS_RING}`}
            >
              Retry
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs text-[#475569]">Readiness</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {readinessScore}/100
          </div>
          <div
            role="progressbar"
            aria-label="Event readiness score"
            aria-valuenow={readinessScore}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]"
          >
            <div
              className={`h-full rounded-full ${isReady ? "bg-[#047857]" : "bg-[#B45309]"}`}
              style={{ width: `${readinessScore}%` }}
            />
          </div>
        </div>

        <Link
          href="/plan/budget"
          className={`rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1] ${FOCUS_RING}`}
        >
          <div className="text-xs text-[#475569]">Budget</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {formatINR(totalSpend)}
          </div>
          <div className="mt-1 text-xs text-[#475569] tabular-nums">
            of {formatINR(input.budget)} · {formatINR(perGuest)}/guest
          </div>
        </Link>

        <Link
          href="/plan/schedule"
          className={`rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1] ${FOCUS_RING}`}
        >
          <div className="text-xs text-[#475569]">Schedule</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {draft?.schedule.length ?? 0} sessions
          </div>
          <div
            className={`mt-1 text-xs font-medium ${
              scheduleClean ? "text-[#065F46]" : "text-[#92400E]"
            }`}
          >
            {scheduleClean ? "Conflict-free" : "Needs review"}
          </div>
        </Link>

        <Link
          href="/plan/checklist"
          className={`rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1] ${FOCUS_RING}`}
        >
          <div className="text-xs text-[#475569]">Tasks</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {doneTasks} / {totalTasks}
          </div>
          <div className="mt-1 text-xs text-[#475569]">Completed</div>
        </Link>
      </div>

      {issues.length > 0 && (
        <section
          aria-labelledby="needs-attention-heading"
          className="rounded-xl border border-[#FDE68A] bg-white p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="needs-attention-heading" className="text-sm font-semibold text-[#0F172A]">
              Needs Attention
            </h2>
            <Link
              href="/plan/review"
              className={`rounded text-xs font-medium text-[#1D4ED8] hover:underline ${FOCUS_RING}`}
            >
              Review →
            </Link>
          </div>
          <IssueDecisionList
            issues={issues}
            acknowledgedIds={acknowledgedIssueIds}
            onToggle={toggleAcknowledgeIssue}
          />
        </section>
      )}

      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3.5">
        <span className="text-xs font-medium text-[#334155]">
          {changes.length > 0
            ? `Auto-fixed ${changes.length} item${changes.length === 1 ? "" : "s"} during verification.`
            : "Passed initial verification with zero automatic edits."}
        </span>
        <Link
          href="/plan/review"
          className={`shrink-0 rounded text-xs font-medium text-[#1D4ED8] hover:underline ${FOCUS_RING}`}
        >
          View Review →
        </Link>
      </div>

      {draft && <TeamWorkloadCard plan={result.plan} draft={draft} />}
    </div>
  );
}

export default function PlanOverviewPage(): ReactElement {
  return (
    <AppShell>
      <PlanOverviewContent />
    </AppShell>
  );
}
