"use client";

import { useState, type ReactElement } from "react";
import { AppShell } from "@/components/AppShell";
import { IssueDecisionList } from "@/components/IssueDecisionList";
import { buildHumanReviewGroups } from "@/components/review-helpers";
import { usePlan } from "@/lib/plan-context";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

function ReviewContent(): ReactElement | null {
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
      <span role="status" aria-live="polite" className="sr-only">
        {isRunning ? "Auditing injected schedule clash." : ""}
      </span>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">Review</h1>
          <p className="mt-0.5 text-xs text-[#475569]">
            {issues.length} open · {totalFixes} auto-fixed
          </p>
        </div>

        {draft && (
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void injectClash()}
            className={`rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-xs font-medium text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-50 print:hidden ${FOCUS_RING}`}
          >
            {isRunning ? "Auditing…" : "Inject a clash"}
          </button>
        )}
      </header>

      <section
        aria-labelledby="decision-heading"
        className="rounded-xl border border-[#E2E8F0] bg-white p-5"
      >
        <h2 id="decision-heading" className="text-sm font-semibold text-[#0F172A]">
          Needs Your Decision
        </h2>
        {issues.length === 0 ? (
          <div className="mt-3 text-xs font-medium text-[#065F46]">✓ No open issues.</div>
        ) : (
          <IssueDecisionList
            issues={issues}
            acknowledgedIds={acknowledgedIssueIds}
            onToggle={toggleAcknowledgeIssue}
          />
        )}
      </section>

      <section
        aria-labelledby="autofix-heading"
        className="rounded-xl border border-[#E2E8F0] bg-white p-5"
      >
        <h2 id="autofix-heading" className="text-sm font-semibold text-[#0F172A]">
          Auto-Fixes Applied
        </h2>
        {totalFixes === 0 ? (
          <div className="mt-3 text-xs text-[#475569]">No automatic edits needed.</div>
        ) : (
          <div className="mt-3 space-y-3">
            {reviewGroups.map((group) => (
              <div
                key={group.problemTitle}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
              >
                <h3 className="text-xs font-semibold text-[#334155]">{group.problemTitle}</h3>
                <ul className="mt-2 space-y-2">
                  {group.items.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-md border border-[#E2E8F0] bg-white p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">{item.title}</span>
                        <div className="flex items-center gap-1.5">
                          {item.injected && (
                            <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                              Injected for testing
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.kind === "added"
                                ? "bg-[#ECFDF5] text-[#065F46]"
                                : item.kind === "removed"
                                  ? "bg-[#FFF1F2] text-[#BE123C]"
                                  : "bg-[#EFF6FF] text-[#1D4ED8]"
                            }`}
                          >
                            {item.kind === "added"
                              ? "Added"
                              : item.kind === "removed"
                                ? "Removed"
                                : "Updated"}
                          </span>
                        </div>
                      </div>
                      {item.summaryLine && (
                        <div className="mt-1 text-[#334155] tabular-nums">{item.summaryLine}</div>
                      )}
                      {item.fieldDiffs.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-[#334155] tabular-nums">
                          {item.fieldDiffs.map((diff, i) => (
                            <li key={i}>{diff}</li>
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

      <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-3">
        <button
          type="button"
          onClick={() => setShowSummary((p) => !p)}
          aria-expanded={showSummary}
          aria-controls="agent-summary-panel"
          className={`flex w-full items-center justify-between rounded text-xs font-medium text-[#475569] hover:text-[#0F172A] ${FOCUS_RING}`}
        >
          <span>Agent Summary</span>
          <span aria-hidden="true">{showSummary ? "−" : "+"}</span>
        </button>

        {showSummary && (
          <div
            id="agent-summary-panel"
            className="mt-3 grid grid-cols-1 gap-2 border-t border-[#F1F5F9] pt-3 text-xs text-[#475569] sm:grid-cols-3"
          >
            <div>
              <strong className="text-[#0F172A]">Mastermind:</strong> {plan?.roles.length ?? 0} roles,{" "}
              {plan?.tasks.length ?? 0} tasks
            </div>
            <div>
              <strong className="text-[#0F172A]">Workhorse:</strong> {draft?.schedule.length ?? 0} sessions,{" "}
              {repairRounds} repair rounds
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

export default function ReviewPage(): ReactElement {
  return (
    <AppShell>
      <ReviewContent />
    </AppShell>
  );
}
