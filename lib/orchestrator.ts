import { getTodayInIndia, type Draft, type EventInput, type MastermindPlan } from "./schema";
import { checkFeasibility, injectScheduleClash } from "./validators";
import { buildStoppedResult, createTimelineLogger, defaultHttpAgentCaller, toStepError } from "./orchestrator/client";
import { runAuditAndRepairLoop } from "./orchestrator/loop";
import type { OrchestrateOptions, OrchestrationResult } from "./orchestrator/types";

export {
  AgentCallError,
  type AgentApiResult,
  type AgentCaller,
  type AgentResponseMap,
  type AgentStepName,
  type OrchestrateOptions,
  type OrchestrationResult,
  type StepError,
  type TimelineEvent,
} from "./orchestrator/types";
export { defaultHttpAgentCaller, mergeCriticIssues } from "./orchestrator/client";

/**
 * Runs the full event planning pipeline: deterministic feasibility gate, Mastermind,
 * Workhorse draft, V1–V14 verification + Devil's Advocate audit, and up to 2 repair rounds.
 */
export async function orchestratePlan(
  input: EventInput,
  options: OrchestrateOptions = {},
): Promise<OrchestrationResult> {
  const today = options.today ?? getTodayInIndia();
  const callAgent = options.callAgent ?? defaultHttpAgentCaller;
  const { timeline, pushEvent } = createTimelineLogger([], options.onEvent);

  const feasibility = checkFeasibility(input);
  if (!feasibility.feasible) {
    pushEvent(
      "System",
      "error",
      feasibility.reason ?? "Budget cannot cover food floor and 5% contingency.",
    );
    return buildStoppedResult({
      input,
      today,
      status: "Not feasible as entered",
      feasibility,
      plan: null,
      timeline,
    });
  }

  pushEvent(
    "System",
    "done",
    `Feasibility passed (minimum budget check cleared; ${input.guestCount} guests).`,
  );

  pushEvent("Mastermind", "running", "Breaking event into roles, 8–14 tasks, and dependencies...");
  let plan: MastermindPlan;
  try {
    plan = await callAgent({ step: "mastermind", input }, options.signal);
  } catch (err: unknown) {
    const error = toStepError("mastermind", err);
    pushEvent("Mastermind", "error", error.message);
    return buildStoppedResult({
      input,
      today,
      status: "Needs your decision",
      feasibility,
      plan: null,
      timeline,
      error,
    });
  }
  pushEvent(
    "Mastermind",
    "done",
    `Created ${plan.tasks.length} tasks across ${plan.roles.length} roles.`,
  );

  pushEvent("Workhorse", "running", "Building schedule, itemised budget, and dated checklist...");
  let draft: Draft;
  try {
    const payload = await callAgent({ step: "workhorse", input, plan }, options.signal);
    draft = {
      version: 1,
      schedule: payload.schedule,
      budget: payload.budget,
      checklist: payload.checklist,
    };
  } catch (err: unknown) {
    const error = toStepError("workhorse", err);
    pushEvent("Workhorse", "error", error.message);
    return buildStoppedResult({
      input,
      today,
      status: "Needs your decision",
      feasibility,
      plan,
      timeline,
      error,
    });
  }
  pushEvent(
    "Workhorse",
    "done",
    `Draft v1 ready (${draft.schedule.length} schedule items, ${draft.budget.length} budget lines).`,
  );

  return runAuditAndRepairLoop({
    input,
    plan,
    initialDraft: draft,
    today,
    feasibility,
    callAgent,
    pushEvent,
    timeline,
    signal: options.signal,
  });
}

/**
 * Re-verifies an existing plan and draft under modified What-If inputs (guests, budget,
 * or coordinators) without regenerating Mastermind tasks.
 */
export async function stressTestPlan(params: {
  previousResult: OrchestrationResult;
  nextInput: EventInput;
  label: string;
  options?: OrchestrateOptions;
}): Promise<OrchestrationResult> {
  const { previousResult, nextInput, label, options = {} } = params;
  const today = options.today ?? previousResult.today ?? getTodayInIndia();
  const callAgent = options.callAgent ?? defaultHttpAgentCaller;
  const { timeline, pushEvent } = createTimelineLogger([], options.onEvent);

  pushEvent(
    "System",
    "running",
    `Stress test (${label}): rerunning feasibility and audit without calling Mastermind...`,
  );

  const feasibility = checkFeasibility(nextInput);
  if (!feasibility.feasible) {
    pushEvent(
      "System",
      "error",
      feasibility.reason ?? "Updated scenario cannot cover food floor and 5% contingency.",
    );
    return buildStoppedResult({
      input: nextInput,
      today,
      status: "Not feasible as entered",
      feasibility,
      plan: previousResult.plan,
      timeline,
    });
  }

  pushEvent(
    "System",
    "done",
    `Feasibility passed under "${label}" (${nextInput.guestCount} guests, ₹${nextInput.budget.toLocaleString("en-IN")}).`,
  );

  if (!previousResult.plan || !previousResult.draft) {
    return orchestratePlan(nextInput, options);
  }

  return runAuditAndRepairLoop({
    input: nextInput,
    plan: previousResult.plan,
    initialDraft: previousResult.draft,
    today,
    feasibility,
    callAgent,
    pushEvent,
    timeline,
    initialChanges: previousResult.changes,
    initialNotes: previousResult.notes,
    signal: options.signal,
  });
}

/**
 * Deliberately injects a deterministic room overlap labeled "Injected for testing" and
 * executes the verification and repair loop without calling Mastermind.
 */
export async function injectClashAndRepair(params: {
  previousResult: OrchestrationResult;
  options?: OrchestrateOptions;
}): Promise<OrchestrationResult> {
  const { previousResult, options = {} } = params;
  if (!previousResult.plan || !previousResult.draft) {
    throw new Error("A completed draft is required before injecting a clash.");
  }

  const today = options.today ?? previousResult.today ?? getTodayInIndia();
  const callAgent = options.callAgent ?? defaultHttpAgentCaller;
  const { timeline, pushEvent } = createTimelineLogger([], options.onEvent);

  const injected = injectScheduleClash(previousResult.draft);
  pushEvent("System", "warning", injected.summary);

  return runAuditAndRepairLoop({
    input: previousResult.input,
    plan: previousResult.plan,
    initialDraft: injected.clashingDraft,
    today,
    feasibility: previousResult.feasibility,
    callAgent,
    pushEvent,
    timeline,
    initialChanges: [...previousResult.changes, injected.injectedChange],
    initialNotes: previousResult.notes,
    signal: options.signal,
  });
}
