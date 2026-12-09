export interface ReviewChangeInput {
  id: string;
  issueId: string;
  what: string;
  before: string;
  after: string;
  injected?: boolean;
}

export interface ReviewSourceInput {
  changes: ReadonlyArray<ReviewChangeInput>;
  issues: ReadonlyArray<{ id: string; evidence: string }>;
  plan: { tasks: ReadonlyArray<{ id: string; title: string }> } | null;
}

export interface HumanChangeItem {
  id: string;
  kind: "added" | "updated" | "removed";
  title: string;
  injected: boolean;
  summaryLine?: string;
  fieldDiffs: string[];
}

export interface HumanReviewGroup {
  problemTitle: string;
  items: HumanChangeItem[];
}

const RULE_PROBLEM_TITLES: Record<string, string> = {
  V1: "Balanced total expenses within budget",
  V2: "Added required 5% contingency reserve",
  V3: "Met minimum per-guest food allocation",
  V4: "Adjusted sessions to fit event hours",
  V5: "Resolved room or staff scheduling overlap",
  V6: "Added missing preparation checklist tasks",
  V7: "Fixed circular or missing task dependencies",
  V8: "Reordered prerequisite task deadlines",
  V9: "Moved past-due tasks to valid future dates",
  V10: "Aligned role assignments with defined team roles",
  V11: "Consolidated ownership within available coordinator headcount",
  V12: "Staggered concurrent sessions to fit available coordinators",
  V13: "Balanced preparation workload across coordinator roles",
  V14: "Flagged high guest-to-coordinator staffing ratio",
  "Injected for testing": "Simulated room overlap test (Injected for testing)",
};

/** Removes internal item IDs like S1, B2, T3 from user-facing review titles. */
export function stripInternalIdTitle(
  what: string,
  plan: { tasks: ReadonlyArray<{ id: string; title: string }> } | null,
): string {
  const parenMatch = /\(([^)]+)\)\s*(?:—\s*Injected for testing)?$/.exec(what);
  const parenTitle = parenMatch?.[1]?.trim();
  if (parenTitle) return parenTitle;

  const taskMatch = /(?:Added|Removed)?\s*Checklist\s+([A-Za-z0-9_-]+)/i.exec(what);
  const taskId = taskMatch?.[1];
  if (taskId) {
    return plan?.tasks.find((t) => t.id === taskId)?.title ?? "Preparation task";
  }

  return (
    what
      .replace(/^(?:Added|Removed)\s+(?:schedule|budget|checklist)\s+[A-Za-z0-9_-]+\s*/i, "")
      .replace(/^(?:Schedule|Budget|Checklist)\s+[A-Za-z0-9_-]+\s*/i, "")
      .replace(/—\s*Injected for testing/i, "")
      .trim() || "Plan item"
  );
}

function parseScheduleParts(raw: string): { time: string; location: string; owner: string } | null {
  const match = /^(\d{2}:\d{2}[–-]\d{2}:\d{2})\s*·\s*(.+?)\s*\(([^)]+)\)$/.exec(raw.trim());
  const [, rawTime, rawLoc, rawOwner] = match ?? [];
  if (!rawTime || !rawLoc || !rawOwner) return null;
  return {
    time: rawTime.replace("-", "–").trim(),
    location: rawLoc.trim(),
    owner: rawOwner.trim(),
  };
}

function parseBudgetParts(
  raw: string,
): { category: string; item: string; qtyCost: string; total: string } | null {
  const match = /^([^:]+):\s*(.+?)\s*\((.+?)\s*=\s*(₹[^)]+)\)$/.exec(raw.trim());
  const [, category, item, qtyCost, total] = match ?? [];
  if (!category || !item || !qtyCost || !total) return null;
  return {
    category: category.trim(),
    item: item.trim(),
    qtyCost: qtyCost.trim(),
    total: total.trim(),
  };
}

function parseChecklistParts(raw: string): { action: string; owner: string; deadline: string } | null {
  const match = /^(.+?)\s*\(([^,]+),\s*(\d+d before)\)$/.exec(raw.trim());
  const [, action, owner, daysLabel] = match ?? [];
  if (!action || !owner || !daysLabel) return null;
  const days = Number.parseInt(daysLabel, 10);
  const deadline = days === 0 ? "Event day" : `${days} day${days === 1 ? "" : "s"} before`;
  return { action: action.trim(), owner: owner.trim(), deadline };
}

function formatAddedChange(
  change: ReviewChangeInput,
  title: string,
  after: string,
): HumanChangeItem {
  const sched = parseScheduleParts(after);
  if (sched) {
    return {
      id: change.id,
      kind: "added",
      title,
      injected: Boolean(change.injected),
      summaryLine: `${sched.time} · ${sched.location} · ${sched.owner}`,
      fieldDiffs: [],
    };
  }
  const bud = parseBudgetParts(after);
  if (bud) {
    return {
      id: change.id,
      kind: "added",
      title,
      injected: Boolean(change.injected),
      summaryLine: `${bud.total} (${bud.qtyCost})`,
      fieldDiffs: [],
    };
  }
  const chk = parseChecklistParts(after);
  if (chk) {
    return {
      id: change.id,
      kind: "added",
      title: chk.action,
      injected: Boolean(change.injected),
      summaryLine: `${chk.owner} · ${chk.deadline}`,
      fieldDiffs: [],
    };
  }
  return {
    id: change.id,
    kind: "added",
    title,
    injected: Boolean(change.injected),
    summaryLine: after,
    fieldDiffs: [],
  };
}

function formatFieldLevelUpdate(
  change: ReviewChangeInput,
  title: string,
  before: string,
  after: string,
): HumanChangeItem | null {
  const sBefore = parseScheduleParts(before);
  const sAfter = parseScheduleParts(after);
  if (sBefore && sAfter) {
    const diffs: string[] = [];
    if (sBefore.time !== sAfter.time) diffs.push(`Time moved: ${sBefore.time} → ${sAfter.time}`);
    if (sBefore.location !== sAfter.location) {
      diffs.push(`Location changed: ${sBefore.location} → ${sAfter.location}`);
    }
    if (sBefore.owner !== sAfter.owner) diffs.push(`Owner updated: ${sBefore.owner} → ${sAfter.owner}`);
    return diffs.length > 0
      ? { id: change.id, kind: "updated", title, injected: Boolean(change.injected), fieldDiffs: diffs }
      : null;
  }

  const bBefore = parseBudgetParts(before);
  const bAfter = parseBudgetParts(after);
  if (bBefore && bAfter) {
    const diffs: string[] = [];
    if (bBefore.total !== bAfter.total) diffs.push(`Budget adjusted: ${bBefore.total} → ${bAfter.total}`);
    else if (bBefore.qtyCost !== bAfter.qtyCost) {
      diffs.push(`Unit breakdown updated: ${bBefore.qtyCost} → ${bAfter.qtyCost}`);
    }
    if (bBefore.category !== bAfter.category) {
      diffs.push(`Category changed: ${bBefore.category} → ${bAfter.category}`);
    }
    return diffs.length > 0
      ? { id: change.id, kind: "updated", title, injected: Boolean(change.injected), fieldDiffs: diffs }
      : null;
  }

  const cBefore = parseChecklistParts(before);
  const cAfter = parseChecklistParts(after);
  if (cBefore && cAfter) {
    const diffs: string[] = [];
    if (cBefore.action !== cAfter.action) diffs.push(`Task updated: ${cBefore.action} → ${cAfter.action}`);
    if (cBefore.owner !== cAfter.owner) diffs.push(`Owner updated: ${cBefore.owner} → ${cAfter.owner}`);
    if (cBefore.deadline !== cAfter.deadline) {
      diffs.push(`Deadline shifted: ${cBefore.deadline} → ${cAfter.deadline}`);
    }
    return diffs.length > 0
      ? { id: change.id, kind: "updated", title, injected: Boolean(change.injected), fieldDiffs: diffs }
      : null;
  }

  if (before === after) return null;
  return {
    id: change.id,
    kind: "updated",
    title,
    injected: Boolean(change.injected),
    fieldDiffs: [`Updated: ${before} → ${after}`],
  };
}

function convertChangeToHumanItem(
  change: ReviewChangeInput,
  plan: { tasks: ReadonlyArray<{ id: string; title: string }> } | null,
): HumanChangeItem | null {
  const title = stripInternalIdTitle(change.what, plan);
  const before = change.before.trim();
  const after = change.after.trim();

  if (before === "Not scheduled" || before === "Not included" || before === "Missing") {
    return formatAddedChange(change, title, after);
  }
  if (after === "Removed") {
    return {
      id: change.id,
      kind: "removed",
      title,
      injected: Boolean(change.injected),
      summaryLine: "Removed from plan",
      fieldDiffs: [],
    };
  }
  return formatFieldLevelUpdate(change, title, before, after);
}

/** Groups draft changes by plain-English problem statement while suppressing identical diffs. */
export function buildHumanReviewGroups(result: ReviewSourceInput): HumanReviewGroup[] {
  const issueMap = new Map(result.issues.map((i) => [i.id, i]));
  const groups = new Map<string, HumanReviewGroup>();

  for (const change of result.changes) {
    const item = convertChangeToHumanItem(change, result.plan);
    if (!item) continue;

    const matchingIssue = issueMap.get(change.issueId);
    const problemTitle =
      RULE_PROBLEM_TITLES[change.issueId] ??
      matchingIssue?.evidence ??
      (change.injected
        ? "Simulated room overlap test (Injected for testing)"
        : "Automatic improvements during safety & logistics review");

    const existing = groups.get(problemTitle);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(problemTitle, { problemTitle, items: [item] });
    }
  }

  return Array.from(groups.values());
}

