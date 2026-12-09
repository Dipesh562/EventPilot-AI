import { normalizeText } from "../format";
import {
  addDaysToDate,
  diffCalendarDays,
  type Draft,
  type EventInput,
  type MastermindPlan,
  type Task,
} from "../schema";
import { failedRule, passedRule, type SingleRuleOutcome } from "./types";

/** V6: Verifies every Mastermind task appears in Workhorse's checklist. */
export function checkChecklistCoverage(plan: MastermindPlan, draft: Draft): SingleRuleOutcome {
  const checklistTaskIds = new Set(draft.checklist.map((item) => item.taskId.trim()));
  const missingTasks = plan.tasks.filter((task) => !checklistTaskIds.has(task.id.trim()));
  if (missingTasks.length === 0) {
    return passedRule(
      "V6",
      "Checklist covers all tasks",
      "critical",
      `All ${plan.tasks.length} Mastermind tasks appear in the checklist.`,
    );
  }
  const missingList = missingTasks.map((t) => `${t.id} (${t.title})`).join(", ");
  return failedRule(
    "V6",
    "Checklist covers all tasks",
    "critical",
    "checklist",
    `Checklist is missing ${missingTasks.length} Mastermind task(s): ${missingList}.`,
    `Add checklist entries covering task ID(s): ${missingTasks.map((t) => t.id).join(", ")}.`,
  );
}

/** V7: Ensures all task dependencies exist and contain zero cycles (valid DAG). */
export function checkDependencyGraph(
  plan: MastermindPlan,
  taskMap: ReadonlyMap<string, Task>,
): SingleRuleOutcome {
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

  const dfs = (taskId: string, stack: string[]): void => {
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
  };

  for (const task of plan.tasks) {
    const id = task.id.trim();
    if ((visitState.get(id) ?? 0) === 0) dfs(id, []);
  }

  if (missingDeps.length === 0 && cyclePaths.length === 0) {
    return passedRule(
      "V7",
      "Valid acyclic dependencies",
      "critical",
      "All task dependencies exist with no cycles.",
    );
  }
  const parts: string[] = [];
  if (missingDeps.length > 0) parts.push(`Missing/self dependencies: ${missingDeps.join("; ")}`);
  if (cyclePaths.length > 0) parts.push(`Dependency cycle(s): ${cyclePaths.join("; ")}`);
  return failedRule(
    "V7",
    "Valid acyclic dependencies",
    "critical",
    "tasks",
    parts.join(". "),
    "Remove invalid or circular dependencies so task prerequisites form a valid DAG.",
  );
}

/** V8: Ensures prerequisite tasks are due on or before dependent tasks. */
export function checkPrerequisiteTiming(
  plan: MastermindPlan,
  taskMap: ReadonlyMap<string, Task>,
): SingleRuleOutcome {
  const orderViolations: string[] = [];
  for (const task of plan.tasks) {
    for (const depId of task.dependsOn) {
      const prereq = taskMap.get(depId.trim());
      if (prereq && prereq.daysBeforeEvent < task.daysBeforeEvent) {
        orderViolations.push(
          `${task.id} (due ${task.daysBeforeEvent}d before) depends on ${prereq.id} (due ${prereq.daysBeforeEvent}d before, which is later)`,
        );
      }
    }
  }

  if (orderViolations.length === 0) {
    return passedRule(
      "V8",
      "Prerequisites due before dependents",
      "critical",
      "All prerequisites are due on or before dependent tasks.",
    );
  }
  return failedRule(
    "V8",
    "Prerequisites due before dependents",
    "critical",
    "tasks",
    `Prerequisite timing order broken: ${orderViolations.join("; ")}.`,
    "Set each prerequisite's daysBeforeEvent to be greater than or equal to the task that depends on it.",
  );
}

/** V9: Ensures no task or checklist item is due before today in IST. */
export function checkTasksDueOnOrAfterToday(
  input: EventInput,
  plan: MastermindPlan,
  draft: Draft,
  today: string,
): SingleRuleOutcome {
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

  if (pastDueItems.length === 0) {
    return passedRule(
      "V9",
      "No task due before today",
      "critical",
      `All task due dates fall on or after ${today}.`,
    );
  }
  return failedRule(
    "V9",
    "No task due before today",
    "critical",
    "checklist",
    `Tasks scheduled in the past: ${pastDueItems.join("; ")}.`,
    `Clamp daysBeforeEvent to at most ${Math.max(0, daysAvailable)} days so no task is due before ${today}.`,
  );
}

/** V10: Emits a warning if any item references a role absent from Mastermind's defined roles. */
export function checkDefinedOwnerRoles(plan: MastermindPlan, draft: Draft): SingleRuleOutcome {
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

  if (unknownOwners.length === 0) {
    return passedRule(
      "V10",
      "Owner roles match plan roles",
      "warning",
      "All schedule, task, and checklist owners match defined roles.",
    );
  }
  return failedRule(
    "V10",
    "Owner roles match plan roles",
    "warning",
    "tasks",
    `Undefined owner role(s): ${unknownOwners.join("; ")}.`,
    `Reassign those items to one of Mastermind's defined roles: ${plan.roles.map((r) => r.name).join(", ")}.`,
  );
}
