import { MAX_REPAIR_ROUNDS } from "../constants";
import type {
  Change,
  Draft,
  EventInput,
  FeasibilityResult,
  Issue,
  MastermindPlan,
} from "../schema";
import { determinePlanStatus, diffDrafts, runCodeChecks } from "../validators";
import { mergeCriticIssues, toStepError } from "./client";
import type {
  AgentCaller,
  OrchestrationResult,
  PushEventFn,
  StepError,
  TimelineEvent,
} from "./types";

async function runCriticStep(params: {
  input: EventInput;
  plan: MastermindPlan;
  draft: Draft;
  ruleIssues: Issue[];
  previousAiIssues: Issue[];
  callAgent: AgentCaller;
  pushEvent: PushEventFn;
  isRecheck: boolean;
  signal?: AbortSignal;
}): Promise<{
  ok: boolean;
  activeAiIssues: Issue[];
  newlyResolvedIds: string[];
  error?: StepError;
}> {
  const { input, plan, draft, ruleIssues, previousAiIssues, callAgent, pushEvent, isRecheck, signal } =
    params;

  pushEvent(
    "Devil's Advocate",
    "running",
    isRecheck
      ? `Re-auditing Draft v${draft.version} against prior findings...`
      : "Auditing safety, setup buffers, crowd flow, and missing essentials...",
  );

  try {
    const criticOut = await callAgent(
      { step: "critic", input, plan, draft, ruleIssues, previousIssues: previousAiIssues },
      signal,
    );
    const merged = mergeCriticIssues(previousAiIssues, criticOut);
    const hasCritical = merged.activeAiIssues.some((i) => i.severity === "critical");
    const doneMsg = isRecheck
      ? merged.activeAiIssues.length === 0
        ? "All AI judgement checks cleared."
        : `${merged.activeAiIssues.length} judgement issue(s) remain open.`
      : merged.activeAiIssues.length === 0
        ? "No judgement flaws found."
        : `Flagged ${merged.activeAiIssues.length} judgement issue(s).`;

    pushEvent("Devil's Advocate", hasCritical ? "warning" : "done", doneMsg);
    return { ok: true, ...merged };
  } catch (err: unknown) {
    const error = toStepError("critic", err);
    pushEvent(
      "Devil's Advocate",
      "error",
      isRecheck
        ? `Re-audit failed (${error.message}). Keeping Draft v${draft.version}.`
        : `AI review failed (${error.message}). Keeping deterministic rule results.`,
    );
    return { ok: false, activeAiIssues: previousAiIssues, newlyResolvedIds: [], error };
  }
}

async function executeRepairRound(params: {
  round: number;
  input: EventInput;
  plan: MastermindPlan;
  draft: Draft;
  issues: Issue[];
  callAgent: AgentCaller;
  pushEvent: PushEventFn;
  signal?: AbortSignal;
}): Promise<
  | { ok: true; nextDraft: Draft; roundChanges: Change[]; notes: string[] }
  | { ok: false; error: StepError }
> {
  const { round, input, plan, draft, issues, callAgent, pushEvent, signal } = params;
  const criticalCount = issues.filter((i) => i.severity === "critical").length;

  pushEvent(
    "Workhorse",
    "running",
    `Repair round ${round} of ${MAX_REPAIR_ROUNDS}: addressing ${criticalCount} critical issue(s)...`,
  );

  try {
    const repairOut = await callAgent({ step: "repair", input, plan, draft, issues }, signal);
    const nextDraft: Draft = {
      version: draft.version + 1,
      schedule: repairOut.schedule,
      budget: repairOut.budget,
      checklist: repairOut.checklist,
    };
    const roundChanges = diffDrafts(draft, nextDraft, round, issues);
    pushEvent(
      "Workhorse",
      "done",
      `Draft v${nextDraft.version} produced with ${roundChanges.length} logged change(s).`,
    );
    return { ok: true, nextDraft, roundChanges, notes: repairOut.notes };
  } catch (err: unknown) {
    const error = toStepError("repair", err);
    pushEvent(
      "Workhorse",
      "error",
      `Repair round ${round} failed (${error.message}). Keeping Draft v${draft.version}.`,
    );
    return { ok: false, error };
  }
}

/** Runs code rules, Devil's Advocate review, and up to MAX_REPAIR_ROUNDS targeted fixes. */
export async function runAuditAndRepairLoop(params: {
  input: EventInput;
  plan: MastermindPlan;
  initialDraft: Draft;
  today: string;
  feasibility: FeasibilityResult;
  callAgent: AgentCaller;
  pushEvent: PushEventFn;
  timeline: TimelineEvent[];
  initialChanges?: Change[];
  initialNotes?: string[];
  signal?: AbortSignal;
}): Promise<OrchestrationResult> {
  const { input, plan, today, feasibility, callAgent, pushEvent, timeline, signal } = params;
  let draft = params.initialDraft;

  let ruleResult = runCodeChecks(input, plan, draft, today);
  pushEvent(
    "Code Rules",
    ruleResult.hasCritical ? "warning" : "done",
    `${ruleResult.passedCount} of ${ruleResult.totalCount} deterministic checks passed.`,
  );

  const initialCritic = await runCriticStep({
    input,
    plan,
    draft,
    ruleIssues: ruleResult.issues,
    previousAiIssues: [],
    callAgent,
    pushEvent,
    isRecheck: false,
    signal,
  });

  let activeAiIssues = initialCritic.activeAiIssues;
  let criticSucceeded = initialCritic.ok;
  let lastError = initialCritic.error;

  const resolvedIssueIds = new Set<string>();
  const changes: Change[] = [...(params.initialChanges ?? [])];
  const notes: string[] = [...(params.initialNotes ?? [])];
  let repairRounds = 0;
  let combinedIssues: Issue[] = [...ruleResult.issues, ...activeAiIssues];

  while (
    combinedIssues.some((issue) => issue.severity === "critical") &&
    repairRounds < MAX_REPAIR_ROUNDS
  ) {
    const nextRound = repairRounds + 1;
    const repairOutcome = await executeRepairRound({
      round: nextRound,
      input,
      plan,
      draft,
      issues: combinedIssues,
      callAgent,
      pushEvent,
      signal,
    });

    if (!repairOutcome.ok) {
      lastError = repairOutcome.error;
      break;
    }

    repairRounds = nextRound;
    draft = repairOutcome.nextDraft;
    changes.push(...repairOutcome.roundChanges);
    notes.push(...repairOutcome.notes);

    ruleResult = runCodeChecks(input, plan, draft, today);
    pushEvent(
      "Code Rules",
      ruleResult.hasCritical ? "warning" : "done",
      `Re-check: ${ruleResult.passedCount} of ${ruleResult.totalCount} deterministic checks passed.`,
    );

    const recheck = await runCriticStep({
      input,
      plan,
      draft,
      ruleIssues: ruleResult.issues,
      previousAiIssues: activeAiIssues,
      callAgent,
      pushEvent,
      isRecheck: true,
      signal,
    });

    criticSucceeded = recheck.ok;
    if (!recheck.ok) {
      lastError = recheck.error;
      combinedIssues = [...ruleResult.issues, ...activeAiIssues];
      break;
    }

    lastError = undefined;
    for (const id of recheck.newlyResolvedIds) {
      resolvedIssueIds.add(id);
    }
    activeAiIssues = recheck.activeAiIssues;
    combinedIssues = [...ruleResult.issues, ...activeAiIssues];
  }

  const status = determinePlanStatus({
    feasible: true,
    remainingIssues: combinedIssues,
    criticSucceeded,
  });

  pushEvent(
    "System",
    status === "Checks passed" ? "done" : "warning",
    `Finished: ${status} (${ruleResult.passedCount} of ${ruleResult.totalCount} code checks passed).`,
  );

  return {
    input,
    today,
    status,
    feasibility,
    plan,
    draft,
    checks: ruleResult.checks,
    passedCount: ruleResult.passedCount,
    totalCount: ruleResult.totalCount,
    issues: combinedIssues,
    resolvedIssueIds: Array.from(resolvedIssueIds),
    changes,
    repairRounds,
    notes,
    criticSucceeded,
    timeline,
    error: lastError,
  };
}

