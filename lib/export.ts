import type { OrchestrationResult } from "./orchestrator";
import { addDaysToDate } from "./schema";
import {
  formatINR,
  getBudgetLineTotal,
  getBudgetTotal,
  getCategoryTotal,
} from "./validators";

/**
 * Formats a verified (or infeasible) run sheet as clean Markdown for clipboard export.
 */
export function formatPlanAsMarkdown(result: OrchestrationResult): string {
  const { input, status, feasibility, plan, draft, passedCount, totalCount, issues, changes, notes } =
    result;

  const lines: string[] = [
    `# EventPilot AI Run Sheet — ${input.eventType}`,
    "",
    `- **Date:** ${input.eventDate}`,
    `- **Window:** ${input.startTime} (${input.durationHours} hrs)`,
    `- **Guests:** ${input.guestCount}`,
    `- **Budget:** ${formatINR(input.budget)}`,
    `- **Food floor (user assumption):** ${formatINR(input.foodFloorPerGuest)}/guest`,
    `- **Status:** ${status}${totalCount > 0 ? ` (${passedCount} of ${totalCount} code checks passed)` : ""}`,
  ];

  if (!feasibility.feasible) {
    lines.push(
      "",
      "## Feasibility Verdict",
      feasibility.reason ?? "Food floor plus 5% contingency exceeds budget.",
      `- Minimum viable budget for ${input.guestCount} guests: ${formatINR(feasibility.minRequiredBudget)}`,
      `- Maximum guests at ${formatINR(input.budget)}: ${feasibility.maxGuestsAtBudget ?? "Unlimited"}`,
    );
    return lines.join("\n");
  }

  if (draft) {
    lines.push("", `## Schedule (Draft v${draft.version})`, "| Time | ID | Activity | Location | Owner |", "|---|---|---|---|---|");
    for (const item of draft.schedule) {
      lines.push(
        `| ${item.start}–${item.end} | ${item.id} | ${item.activity} | ${item.location} | ${item.ownerRole} |`,
      );
    }

    const total = getBudgetTotal(draft.budget);
    const food = getCategoryTotal(draft.budget, "food");
    const contingency = getCategoryTotal(draft.budget, "contingency");
    lines.push(
      "",
      "## Budget (AI Estimates, Not Vendor Quotes)",
      "| ID | Category | Item | Qty × Unit | Subtotal | Rationale |",
      "|---|---|---|---:|---:|---|",
    );
    for (const b of draft.budget) {
      lines.push(
        `| ${b.id} | ${b.category} | ${b.item} | ${b.quantity} × ${formatINR(b.unitCost)} | ${formatINR(getBudgetLineTotal(b))} | ${b.rationale} |`,
      );
    }
    lines.push(
      "",
      `- **Code-verified total:** ${formatINR(total)} / ${formatINR(input.budget)}`,
      `- **Food allocation:** ${formatINR(food)} (floor: ${formatINR(input.guestCount * input.foodFloorPerGuest)})`,
      `- **Contingency allocation:** ${formatINR(contingency)} (5% min: ${formatINR(Math.ceil(input.budget * 0.05))})`,
    );

    lines.push("", "## Checklist", "| Due Date (IST) | Task ID | Action | Owner |", "|---|---|---|---|");
    const sortedChecklist = [...draft.checklist].sort((a, b) => b.daysBeforeEvent - a.daysBeforeEvent);
    for (const c of sortedChecklist) {
      const due = addDaysToDate(input.eventDate, -c.daysBeforeEvent);
      lines.push(`| ${due} (${c.daysBeforeEvent}d before) | ${c.taskId} | ${c.action} | ${c.ownerRole} |`);
    }
  }

  if (changes.length > 0) {
    lines.push("", "## Revision Ledger");
    for (const ch of changes) {
      const tag = ch.injected ? "Injected for testing" : `Round ${ch.round} · ${ch.issueId}`;
      lines.push(`- **[${tag}]** ${ch.what}: ~~${ch.before}~~ -> **${ch.after}**`);
    }
  }

  if (issues.length > 0) {
    lines.push("", "## Open Issues");
    for (const issue of issues) {
      lines.push(
        `- **${issue.id} (${issue.severity.toUpperCase()}, ${issue.source}):** ${issue.evidence} — *Fix:* ${issue.fix}`,
      );
    }
  }

  if (plan && plan.risksToWatch.length > 0) {
    lines.push("", "## Risks to Watch");
    for (const r of plan.risksToWatch) {
      lines.push(`- ${r}`);
    }
  }

  if (notes.length > 0) {
    lines.push("", "## Repair Notes");
    for (const n of notes) {
      lines.push(`- ${n}`);
    }
  }

  return lines.join("\n");
}

