"use client";

import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { usePlan } from "@/lib/plan-context";
import { getEffectiveCoordinatorCount } from "@/lib/schema";
import { formatINR, getBudgetTotal } from "@/lib/validators";

function PlanOverviewContent() {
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
  const effectiveCoord = getEffectiveCoordinatorCount(input);

  // Infeasible state
  if (!feasibility.feasible) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="rounded-xl border border-[#FECDD3] bg-white p-6">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-semibold text-[#0F172A]">{input.eventType}</h1>
            <span className="rounded-full bg-[#FFF1F2] px-2.5 py-0.5 text-xs font-semibold text-[#BE123C]">
              Not Feasible
            </span>
          </div>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {input.eventDate} · {input.guestCount} guests · {formatINR(input.budget)}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-[#E2E8F0] p-3">
              <dt className="text-xs text-[#64748B]">Entered Budget</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums">{formatINR(input.budget)}</dd>
            </div>
            <div className="rounded-md border border-[#E2E8F0] p-3">
              <dt className="text-xs text-[#64748B]">Food Floor</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums">
                {formatINR(feasibility.foodTotal)}
              </dd>
            </div>
            <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3">
              <dt className="text-xs font-medium text-[#1D4ED8]">Min Budget</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums">
                {formatINR(feasibility.minRequiredBudget)}
              </dd>
            </div>
            <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3">
              <dt className="text-xs font-medium text-[#1D4ED8]">Max Guests</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums">
                {feasibility.maxGuestsAtBudget ?? "Unlimited"}
              </dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-wrap gap-2 print:hidden">
            <button
              type="button"
              disabled={isRunning}
              onClick={() =>
                void applyAdjustedInput({ ...input, budget: feasibility.minRequiredBudget })
              }
              className="rounded-md bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              Use {formatINR(feasibility.minRequiredBudget)}
            </button>
            {feasibility.maxGuestsAtBudget !== null && feasibility.maxGuestsAtBudget >= 1 && (
              <button
                type="button"
                disabled={isRunning}
                onClick={() =>
                  void applyAdjustedInput({ ...input, guestCount: feasibility.maxGuestsAtBudget! })
                }
                className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                Use {feasibility.maxGuestsAtBudget} guests
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const readinessScore = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;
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

  // Team Workload
  const workloadMap = new Map<string, { role: string; tasks: number; sessions: number }>();
  if (result.plan) {
    for (const r of result.plan.roles) {
      const k = r.name.trim().toLowerCase();
      if (k && !workloadMap.has(k)) {
        workloadMap.set(k, { role: r.name.trim(), tasks: 0, sessions: 0 });
      }
    }
  }
  if (draft) {
    for (const c of draft.checklist) {
      const k = c.ownerRole.trim().toLowerCase();
      const ex = workloadMap.get(k) ?? { role: c.ownerRole.trim(), tasks: 0, sessions: 0 };
      ex.tasks += 1;
      workloadMap.set(k, ex);
    }
    for (const s of draft.schedule) {
      const k = s.ownerRole.trim().toLowerCase();
      const ex = workloadMap.get(k) ?? { role: s.ownerRole.trim(), tasks: 0, sessions: 0 };
      ex.sessions += 1;
      workloadMap.set(k, ex);
    }
  }
  const teamWorkload = Array.from(workloadMap.values());
  const maxUnits = Math.max(1, ...teamWorkload.map((w) => w.tasks + w.sessions));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              {input.eventType}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isReady
                  ? "bg-[#ECFDF5] text-[#047857]"
                  : "bg-[#FFFBEB] text-[#B45309]"
              }`}
            >
              {isReady ? "Ready to Execute" : "Action Needed"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
            {input.eventDate} · {input.guestCount} Guests · {effectiveCoord} Coordinators · {input.startTime} ({input.durationHours}h)
          </p>
        </div>
      </header>

      {/* Error Recovery */}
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
              className="rounded-md bg-[#BE123C] px-3 py-1.5 font-semibold text-white"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* 4 Compact KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs text-[#64748B]">Readiness</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {readinessScore}/100
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
            <div
              className={`h-full rounded-full ${isReady ? "bg-[#047857]" : "bg-[#B45309]"}`}
              style={{ width: `${readinessScore}%` }}
            />
          </div>
        </div>

        <Link
          href="/plan/budget"
          className="rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1]"
        >
          <div className="text-xs text-[#64748B]">Budget</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {formatINR(totalSpend)}
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            of {formatINR(input.budget)} · {formatINR(perGuest)}/guest
          </div>
        </Link>

        <Link
          href="/plan/schedule"
          className="rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1]"
        >
          <div className="text-xs text-[#64748B]">Schedule</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {draft?.schedule.length ?? 0} sessions
          </div>
          <div className={`mt-1 text-xs font-medium ${scheduleClean ? "text-[#047857]" : "text-[#B45309]"}`}>
            {scheduleClean ? "Conflict-free" : "Needs review"}
          </div>
        </Link>

        <Link
          href="/plan/checklist"
          className="rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1]"
        >
          <div className="text-xs text-[#64748B]">Tasks</div>
          <div className="mt-1 text-xl font-semibold text-[#0F172A] tabular-nums">
            {doneTasks} / {totalTasks}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Completed</div>
        </Link>
      </div>

      {/* Needs Attention Card */}
      {issues.length > 0 && (
        <section aria-label="Needs attention" className="rounded-xl border border-[#FDE68A] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">Needs Attention</h2>
            <Link href="/plan/review" className="text-xs font-medium text-[#2563EB] hover:underline">
              Review →
            </Link>
          </div>
          <ul className="mt-3 space-y-2">
            {issues.map((issue) => {
              const handled = acknowledgedIssueIds.has(issue.id);
              return (
                <li
                  key={issue.id}
                  className="flex flex-col gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className={handled ? "opacity-60" : ""}>
                    <div className="text-xs font-semibold text-[#0F172A]">{issue.evidence}</div>
                    <div className="mt-0.5 text-xs text-[#475569]">{issue.fix}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleAcknowledgeIssue(issue.id)}
                    className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium ${
                      handled
                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
                        : "border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {handled ? "Handled ✓" : "Mark as Handled"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 1-Line Auto-Fixed Summary */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3.5">
        <span className="text-xs font-medium text-[#334155]">
          {changes.length > 0
            ? `Auto-fixed ${changes.length} item${changes.length === 1 ? "" : "s"} during verification.`
            : "Passed initial verification with zero automatic edits."}
        </span>
        <Link href="/plan/review" className="shrink-0 text-xs font-medium text-[#2563EB] hover:underline">
          View Review →
        </Link>
      </div>

      {/* Team Workload */}
      {draft && teamWorkload.length > 0 && (
        <section aria-label="Team workload" className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#0F172A]">Team Workload</h2>
          <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {teamWorkload.map((m) => {
              const pct = Math.round(((m.tasks + m.sessions) / maxUnits) * 100);
              return (
                <li key={m.role} className="rounded-md border border-[#E2E8F0] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#0F172A]">{m.role}</span>
                    <span className="text-[#64748B] tabular-nums">
                      {m.tasks} tasks · {m.sessions} sessions
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function PlanOverviewPage() {
  return (
    <AppShell>
      <PlanOverviewContent />
    </AppShell>
  );
}
