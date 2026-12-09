import { getTodayInIndia, type Draft, type EventInput, type MastermindPlan } from "./schema";
import { checkBudgetSpend, checkContingency, checkFeasibility, checkFoodFloor } from "./validators/budget";
import { checkConcurrentCapacity, checkScheduleOverlaps, checkScheduleWindow } from "./validators/schedule";
import {
  checkChecklistCoverage,
  checkDefinedOwnerRoles,
  checkDependencyGraph,
  checkPrerequisiteTiming,
  checkTasksDueOnOrAfterToday,
} from "./validators/tasks";
import {
  checkRoleHeadcountLimit,
  checkStaffingRatio,
  checkWorkloadBalance,
} from "./validators/staffing";
import type { SingleRuleOutcome, VerificationResult } from "./validators/types";

export { formatINR } from "./format";
export {
  checkFeasibility,
  getBudgetLineTotal,
  getBudgetTotal,
  getCategoryTotal,
} from "./validators/budget";
export { determinePlanStatus, diffDrafts } from "./validators/diff";
export { injectScheduleClash } from "./validators/schedule";
export type { RuleCheckSummary, VerificationResult } from "./validators/types";

/**
 * Executes all deterministic rules V1–V14 against the event plan and draft.
 * Pure function: never performs AI calls, network requests, or date side effects.
 */
export function runCodeChecks(
  input: EventInput,
  plan: MastermindPlan,
  draft: Draft,
  today: string = getTodayInIndia(),
): VerificationResult {
  const taskMap = new Map(plan.tasks.map((task) => [task.id.trim(), task]));

  const outcomes: SingleRuleOutcome[] = [
    checkBudgetSpend(input, draft),
    checkContingency(input, draft),
    checkFoodFloor(input, draft),
    checkScheduleWindow(input, draft),
    checkScheduleOverlaps(draft),
    checkChecklistCoverage(plan, draft),
    checkDependencyGraph(plan, taskMap),
    checkPrerequisiteTiming(plan, taskMap),
    checkTasksDueOnOrAfterToday(input, plan, draft, today),
    checkDefinedOwnerRoles(plan, draft),
    checkRoleHeadcountLimit(input, draft),
    checkConcurrentCapacity(input, draft),
    checkWorkloadBalance(input, plan, draft),
    checkStaffingRatio(input),
  ];

  const checks = outcomes.map((outcome) => outcome.check);
  const issues = outcomes
    .map((outcome) => outcome.issue)
    .filter((issue): issue is NonNullable<typeof issue> => issue !== undefined);

  const passedCount = checks.filter((check) => check.passed).length;
  const hasCritical = issues.some((issue) => issue.severity === "critical");

  return { checks, issues, passedCount, totalCount: checks.length, hasCritical };
}

export const feasibility = checkFeasibility;
export const runChecks = runCodeChecks;
export { determinePlanStatus as computeStatus } from "./validators/diff";
