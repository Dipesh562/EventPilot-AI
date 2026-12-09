"use client";

import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { buildHumanReviewGroups } from "@/components/review-helpers";
import { usePlan } from "@/lib/plan-context";

function ReviewContent() {
  const {
    result,
    isRunning,
    acknowledgedIssueIds,
    toggleAcknowledgeIssue,
    injectClash,
  } = usePlan();
  const [showSummary, setShowSummary] = useState(false);

  if (!result) return null;

  const { plan, draft, issues, notes, repairRounds, criticSucceeded } = result;
  const reviewGroups = buildHumanReviewGroups(result);
  const totalFixes = reviewGroups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Review</h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {issues.length} open · {totalFixes} auto-fixed
          </p>
        </div>

        {draft && (
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void injectClash()}
            className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-xs font-medium text-[#B45309] hover:bg-[#FEF3C7] disabled:opacity-50 print:hidden"
          >
            {isRunning ? "Auditing…" : "Inject a clash"}
          </button>
        )}
      </header>

      {/* Needs Your Decision */}
      <section aria-label="Needs your decision" className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h2 className="text-sm font-semibold text-[#0F172A]">Needs Your Decision</h2>
        {issues.length === 0 ? (
          <div className="mt-3 text-xs font-medium text-[#047857]">✓ No open issues.</div>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {issues.map((issue) => {
              const handled = acknowledgedIssueIds.has(issue.id);
              return (
                <li
                  key={issue.id}
                  className="flex flex-col gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center sm:justify-between"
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
                        : "border-[#E2E8F0] bg-white text-[#0F172A]"
                    }`}
                  >
                    {handled ? "Handled ✓" : "Mark as Handled"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Auto-Fixes Applied */}
      <section aria-label="Auto-fixes applied" className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h2 className="text-sm font-semibold text-[#0F172A]">Auto-Fixes Applied</h2>
        {totalFixes === 0 ? (
          <div className="mt-3 text-xs text-[#64748B]">No automatic edits needed.</div>
        ) : (
          <div className="mt-3 space-y-3">
            {reviewGroups.map((group) => (
              <div key={group.problemTitle} className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="text-xs font-semibold text-[#334155]">{group.problemTitle}</div>
                <ul className="mt-2 space-y-2">
                  {group.items.map((item) => (
                    <li key={item.id} className="rounded-md border border-[#E2E8F0] bg-white p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">{item.title}</span>
                        <div className="flex items-center gap-1.5">
                          {item.injected && (
                            <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                              Injected for testing
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.kind === "added"
                                ? "bg-[#ECFDF5] text-[#047857]"
                                : item.kind === "removed"
                                  ? "bg-[#FFF1F2] text-[#BE123C]"
                                  : "bg-[#EFF6FF] text-[#2563EB]"
                            }`}
                          >
                            {item.kind === "added" ? "Added" : item.kind === "removed" ? "Removed" : "Updated"}
                          </span>
                        </div>
                      </div>
                      {item.summaryLine && (
                        <div className="mt-1 text-[#475569] tabular-nums">{item.summaryLine}</div>
                      )}
                      {item.fieldDiffs.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-[#334155] tabular-nums">
                          {item.fieldDiffs.map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {notes.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-[#475569]">
            {notes.map((n, i) => (
              <li key={i}>• {n}</li>
            ))}
          </ul>
        )}
      </section>

      {/* Quiet Collapsed Agent Summary */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-3">
        <button
          type="button"
          onClick={() => setShowSummary((p) => !p)}
          aria-expanded={showSummary}
          className="flex w-full items-center justify-between text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
        >
          <span>Agent Summary</span>
          <span>{showSummary ? "−" : "+"}</span>
        </button>

        {showSummary && (
          <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#F1F5F9] pt-3 text-xs text-[#475569] sm:grid-cols-3">
            <div>
              <strong className="text-[#0F172A]">Mastermind:</strong> {plan?.roles.length ?? 0} roles, {plan?.tasks.length ?? 0} tasks
            </div>
            <div>
              <strong className="text-[#0F172A]">Workhorse:</strong> {draft?.schedule.length ?? 0} sessions, {repairRounds} repair rounds
            </div>
            <div>
              <strong className="text-[#0F172A]">Devil&apos;s Advocate:</strong>{" "}
              {criticSucceeded ? "Completed" : "Incomplete"}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReviewPage() {
  return (
    <AppShell>
      <ReviewContent />
    </AppShell>
  );
}
