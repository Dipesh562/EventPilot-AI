import {
  GUESTS_PER_COORDINATOR_ADVISORY_THRESHOLD,
  MIN_TASKS_FOR_WORKLOAD_CHECK,
  WORKLOAD_IMBALANCE_SHARE_THRESHOLD,
} from "../constants";
import { normalizeText } from "../format";
import {
  getEffectiveCoordinatorCount,
  type Draft,
  type EventInput,
  type MastermindPlan,
} from "../schema";
import { failedRule, passedRule, type SingleRuleOutcome } from "./types";

/** V11: Verifies assigned unique roles do not exceed available coordinator headcount. */
export function checkRoleHeadcountLimit(input: EventInput, draft: Draft): SingleRuleOutcome {
  const coordCount = getEffectiveCoordinatorCount(input);
  const assignedRolesMap = new Map<string, string>();

  for (const item of [...draft.schedule, ...draft.checklist]) {
    const norm = normalizeText(item.ownerRole);
    if (norm && !assignedRolesMap.has(norm)) {
      assignedRolesMap.set(norm, item.ownerRole.trim());
    }
  }

  if (assignedRolesMap.size <= coordCount) {
    return passedRule(
      "V11",
      "Assigned roles fit coordinator count",
      "critical",
      `${assignedRolesMap.size} distinct coordinator role(s) within limit of ${coordCount}.`,
    );
  }
  const roleList = Array.from(assignedRolesMap.values()).join(", ");
  return failedRule(
    "V11",
    "Assigned roles fit coordinator count",
    "critical",
    "staffing",
    `The plan assigns tasks to ${assignedRolesMap.size} different leads (${roleList}), but you only have ${coordCount} coordinator${coordCount === 1 ? "" : "s"}.`,
    `Consolidate schedule and checklist ownership into at most ${coordCount} distinct coordinator role${coordCount === 1 ? "" : "s"}.`,
  );
}

/** V13: Checks workload balance when multiple coordinators split >= 3 preparation tasks. */
export function checkWorkloadBalance(
  input: EventInput,
  plan: MastermindPlan,
  draft: Draft,
): SingleRuleOutcome {
  const coordCount = getEffectiveCoordinatorCount(input);
  const balanceRoles = new Map<string, { name: string; tasks: number }>();

  for (const role of plan.roles) {
    const norm = normalizeText(role.name);
    if (norm && !balanceRoles.has(norm)) {
      balanceRoles.set(norm, { name: role.name.trim(), tasks: 0 });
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

  if (
    coordCount >= 2 &&
    balanceRoles.size >= 2 &&
    draft.checklist.length >= MIN_TASKS_FOR_WORKLOAD_CHECK
  ) {
    const entries = Array.from(balanceRoles.values());
    const maxEntry = entries.reduce((a, b) => (b.tasks > a.tasks ? b : a));
    const minEntry = entries.reduce((a, b) => (b.tasks < a.tasks ? b : a));
    const maxShare = maxEntry.tasks / draft.checklist.length;
    if (maxShare > WORKLOAD_IMBALANCE_SHARE_THRESHOLD && minEntry.tasks <= 1) {
      const pct = Math.round(maxShare * 100);
      return failedRule(
        "V13",
        "Balanced coordinator workload",
        "warning",
        "staffing",
        `${maxEntry.name} owns ${maxEntry.tasks} of ${draft.checklist.length} tasks (${pct}%), while ${minEntry.name} has ${minEntry.tasks}.`,
        "Redistribute preparation tasks more evenly across your coordinator roles.",
      );
    }
  }

  return passedRule(
    "V13",
    "Balanced coordinator workload",
    "warning",
    "Preparation tasks are reasonably distributed across roles.",
  );
}

/** V14: Surfaces an advisory human warning if crowd-to-coordinator ratio exceeds 60:1. */
export function checkStaffingRatio(input: EventInput): SingleRuleOutcome {
  const coordCount = getEffectiveCoordinatorCount(input);
  const guestsPerCoord = input.guestCount / coordCount;

  if (guestsPerCoord <= GUESTS_PER_COORDINATOR_ADVISORY_THRESHOLD) {
    return passedRule(
      "V14",
      "Manageable guest-to-coordinator ratio",
      "warning",
      `${Math.round(guestsPerCoord)} guests per coordinator (within ${GUESTS_PER_COORDINATOR_ADVISORY_THRESHOLD}:1 threshold).`,
    );
  }
  const roundedRatio = Math.round(guestsPerCoord);
  return failedRule(
    "V14",
    "Manageable guest-to-coordinator ratio",
    "warning",
    "staffing",
    `High crowd-to-coordinator ratio (${roundedRatio} guests per coordinator for ${input.guestCount} guests and ${coordCount} coordinator${coordCount === 1 ? "" : "s"}).`,
    "Consider recruiting day-of volunteers, adding coordinators, or simplifying concurrent stations.",
  );
}

