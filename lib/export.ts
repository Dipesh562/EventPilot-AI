import { CONTINGENCY_RATE } from "./constants";
import { formatINR } from "./format";
import type { OrchestrationResult } from "./orchestrator";
import {
  addDaysToDate,
  getEffectiveCoordinatorCount,
  type ChecklistItem,
  type Draft,
} from "./schema";
import { getBudgetLineTotal, getBudgetTotal, getCategoryTotal } from "./validators";

function formatHeaderLines(result: OrchestrationResult): string[] {
  const { input, status, passedCount, totalCount } = result;
  return [
    `# EventPilot AI Run Sheet — ${input.eventType}`,
    "",
    `- **Date:** ${input.eventDate}`,
    `- **Window:** ${input.startTime} (${input.durationHours} hrs)`,
    `- **Guests:** ${input.guestCount}`,
    `- **Coordinators:** ${getEffectiveCoordinatorCount(input)}`,
    `- **Budget:** ${formatINR(input.budget)}`,
    `- **Food floor (user assumption):** ${formatINR(input.foodFloorPerGuest)}/guest`,
    `- **Status:** ${status}${totalCount > 0 ? ` (${passedCount} of ${totalCount} code checks passed)` : ""}`,
  ];
}

function formatScheduleLines(draft: Draft): string[] {
  const lines: string[] = [
    "",
    `## Schedule (Draft v${draft.version})`,
    "| Time | ID | Activity | Location | Owner |",
    "|---|---|---|---|---|",
  ];
  for (const item of draft.schedule) {
    lines.push(
      `| ${item.start}–${item.end} | ${item.id} | ${item.activity} | ${item.location} | ${item.ownerRole} |`,
    );
  }
  return lines;
}

function formatBudgetLines(result: OrchestrationResult, draft: Draft): string[] {
  const { input } = result;
  const total = getBudgetTotal(draft.budget);
  const food = getCategoryTotal(draft.budget, "food");
  const contingency = getCategoryTotal(draft.budget, "contingency");

  const lines: string[] = [
    "",
    "## Budget (AI Estimates, Not Vendor Quotes)",
    "| ID | Category | Item | Qty × Unit | Subtotal | Rationale |",
    "|---|---|---|---:|---:|---|",
  ];
  for (const line of draft.budget) {
    lines.push(
      `| ${line.id} | ${line.category} | ${line.item} | ${line.quantity} × ${formatINR(line.unitCost)} | ${formatINR(getBudgetLineTotal(line))} | ${line.rationale} |`,
    );
  }
  lines.push(
    "",
    `- **Code-verified total:** ${formatINR(total)} / ${formatINR(input.budget)}`,
    `- **Food allocation:** ${formatINR(food)} (floor: ${formatINR(input.guestCount * input.foodFloorPerGuest)})`,
    `- **Contingency allocation:** ${formatINR(contingency)} (5% min: ${formatINR(Math.ceil(input.budget * CONTINGENCY_RATE))})`,
  );
  return lines;
}

function formatChecklistLines(eventDate: string, sortedChecklist: ChecklistItem[]): string[] {
  const lines: string[] = [
    "",
    "## Checklist",
    "| Due Date (IST) | Task ID | Action | Owner |",
    "|---|---|---|---|",
  ];
  for (const c of sortedChecklist) {
    const due = addDaysToDate(eventDate, -c.daysBeforeEvent);
    lines.push(`| ${due} (${c.daysBeforeEvent}d before) | ${c.taskId} | ${c.action} | ${c.ownerRole} |`);
  }
  return lines;
}

function formatTeamResponsibilities(
  eventDate: string,
  draft: Draft,
  sortedChecklist: ChecklistItem[],
): string[] {
  const byOwner = new Map<string, { schedule: string[]; tasks: string[] }>();

  for (const item of draft.schedule) {
    const owner = item.ownerRole.trim();
    const entry = byOwner.get(owner) ?? { schedule: [], tasks: [] };
    entry.schedule.push(`${item.start}–${item.end}: ${item.activity} (${item.location})`);
    byOwner.set(owner, entry);
  }
  for (const item of sortedChecklist) {
    const owner = item.ownerRole.trim();
    const entry = byOwner.get(owner) ?? { schedule: [], tasks: [] };
    const due = addDaysToDate(eventDate, -item.daysBeforeEvent);
    entry.tasks.push(`${item.action} (due ${due})`);
    byOwner.set(owner, entry);
  }

  if (byOwner.size === 0) return [];

  const lines: string[] = ["", "## Team Responsibilities Summary"];
  for (const [owner, entry] of byOwner) {
    lines.push(
      `### ${owner} (${entry.schedule.length} session${entry.schedule.length === 1 ? "" : "s"}, ${entry.tasks.length} task${entry.tasks.length === 1 ? "" : "s"})`,
    );
    for (const s of entry.schedule) lines.push(`- Session: ${s}`);
    for (const t of entry.tasks) lines.push(`- Task: ${t}`);
  }
  return lines;
}

function formatAuditTrailLines(result: OrchestrationResult): string[] {
  const lines: string[] = [];
  if (result.changes.length > 0) {
    lines.push("", "## Revision Ledger");
    for (const ch of result.changes) {
      const tag = ch.injected ? "Injected for testing" : `Round ${ch.round} · ${ch.issueId}`;
      lines.push(`- **[${tag}]** ${ch.what}: ~~${ch.before}~~ -> **${ch.after}**`);
    }
  }
  if (result.issues.length > 0) {
    lines.push("", "## Open Issues");
    for (const issue of result.issues) {
      lines.push(
        `- **${issue.id} (${issue.severity.toUpperCase()}, ${issue.source}):** ${issue.evidence} — *Fix:* ${issue.fix}`,
      );
    }
  }
  if (result.plan && result.plan.risksToWatch.length > 0) {
    lines.push("", "## Risks to Watch");
    for (const risk of result.plan.risksToWatch) lines.push(`- ${risk}`);
  }
  if (result.notes.length > 0) {
    lines.push("", "## Repair Notes");
    for (const note of result.notes) lines.push(`- ${note}`);
  }
  return lines;
}

/**
 * Formats a verified or infeasible event run sheet as clean Markdown for clipboard export.
 * Preserves AI cost disclaimers, team breakdown grouped by coordinator, and audit diffs.
 */
export function formatPlanAsMarkdown(result: OrchestrationResult): string {
  const lines = formatHeaderLines(result);

  if (!result.feasibility.feasible) {
    lines.push(
      "",
      "## Feasibility Verdict",
      result.feasibility.reason ?? "Food floor plus 5% contingency exceeds budget.",
      `- Minimum viable budget for ${result.input.guestCount} guests: ${formatINR(result.feasibility.minRequiredBudget)}`,
      `- Maximum guests at ${formatINR(result.input.budget)}: ${result.feasibility.maxGuestsAtBudget ?? "Unlimited"}`,
    );
    return lines.join("\n");
  }

  if (result.draft) {
    const sortedChecklist = [...result.draft.checklist].sort(
      (a, b) => b.daysBeforeEvent - a.daysBeforeEvent,
    );
    lines.push(
      ...formatScheduleLines(result.draft),
      ...formatBudgetLines(result, result.draft),
      ...formatChecklistLines(result.input.eventDate, sortedChecklist),
      ...formatTeamResponsibilities(result.input.eventDate, result.draft, sortedChecklist),
    );
  }

  lines.push(...formatAuditTrailLines(result));
  return lines.join("\n");
}
