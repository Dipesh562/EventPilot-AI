import {
  addDaysToDate,
  diffCalendarDays,
  formatMinutesToTime,
  getEffectiveCoordinatorCount,
  getTodayInIndia,
  parseTimeToMinutes,
  type BudgetLine,
  type Change,
  type Draft,
  type EventInput,
  type FeasibilityResult,
  type Issue,
  type MastermindPlan,
  type PlanStatus,
} from "./schema";

export interface RuleCheckSummary {
  id: string;
  label: string;
  severity: "critical" | "warning";
  passed: boolean;
  detail: string;
}

export interface VerificationResult {
  checks: RuleCheckSummary[];
  issues: Issue[];
  passedCount: number;
  totalCount: number;
  hasCritical: boolean;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function parseEndTimeToMinutes(time: string): number | null {
  if (time.trim() === "24:00") return 24 * 60;
  return parseTimeToMinutes(time);
}

export function getBudgetLineTotal(line: Pick<BudgetLine, "quantity" | "unitCost">): number {
  return Math.round(line.quantity * line.unitCost * 100) / 100;
}

export function getBudgetTotal(budget: ReadonlyArray<Pick<BudgetLine, "quantity" | "unitCost">>): number {
  const sum = budget.reduce((acc, line) => acc + getBudgetLineTotal(line), 0);
  return Math.round(sum * 100) / 100;
}

export function getCategoryTotal(
  budget: ReadonlyArray<BudgetLine>,
  category: BudgetLine["category"],
): number {
  return getBudgetTotal(budget.filter((line) => line.category === category));
}

export function formatINR(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/**
 * Deterministic feasibility check before calling any AI model.
 * Ensures food floor + 5% contingency fit inside the budget.
 */
export function checkFeasibility(input: EventInput): FeasibilityResult {
  const foodTotal = Math.round(input.guestCount * input.foodFloorPerGuest * 100) / 100;
  const minContingency = Math.ceil(input.budget * 0.05);
  const minRequiredBudget =
    foodTotal <= 0 ? 1 : Math.ceil(Number(((foodTotal * 100) / 95).toFixed(6)));
  const maxGuestsAtBudget =
    input.foodFloorPerGuest <= 0
      ? null
      : Math.max(0, Math.floor((input.budget - minContingency) / input.foodFloorPerGuest));

  const feasible = foodTotal + minContingency <= input.budget;

  if (feasible) {
    return {
      feasible: true,
      foodTotal,
      minContingency,
      minRequiredBudget,
      maxGuestsAtBudget,
    };
  }

  return {
    feasible: false,
    foodTotal,
    minContingency,
    minRequiredBudget,
    maxGuestsAtBudget,
    reason:
      `Food floor (${input.guestCount} × ${formatINR(input.foodFloorPerGuest)} = ${formatINR(foodTotal)}) ` +
      `plus 5% contingency (${formatINR(minContingency)}) requires ${formatINR(foodTotal + minContingency)}, ` +
      `which exceeds the ${formatINR(input.budget)} budget.`,
  };
}

/**
 * Runs deterministic verification rules V1–V10. Pure function; never calls AI.
 */
export function runCodeChecks(
  input: EventInput,
  plan: MastermindPlan,
  draft: Draft,
  today: string = getTodayInIndia(),
): VerificationResult {
  const checks: RuleCheckSummary[] = [];
  const issues: Issue[] = [];

  // V1: Sum of (quantity × unitCost) <= budget
  const totalSpend = getBudgetTotal(draft.budget);
  if (totalSpend > input.budget) {
    const overBy = Math.round((totalSpend - input.budget) * 100) / 100;
    const evidence = `Budget lines total ${formatINR(totalSpend)}, which is ${formatINR(overBy)} over the ${formatINR(input.budget)} budget.`;
    const fix = `Reduce non-essential quantities or unit costs by at least ${formatINR(overBy)} while keeping food at or above ${formatINR(input.guestCount * input.foodFloorPerGuest)} and contingency at or above 5%.`;
    checks.push({ id: "V1", label: "Total spend within budget", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V1", source: "rule", severity: "critical", area: "budget", evidence, fix });
  } else {
    checks.push({
      id: "V1",
      label: "Total spend within budget",
      severity: "critical",
      passed: true,
      detail: `${formatINR(totalSpend)} of ${formatINR(input.budget)} used.`,
    });
  }

  // V2: Contingency >= 5% of budget
  const contingencyTotal = getCategoryTotal(draft.budget, "contingency");
  const requiredContingencyExact = input.budget * 0.05;
  const requiredContingencyDisplay = Math.ceil(requiredContingencyExact);
  if (contingencyTotal < requiredContingencyExact) {
    const shortfall = Math.ceil(requiredContingencyExact - contingencyTotal);
    const evidence = `Contingency is ${formatINR(contingencyTotal)}, below the 5% minimum (${formatINR(requiredContingencyDisplay)}).`;
    const fix = `Increase the contingency budget line by at least ${formatINR(shortfall)} to reach ${formatINR(requiredContingencyDisplay)}.`;
    checks.push({ id: "V2", label: "Contingency ≥ 5% of budget", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V2", source: "rule", severity: "critical", area: "budget", evidence, fix });
  } else {
    checks.push({
      id: "V2",
      label: "Contingency ≥ 5% of budget",
      severity: "critical",
      passed: true,
      detail: `${formatINR(contingencyTotal)} allocated (minimum ${formatINR(requiredContingencyDisplay)}).`,
    });
  }

  // V3: Food total >= guestCount * foodFloorPerGuest
  const requiredFood = Math.round(input.guestCount * input.foodFloorPerGuest * 100) / 100;
  const foodTotal = getCategoryTotal(draft.budget, "food");
  if (foodTotal < requiredFood) {
    const shortfall = Math.round((requiredFood - foodTotal) * 100) / 100;
    const evidence = `Food budget is ${formatINR(foodTotal)}, below the user assumption floor of ${formatINR(requiredFood)} (${input.guestCount} × ${formatINR(input.foodFloorPerGuest)}).`;
    const fix = `Increase food quantity or unit cost to reach at least ${formatINR(requiredFood)} (+${formatINR(shortfall)}).`;
    checks.push({ id: "V3", label: "Food meets per-guest floor", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V3", source: "rule", severity: "critical", area: "budget", evidence, fix });
  } else {
    checks.push({
      id: "V3",
      label: "Food meets per-guest floor",
      severity: "critical",
      passed: true,
      detail:
        requiredFood === 0
          ? "No minimum food spend set (₹0)."
          : `${formatINR(foodTotal)} allocated (floor ${formatINR(requiredFood)}).`,
    });
  }

  // V4: Every schedule item ends after it starts and fits the event window
  const windowStart = parseTimeToMinutes(input.startTime) ?? 0;
  const windowEnd = windowStart + Math.round(input.durationHours * 60);
  const windowStartLabel = input.startTime;
  const windowEndHours = Math.floor(windowEnd / 60);
  const windowEndMins = windowEnd % 60;
  const windowEndLabel = `${String(windowEndHours).padStart(2, "0")}:${String(windowEndMins).padStart(2, "0")}`;

  const invalidTimeItems: string[] = [];
  for (const item of draft.schedule) {
    const startMins = parseTimeToMinutes(item.start);
    const endMins = parseEndTimeToMinutes(item.end);
    if (startMins === null || endMins === null) {
      invalidTimeItems.push(`${item.id} (${item.start}-${item.end} invalid time format)`);
    } else if (endMins <= startMins) {
      invalidTimeItems.push(`${item.id} (${item.start}-${item.end} does not end after start)`);
    } else if (startMins < windowStart || endMins > windowEnd) {
      invalidTimeItems.push(
        `${item.id} (${item.start}-${item.end} outside ${windowStartLabel}-${windowEndLabel})`,
      );
    }
  }

  if (invalidTimeItems.length > 0) {
    const evidence = `Schedule time violation: ${invalidTimeItems.join("; ")}.`;
    const fix = `Adjust those schedule items so every item has end > start and runs strictly inside ${windowStartLabel}–${windowEndLabel}.`;
    checks.push({ id: "V4", label: "Schedule fits event window", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V4", source: "rule", severity: "critical", area: "schedule", evidence, fix });
  } else {
    checks.push({
      id: "V4",
      label: "Schedule fits event window",
      severity: "critical",
      passed: true,
      detail: `All ${draft.schedule.length} items fit ${windowStartLabel}–${windowEndLabel}.`,
    });
  }

  // V5: No overlap between items sharing a location or owner role
  const clashes: string[] = [];
  for (let i = 0; i < draft.schedule.length; i++) {
    const a = draft.schedule[i];
    if (!a) continue;
    const aStart = parseTimeToMinutes(a.start);
    const aEnd = parseEndTimeToMinutes(a.end);
    if (aStart === null || aEnd === null || aEnd <= aStart) continue;

    for (let j = i + 1; j < draft.schedule.length; j++) {
      const b = draft.schedule[j];
      if (!b) continue;
      const bStart = parseTimeToMinutes(b.start);
      const bEnd = parseEndTimeToMinutes(b.end);
      if (bStart === null || bEnd === null || bEnd <= bStart) continue;

      const overlaps = aStart < bEnd && bStart < aEnd;
      if (!overlaps) continue;

      const sameLocation = normalizeText(a.location) === normalizeText(b.location);
      const sameOwner = normalizeText(a.ownerRole) === normalizeText(b.ownerRole);
      if (sameLocation || sameOwner) {
        if (sameOwner && sameLocation) {
          clashes.push(
            `${a.ownerRole} and room "${a.location}" are double-booked across ${a.start}–${a.end} (${a.activity}) and ${b.start}–${b.end} (${b.activity})`,
          );
        } else if (sameOwner) {
          clashes.push(
            `${a.ownerRole} is assigned to two overlapping activities (${a.start}–${a.end} and ${b.start}–${b.end})`,
          );
        } else {
          clashes.push(
            `"${a.location}" has overlapping sessions (${a.start}–${a.end} and ${b.start}–${b.end})`,
          );
        }
      }
    }
  }

  if (clashes.length > 0) {
    const evidence = `Schedule conflict detected: ${clashes.join("; ")}.`;
    const fix = `Move one conflicting item to a non-overlapping time slot, or assign a different room and owner role.`;
    checks.push({ id: "V5", label: "No location or owner clash", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V5", source: "rule", severity: "critical", area: "schedule", evidence, fix });
  } else {
    checks.push({
      id: "V5",
      label: "No location or owner clash",
      severity: "critical",
      passed: true,
      detail: "No overlapping items share a room or owner role.",
    });
  }

  // V6: Every Mastermind task appears in the checklist
  const checklistTaskIds = new Set(draft.checklist.map((item) => item.taskId.trim()));
  const missingTasks = plan.tasks.filter((task) => !checklistTaskIds.has(task.id.trim()));
  if (missingTasks.length > 0) {
    const missingList = missingTasks.map((t) => `${t.id} (${t.title})`).join(", ");
    const evidence = `Checklist is missing ${missingTasks.length} Mastermind task(s): ${missingList}.`;
    const fix = `Add checklist entries covering task ID(s): ${missingTasks.map((t) => t.id).join(", ")}.`;
    checks.push({ id: "V6", label: "Checklist covers all tasks", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V6", source: "rule", severity: "critical", area: "checklist", evidence, fix });
  } else {
    checks.push({
      id: "V6",
      label: "Checklist covers all tasks",
      severity: "critical",
      passed: true,
      detail: `All ${plan.tasks.length} Mastermind tasks appear in the checklist.`,
    });
  }

  // V7: Dependencies exist and contain no cycle
  const taskMap = new Map(plan.tasks.map((task) => [task.id.trim(), task]));
  const missingDeps: string[] = [];
  for (const task of plan.tasks) {
    for (const depId of task.dependsOn) {
      const normalizedDep = depId.trim();
      if (!taskMap.has(normalizedDep)) {
        missingDeps.push(`${task.id} depends on unknown task "${depId}"`);
      } else if (normalizedDep === task.id.trim()) {
        missingDeps.push(`${task.id} depends on itself`);
      }
    }
  }

  const visitState = new Map<string, 0 | 1 | 2>();
  const cyclePaths: string[] = [];
  function dfs(taskId: string, stack: string[]) {
    const state = visitState.get(taskId) ?? 0;
    if (state === 1) {
      const cycleStart = stack.indexOf(taskId);
      const cycle = cycleStart >= 0 ? [...stack.slice(cycleStart), taskId] : [taskId];
      cyclePaths.push(cycle.join(" -> "));
      return;
    }
    if (state === 2) return;
    visitState.set(taskId, 1);
    const task = taskMap.get(taskId);
    if (task) {
      for (const dep of task.dependsOn) {
        const depTrim = dep.trim();
        if (taskMap.has(depTrim) && depTrim !== taskId) {
          dfs(depTrim, [...stack, taskId]);
        }
      }
    }
    visitState.set(taskId, 2);
  }
  for (const task of plan.tasks) {
    const id = task.id.trim();
    if ((visitState.get(id) ?? 0) === 0) {
      dfs(id, []);
    }
  }

  if (missingDeps.length > 0 || cyclePaths.length > 0) {
    const parts: string[] = [];
    if (missingDeps.length > 0) parts.push(`Missing/self dependencies: ${missingDeps.join("; ")}`);
    if (cyclePaths.length > 0) parts.push(`Dependency cycle(s): ${cyclePaths.join("; ")}`);
    const evidence = parts.join(". ");
    const fix = "Remove invalid or circular dependencies so task prerequisites form a valid DAG.";
    checks.push({ id: "V7", label: "Valid acyclic dependencies", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V7", source: "rule", severity: "critical", area: "tasks", evidence, fix });
  } else {
    checks.push({
      id: "V7",
      label: "Valid acyclic dependencies",
      severity: "critical",
      passed: true,
      detail: "All task dependencies exist with no cycles.",
    });
  }

  // V8: Prerequisite is due no later than the task that depends on it
  // Larger daysBeforeEvent = earlier calendar due date.
  const orderViolations: string[] = [];
  for (const task of plan.tasks) {
    for (const depId of task.dependsOn) {
      const prereq = taskMap.get(depId.trim());
      if (!prereq) continue;
      if (prereq.daysBeforeEvent < task.daysBeforeEvent) {
        orderViolations.push(
          `${task.id} (due ${task.daysBeforeEvent}d before) depends on ${prereq.id} (due ${prereq.daysBeforeEvent}d before, which is later)`,
        );
      }
    }
  }

  if (orderViolations.length > 0) {
    const evidence = `Prerequisite timing order broken: ${orderViolations.join("; ")}.`;
    const fix =
      "Set each prerequisite's daysBeforeEvent to be greater than or equal to the task that depends on it.";
    checks.push({ id: "V8", label: "Prerequisites due before dependents", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V8", source: "rule", severity: "critical", area: "tasks", evidence, fix });
  } else {
    checks.push({
      id: "V8",
      label: "Prerequisites due before dependents",
      severity: "critical",
      passed: true,
      detail: "All prerequisites are due on or before dependent tasks.",
    });
  }

  // V9: No task is due before today
  const daysAvailable = diffCalendarDays(today, input.eventDate);
  const pastDueItems: string[] = [];
  for (const task of plan.tasks) {
    const dueDate = addDaysToDate(input.eventDate, -task.daysBeforeEvent);
    if (diffCalendarDays(today, dueDate) < 0) {
      pastDueItems.push(`${task.id} (due ${dueDate}, ${task.daysBeforeEvent}d before event, before today ${today})`);
    }
  }
  for (const item of draft.checklist) {
    const dueDate = addDaysToDate(input.eventDate, -item.daysBeforeEvent);
    if (diffCalendarDays(today, dueDate) < 0) {
      pastDueItems.push(
        `Checklist ${item.taskId} (due ${dueDate}, ${item.daysBeforeEvent}d before event, before today ${today})`,
      );
    }
  }

  if (pastDueItems.length > 0) {
    const evidence = `Tasks scheduled in the past: ${pastDueItems.join("; ")}.`;
    const fix = `Clamp daysBeforeEvent to at most ${Math.max(0, daysAvailable)} days so no task is due before ${today}.`;
    checks.push({ id: "V9", label: "No task due before today", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V9", source: "rule", severity: "critical", area: "checklist", evidence, fix });
  } else {
    checks.push({
      id: "V9",
      label: "No task due before today",
      severity: "critical",
      passed: true,
      detail: `All task due dates fall on or after ${today}.`,
    });
  }

  // V10: Every owner is a role defined by Mastermind (Warning)
  const definedRoles = new Set(plan.roles.map((r) => normalizeText(r.name)));
  const unknownOwners: string[] = [];
  for (const task of plan.tasks) {
    if (!definedRoles.has(normalizeText(task.ownerRole))) {
      unknownOwners.push(`Task ${task.id} uses undefined role "${task.ownerRole}"`);
    }
  }
  for (const item of draft.schedule) {
    if (!definedRoles.has(normalizeText(item.ownerRole))) {
      unknownOwners.push(`Schedule ${item.id} uses undefined role "${item.ownerRole}"`);
    }
  }
  for (const item of draft.checklist) {
    if (!definedRoles.has(normalizeText(item.ownerRole))) {
      unknownOwners.push(`Checklist ${item.taskId} uses undefined role "${item.ownerRole}"`);
    }
  }

  if (unknownOwners.length > 0) {
    const evidence = `Undefined owner role(s): ${unknownOwners.join("; ")}.`;
    const fix = `Reassign those items to one of Mastermind's defined roles: ${plan.roles.map((r) => r.name).join(", ")}.`;
    checks.push({ id: "V10", label: "Owner roles match plan roles", severity: "warning", passed: false, detail: evidence });
    issues.push({ id: "V10", source: "rule", severity: "warning", area: "tasks", evidence, fix });
  } else {
    checks.push({
      id: "V10",
      label: "Owner roles match plan roles",
      severity: "warning",
      passed: true,
      detail: "All schedule, task, and checklist owners match defined roles.",
    });
  }

  // V11: Role headcount limit across schedule and checklist (Critical)
  const coordCount = getEffectiveCoordinatorCount(input);
  const assignedRolesMap = new Map<string, string>();
  for (const item of draft.schedule) {
    const norm = normalizeText(item.ownerRole);
    if (norm && !assignedRolesMap.has(norm)) {
      assignedRolesMap.set(norm, item.ownerRole.trim());
    }
  }
  for (const item of draft.checklist) {
    const norm = normalizeText(item.ownerRole);
    if (norm && !assignedRolesMap.has(norm)) {
      assignedRolesMap.set(norm, item.ownerRole.trim());
    }
  }

  if (assignedRolesMap.size > coordCount) {
    const roleList = Array.from(assignedRolesMap.values()).join(", ");
    const evidence = `The plan assigns tasks to ${assignedRolesMap.size} different leads (${roleList}), but you only have ${coordCount} coordinator${coordCount === 1 ? "" : "s"}.`;
    const fix = `Consolidate schedule and checklist ownership into at most ${coordCount} distinct coordinator role${coordCount === 1 ? "" : "s"}.`;
    checks.push({ id: "V11", label: "Assigned roles fit coordinator count", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V11", source: "rule", severity: "critical", area: "staffing", evidence, fix });
  } else {
    checks.push({
      id: "V11",
      label: "Assigned roles fit coordinator count",
      severity: "critical",
      passed: true,
      detail: `${assignedRolesMap.size} distinct coordinator role(s) within limit of ${coordCount}.`,
    });
  }

  // V12: Concurrent sessions must not exceed coordinatorCount (Critical)
  const sweepEvents: Array<{ time: number; delta: number }> = [];
  for (const item of draft.schedule) {
    const s = parseTimeToMinutes(item.start);
    const e = parseEndTimeToMinutes(item.end);
    if (s !== null && e !== null && e > s) {
      sweepEvents.push({ time: s, delta: 1 });
      sweepEvents.push({ time: e, delta: -1 });
    }
  }
  sweepEvents.sort((a, b) => (a.time !== b.time ? a.time - b.time : a.delta - b.delta));

  let activeSessions = 0;
  let peakSessions = 0;
  let peakStart = 0;
  let peakEnd = 0;
  for (let idx = 0; idx < sweepEvents.length; idx++) {
    const ev = sweepEvents[idx]!;
    activeSessions += ev.delta;
    if (activeSessions > peakSessions) {
      peakSessions = activeSessions;
      peakStart = ev.time;
      const nextEv = sweepEvents[idx + 1];
      peakEnd = nextEv ? nextEv.time : ev.time;
    }
  }

  if (peakSessions > coordCount) {
    const windowStr =
      peakEnd > peakStart
        ? `between ${formatMinutesToTime(peakStart)} and ${formatMinutesToTime(peakEnd)}`
        : `at ${formatMinutesToTime(peakStart)}`;
    const evidence = `${peakSessions} concurrent sessions run ${windowStr}, exceeding your ${coordCount} available coordinator${coordCount === 1 ? "" : "s"}.`;
    const fix = `Stagger or combine concurrent sessions so at most ${coordCount} activit${coordCount === 1 ? "y runs" : "ies run"} at once.`;
    checks.push({ id: "V12", label: "Concurrent sessions fit coordinator capacity", severity: "critical", passed: false, detail: evidence });
    issues.push({ id: "V12", source: "rule", severity: "critical", area: "schedule", evidence, fix });
  } else {
    checks.push({
      id: "V12",
      label: "Concurrent sessions fit coordinator capacity",
      severity: "critical",
      passed: true,
      detail: `Peak concurrency (${peakSessions}) fits ${coordCount} coordinator(s).`,
    });
  }

  // V13: Workload balance across coordinators (Warning when coordinatorCount >= 2)
  const balanceRoles = new Map<string, { name: string; tasks: number }>();
  for (const r of plan.roles) {
    const norm = normalizeText(r.name);
    if (norm && !balanceRoles.has(norm)) {
      balanceRoles.set(norm, { name: r.name.trim(), tasks: 0 });
    }
  }
  for (const item of draft.checklist) {
    const norm = normalizeText(item.ownerRole);
    const existing = balanceRoles.get(norm);
    if (existing) {
      existing.tasks += 1;
    } else if (norm) {
      balanceRoles.set(norm, { name: item.ownerRole.trim(), tasks: 1 });
    }
  }

  let workloadFlagged = false;
  if (coordCount >= 2 && balanceRoles.size >= 2 && draft.checklist.length >= 3) {
    const entries = Array.from(balanceRoles.values());
    const maxEntry = entries.reduce((a, b) => (b.tasks > a.tasks ? b : a));
    const minEntry = entries.reduce((a, b) => (b.tasks < a.tasks ? b : a));
    const maxShare = maxEntry.tasks / draft.checklist.length;
    if (maxShare > 0.6 && minEntry.tasks <= 1) {
      workloadFlagged = true;
      const pct = Math.round(maxShare * 100);
      const evidence = `${maxEntry.name} owns ${maxEntry.tasks} of ${draft.checklist.length} tasks (${pct}%), while ${minEntry.name} has ${minEntry.tasks}.`;
      const fix = "Redistribute preparation tasks more evenly across your coordinator roles.";
      checks.push({ id: "V13", label: "Balanced coordinator workload", severity: "warning", passed: false, detail: evidence });
      issues.push({ id: "V13", source: "rule", severity: "warning", area: "staffing", evidence, fix });
    }
  }
  if (!workloadFlagged) {
    checks.push({
      id: "V13",
      label: "Balanced coordinator workload",
      severity: "warning",
      passed: true,
      detail: "Preparation tasks are reasonably distributed across roles.",
    });
  }

  // V14: Guest-to-coordinator staffing ratio advisory (Warning — never auto-loops)
  const guestsPerCoord = input.guestCount / coordCount;
  if (guestsPerCoord > 60) {
    const roundedRatio = Math.round(guestsPerCoord);
    const evidence = `High crowd-to-coordinator ratio (${roundedRatio} guests per coordinator for ${input.guestCount} guests and ${coordCount} coordinator${coordCount === 1 ? "" : "s"}).`;
    const fix = "Consider recruiting day-of volunteers, adding coordinators, or simplifying concurrent stations.";
    checks.push({ id: "V14", label: "Manageable guest-to-coordinator ratio", severity: "warning", passed: false, detail: evidence });
    issues.push({ id: "V14", source: "rule", severity: "warning", area: "staffing", evidence, fix });
  } else {
    checks.push({
      id: "V14",
      label: "Manageable guest-to-coordinator ratio",
      severity: "warning",
      passed: true,
      detail: `${Math.round(guestsPerCoord)} guests per coordinator (within 60:1 threshold).`,
    });
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const hasCritical = issues.some((i) => i.severity === "critical");

  return {
    checks,
    issues,
    passedCount,
    totalCount: checks.length,
    hasCritical,
  };
}

function findMatchingIssueId(
  itemId: string,
  preferredAreas: string[],
  issues: ReadonlyArray<Issue>,
): string {
  const needle = itemId.toLowerCase();
  const byIdMention = issues.find(
    (issue) =>
      issue.evidence.toLowerCase().includes(needle) ||
      issue.fix.toLowerCase().includes(needle),
  );
  if (byIdMention) return byIdMention.id;

  const byArea = issues.find((issue) =>
    preferredAreas.some((area) => issue.area.toLowerCase().includes(area)),
  );
  if (byArea) return byArea.id;

  const critical = issues.find((issue) => issue.severity === "critical");
  return critical?.id ?? issues[0]?.id ?? "REPAIR";
}

function formatBudgetLineSummary(line: BudgetLine): string {
  return `${line.category}: ${line.item} (${line.quantity} × ${formatINR(line.unitCost)} = ${formatINR(getBudgetLineTotal(line))})`;
}

/**
 * Computes exact, deterministic diffs between two drafts for the Revision Ledger.
 */
export function diffDrafts(
  prev: Draft,
  next: Draft,
  round = 1,
  issues: ReadonlyArray<Issue> = [],
): Change[] {
  const changes: Change[] = [];
  let seq = 1;

  // Schedule diffs
  const prevSched = new Map(prev.schedule.map((s) => [s.id, s]));
  const nextSched = new Map(next.schedule.map((s) => [s.id, s]));

  for (const [id, nextItem] of nextSched) {
    const oldItem = prevSched.get(id);
    if (!oldItem) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(id, ["schedule", "safety", "crowd"], issues),
        what: `Added schedule ${id} (${nextItem.activity})`,
        before: "Not scheduled",
        after: `${nextItem.start}–${nextItem.end} · ${nextItem.location} (${nextItem.ownerRole})`,
      });
    } else if (
      oldItem.start !== nextItem.start ||
      oldItem.end !== nextItem.end ||
      oldItem.activity !== nextItem.activity ||
      oldItem.location !== nextItem.location ||
      oldItem.ownerRole !== nextItem.ownerRole
    ) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(id, ["schedule", "safety", "crowd"], issues),
        what: `Schedule ${id} (${nextItem.activity})`,
        before: `${oldItem.start}–${oldItem.end} · ${oldItem.location} (${oldItem.ownerRole})`,
        after: `${nextItem.start}–${nextItem.end} · ${nextItem.location} (${nextItem.ownerRole})`,
      });
    }
  }
  for (const [id, oldItem] of prevSched) {
    if (!nextSched.has(id)) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(id, ["schedule", "safety", "crowd"], issues),
        what: `Removed schedule ${id} (${oldItem.activity})`,
        before: `${oldItem.start}–${oldItem.end} · ${oldItem.location}`,
        after: "Removed",
      });
    }
  }

  // Budget diffs
  const prevBudget = new Map(prev.budget.map((b) => [b.id, b]));
  const nextBudget = new Map(next.budget.map((b) => [b.id, b]));

  for (const [id, nextLine] of nextBudget) {
    const oldLine = prevBudget.get(id);
    if (!oldLine) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(id, ["budget", "safety", "logistics"], issues),
        what: `Added budget ${id} (${nextLine.item})`,
        before: "Not included",
        after: formatBudgetLineSummary(nextLine),
      });
    } else if (
      oldLine.category !== nextLine.category ||
      oldLine.item !== nextLine.item ||
      oldLine.quantity !== nextLine.quantity ||
      oldLine.unitCost !== nextLine.unitCost
    ) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(id, ["budget", "safety", "logistics"], issues),
        what: `Budget ${id} (${nextLine.item})`,
        before: formatBudgetLineSummary(oldLine),
        after: formatBudgetLineSummary(nextLine),
      });
    }
  }
  for (const [id, oldLine] of prevBudget) {
    if (!nextBudget.has(id)) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(id, ["budget"], issues),
        what: `Removed budget ${id} (${oldLine.item})`,
        before: formatBudgetLineSummary(oldLine),
        after: "Removed",
      });
    }
  }

  // Checklist diffs
  const prevChecklist = new Map(prev.checklist.map((c) => [c.taskId, c]));
  const nextChecklist = new Map(next.checklist.map((c) => [c.taskId, c]));

  for (const [taskId, nextCheck] of nextChecklist) {
    const oldCheck = prevChecklist.get(taskId);
    if (!oldCheck) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(taskId, ["checklist", "tasks"], issues),
        what: `Added checklist ${taskId}`,
        before: "Missing",
        after: `${nextCheck.action} (${nextCheck.ownerRole}, ${nextCheck.daysBeforeEvent}d before)`,
      });
    } else if (
      oldCheck.action !== nextCheck.action ||
      oldCheck.ownerRole !== nextCheck.ownerRole ||
      oldCheck.daysBeforeEvent !== nextCheck.daysBeforeEvent
    ) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(taskId, ["checklist", "tasks"], issues),
        what: `Checklist ${taskId}`,
        before: `${oldCheck.action} (${oldCheck.ownerRole}, ${oldCheck.daysBeforeEvent}d before)`,
        after: `${nextCheck.action} (${nextCheck.ownerRole}, ${nextCheck.daysBeforeEvent}d before)`,
      });
    }
  }
  for (const [taskId, oldCheck] of prevChecklist) {
    if (!nextChecklist.has(taskId)) {
      changes.push({
        id: `C${round}-${seq++}`,
        round,
        issueId: findMatchingIssueId(taskId, ["checklist", "tasks"], issues),
        what: `Removed checklist ${taskId}`,
        before: `${oldCheck.action} (${oldCheck.ownerRole}, ${oldCheck.daysBeforeEvent}d before)`,
        after: "Removed",
      });
    }
  }

  return changes;
}

export function determinePlanStatus(params: {
  feasible: boolean;
  remainingIssues: ReadonlyArray<Issue>;
  criticSucceeded: boolean;
}): PlanStatus {
  if (!params.feasible) return "Not feasible as entered";
  const hasCritical = params.remainingIssues.some((i) => i.severity === "critical");
  if (hasCritical) return "Needs your decision";
  if (!params.criticSucceeded) return "Partially checked";
  return "Checks passed";
}

export const feasibility = checkFeasibility;
export const runChecks = runCodeChecks;
export const computeStatus = determinePlanStatus;

/**
 * Deliberately creates a same-location schedule overlap in code for testing
 * Devil's Advocate / V5 detection and Workhorse repair.
 */
export function injectScheduleClash(draft: Draft): {
  clashingDraft: Draft;
  injectedChange: Change;
  summary: string;
} {
  if (draft.schedule.length === 0) {
    throw new Error("Cannot inject a clash into an empty schedule.");
  }

  const first = draft.schedule[0]!;
  if (draft.schedule.length >= 2) {
    const second = draft.schedule[1]!;
    const beforeLabel = `${second.start}–${second.end} · ${second.location} (${second.ownerRole})`;
    const updatedSecond = {
      ...second,
      start: first.start,
      end: first.end,
      location: first.location,
    };
    const afterLabel = `${updatedSecond.start}–${updatedSecond.end} · ${updatedSecond.location} (${updatedSecond.ownerRole})`;
    const clashingDraft: Draft = {
      ...draft,
      version: draft.version + 1,
      schedule: [first, updatedSecond, ...draft.schedule.slice(2)],
    };
    return {
      clashingDraft,
      injectedChange: {
        id: `INJ-${Date.now()}`,
        round: 0,
        issueId: "Injected for testing",
        what: `Schedule ${second.id} (${second.activity}) — Injected for testing`,
        before: beforeLabel,
        after: afterLabel,
        injected: true,
      },
      summary: `Injected for testing: overlapped ${second.id} with ${first.id} in "${first.location}" (${first.start}–${first.end}).`,
    };
  }

  // Fallback when schedule only has 1 item
  const cloned = {
    ...first,
    id: `${first.id}-CLASH`,
    activity: `${first.activity} (Injected overlap)`,
  };
  const clashingDraft: Draft = {
    ...draft,
    version: draft.version + 1,
    schedule: [first, cloned],
  };
  return {
    clashingDraft,
    injectedChange: {
      id: `INJ-${Date.now()}`,
      round: 0,
      issueId: "Injected for testing",
      what: `Added ${cloned.id} — Injected for testing`,
      before: "No overlapping item",
      after: `${cloned.start}–${cloned.end} · ${cloned.location} (${cloned.ownerRole})`,
      injected: true,
    },
    summary: `Injected for testing: duplicated ${first.id} into ${cloned.id} in "${first.location}" (${first.start}–${first.end}).`,
  };
}

