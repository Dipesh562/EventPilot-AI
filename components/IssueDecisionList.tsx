"use client";

import type { ReactElement } from "react";
import type { Issue } from "@/lib/schema";

interface IssueDecisionListProps {
  issues: ReadonlyArray<Issue>;
  acknowledgedIds: ReadonlySet<string>;
  onToggle: (issueId: string) => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

/** Accessible list of open decisions or risks with plain-English fixes and acknowledgement toggles. */
export function IssueDecisionList({
  issues,
  acknowledgedIds,
  onToggle,
}: IssueDecisionListProps): ReactElement {
  return (
    <ul className="mt-3 space-y-2.5">
      {issues.map((issue) => {
        const handled = acknowledgedIds.has(issue.id);
        return (
          <li
            key={issue.id}
            className="flex flex-col gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className={handled ? "opacity-75" : ""}>
              <div className="text-xs font-semibold text-[#0F172A]">{issue.evidence}</div>
              <div className="mt-0.5 text-xs text-[#334155]">{issue.fix}</div>
            </div>
            <button
              type="button"
              aria-pressed={handled}
              onClick={() => onToggle(issue.id)}
              className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium ${FOCUS_RING} ${
                handled
                  ? "border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]"
                  : "border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F8FAFC]"
              }`}
            >
              {handled ? "Handled ✓" : "Mark as Handled"}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

