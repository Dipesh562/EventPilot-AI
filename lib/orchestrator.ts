import {
  getTodayInIndia,
  type AgentRequest,
  type Change,
  type CriticOutput,
  type Draft,
  type EventInput,
  type FeasibilityResult,
  type Issue,
  type MastermindPlan,
  type PlanStatus,
  type RepairPayload,
  type WorkhorseDraftPayload,
} from "./schema";
import {
  checkFeasibility,
  determinePlanStatus,
  diffDrafts,
  injectScheduleClash,
  runCodeChecks,
  type RuleCheckSummary,
} from "./validators";

export type AgentStepName = AgentRequest["step"];

export type AgentResponseMap = {
  mastermind: MastermindPlan;
  workhorse: WorkhorseDraftPayload;
  critic: CriticOutput;
  repair: RepairPayload;
};

export interface AgentApiResult<K extends AgentStepName> {
  step: K;
  data: AgentResponseMap[K];
}

export type AgentCaller = <K extends AgentStepName>(
  request: Extract<AgentRequest, { step: K }>,
  signal?: AbortSignal,
) => Promise<AgentResponseMap[K]>;

export interface TimelineEvent {
  id: string;
  timestamp: string;
  agent: "System" | "Mastermind" | "Workhorse" | "Code Rules" | "Devil's Advocate";
  status: "running" | "done" | "warning" | "error";
  message: string;
}

export interface StepError {
  step: AgentStepName;
  message: string;
  retryable: boolean;
}

export interface OrchestrationResult {
  input: EventInput;
  today: string;
  status: PlanStatus;
  feasibility: FeasibilityResult;
  plan: MastermindPlan | null;
  draft: Draft | null;
  checks: RuleCheckSummary[];
  passedCount: number;
  totalCount: number;
  issues: Issue[];
  resolvedIssueIds: string[];
  changes: Change[];
  repairRounds: number;
  notes: string[];
  criticSucceeded: boolean;
  timeline: TimelineEvent[];
  error?: StepError;
}

export interface OrchestrateOptions {
  today?: string;
  callAgent?: AgentCaller;
  onEvent?: (event: TimelineEvent) => void;
  signal?: AbortSignal;
}

export class AgentCallError extends Error {
  readonly retryable: boolean;
  readonly statusCode: number;

  constructor(message: string, retryable = true, statusCode = 500) {
    super(message);
    this.name = "AgentCallError";
    this.retryable = retryable;
    this.statusCode = statusCode;
  }
}

export async function defaultHttpAgentCaller<K extends AgentStepName>(
  request: Extract<AgentRequest, { step: K }>,
  signal?: AbortSignal,
): Promise<AgentResponseMap[K]> {
  const response = await fetch("/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    throw new AgentCallError(
      `Server returned an unreadable response (HTTP ${response.status}).`,
      response.status >= 500,
      response.status,
    );
  }

  if (!response.ok) {
    const errObj =
      typeof body === "object" && body !== null
        ? (body as { error?: unknown; retryable?: unknown })
        : {};
    const msg =
      typeof errObj.error === "string" && errObj.error.trim().length > 0
        ? errObj.error
        : `Agent step "${request.step}" failed (HTTP ${response.status}).`;
    const retryable = typeof errObj.retryable === "boolean" ? errObj.retryable : response.status >= 500;
    throw new AgentCallError(msg, retryable, response.status);
  }

  const parsed = body as { data?: AgentResponseMap[K] };
  if (!parsed || typeof parsed !== "object" || !("data" in parsed) || !parsed.data) {
    throw new AgentCallError("Server response did not contain agent data.", true, 502);
  }
  return parsed.data;
}

function toStepError(step: AgentStepName, err: unknown): StepError {
  if (err instanceof AgentCallError) {
    return { step, message: err.message, retryable: err.retryable };
  }
  if (err instanceof Error) {
    return {
      step,
      message: err.name === "AbortError" ? "Request cancelled." : err.message,
      retryable: err.name !== "AbortError",
    };
  }
  return { step, message: "Unexpected network or agent failure.", retryable: true };
}

export function mergeCriticIssues(
  previousAiIssues: ReadonlyArray<Issue>,
  criticOutput: CriticOutput,
): { activeAiIssues: Issue[]; newlyResolvedIds: string[] } {
  const resolvedSet = new Set(criticOutput.resolvedIds.map((id) => id.trim()));
  const newIssuesById = new Map<string, Issue>();

  for (const item of criticOutput.issues) {
    newIssuesById.set(item.id.trim(), {
      id: item.id.trim(),
      source: "ai",
      severity: item.severity,
      area: item.area,
      evidence: item.evidence,
      fix: item.fix,
    });
  }

  const activeAiIssues: Issue[] = [];
  const newlyResolvedIds: string[] = [];

  for (const prev of previousAiIssues) {
    const id = prev.id.trim();
    const updated = newIssuesById.get(id);
    if (updated) {
      activeAiIssues.push(updated);
      newIssuesById.delete(id);
    } else if (resolvedSet.has(id)) {
      newlyResolvedIds.push(id);
    } else {
      // An AI issue is resolved only if the critic lists its ID in resolvedIds.
      activeAiIssues.push(prev);
    }
  }

  for (const remainingNew of newIssuesById.values()) {
    activeAiIssues.push(remainingNew);
  }

  return { activeAiIssues, newlyResolvedIds };
}

const MAX_REPAIR_ROUNDS = 2;

function createTimelineLogger(
  initialEvents: TimelineEvent[] = [],
  onEvent?: (event: TimelineEvent) => void,
) {
  const timeline: TimelineEvent[] = [...initialEvents];
  let eventSeq = initialEvents.length + 1;

  const pushEvent = (
    agent: TimelineEvent["agent"],
    status: TimelineEvent["status"],
    message: string,
  ) => {
    const event: TimelineEvent = {
      id: `E${eventSeq++}`,
      timestamp: new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }),
      agent,
      status,
      message,
    };
    timeline.push(event);
    onEvent?.(event);
  };

  return { timeline, pushEvent };
}

async function runAuditAndRepairLoop(params: {
  input: EventInput;
  plan: MastermindPlan;
  initialDraft: Draft;
  today: string;
  feasibility: FeasibilityResult;
  callAgent: AgentCaller;
  pushEvent: (
    agent: TimelineEvent["agent"],
    status: TimelineEvent["status"],
    message: string,
  ) => void;
  timeline: TimelineEvent[];
  initialChanges?: Change[];
  initialNotes?: string[];
  signal?: AbortSignal;
}): Promise<OrchestrationResult> {
  const { input, plan, today, feasibility, callAgent, pushEvent, timeline, signal } = params;
  let draft = params.initialDraft;

  // Deterministic code checks
  let ruleResult = runCodeChecks(input, plan, draft, today);
  pushEvent(
    "Code Rules",
    ruleResult.hasCritical ? "warning" : "done",
    `${ruleResult.passedCount} of ${ruleResult.totalCount} deterministic checks passed.`,
  );

  let activeAiIssues: Issue[] = [];
  const resolvedIssueIds = new Set<string>();
  let criticSucceeded = false;
  let lastError: StepError | undefined;

  pushEvent(
    "Devil's Advocate",
    "running",
    "Auditing safety, setup buffers, crowd flow, and missing essentials...",
  );
  try {
    const criticOut = await callAgent(
      {
        step: "critic",
        input,
        plan,
        draft,
        ruleIssues: ruleResult.issues,
        previousIssues: [],
      },
      signal,
    );
    criticSucceeded = true;
    const merged = mergeCriticIssues([], criticOut);
    activeAiIssues = merged.activeAiIssues;
    pushEvent(
      "Devil's Advocate",
      activeAiIssues.some((i) => i.severity === "critical") ? "warning" : "done",
      activeAiIssues.length === 0
        ? "No judgement flaws found."
        : `Flagged ${activeAiIssues.length} judgement issue(s).`,
    );
  } catch (err) {
    lastError = toStepError("critic", err);
    criticSucceeded = false;
    pushEvent(
      "Devil's Advocate",
      "error",
      `AI review failed (${lastError.message}). Keeping deterministic rule results.`,
    );
  }

  // Repair loop (max 2 rounds)
  const changes: Change[] = [...(params.initialChanges ?? [])];
  const notes: string[] = [...(params.initialNotes ?? [])];
  let repairRounds = 0;
  let combinedIssues: Issue[] = [...ruleResult.issues, ...activeAiIssues];

  while (
    combinedIssues.some((issue) => issue.severity === "critical") &&
    repairRounds < MAX_REPAIR_ROUNDS
  ) {
    const nextRound = repairRounds + 1;
    const criticalCount = combinedIssues.filter((i) => i.severity === "critical").length;
    pushEvent(
      "Workhorse",
      "running",
      `Repair round ${nextRound} of ${MAX_REPAIR_ROUNDS}: addressing ${criticalCount} critical issue(s)...`,
    );

    let repairOut: RepairPayload;
    try {
      repairOut = await callAgent(
        {
          step: "repair",
          input,
          plan,
          draft,
          issues: combinedIssues,
        },
        signal,
      );
    } catch (err) {
      lastError = toStepError("repair", err);
      pushEvent(
        "Workhorse",
        "error",
        `Repair round ${nextRound} failed (${lastError.message}). Keeping Draft v${draft.version}.`,
      );
      break;
    }

    repairRounds = nextRound;
    const nextDraft: Draft = {
      version: draft.version + 1,
      schedule: repairOut.schedule,
      budget: repairOut.budget,
      checklist: repairOut.checklist,
    };

    const roundChanges = diffDrafts(draft, nextDraft, repairRounds, combinedIssues);
    changes.push(...roundChanges);
    notes.push(...repairOut.notes);
    draft = nextDraft;

    pushEvent(
      "Workhorse",
      "done",
      `Draft v${draft.version} produced with ${roundChanges.length} logged change(s).`,
    );

    // Re-run all code checks
    ruleResult = runCodeChecks(input, plan, draft, today);
    pushEvent(
      "Code Rules",
      ruleResult.hasCritical ? "warning" : "done",
      `Re-check: ${ruleResult.passedCount} of ${ruleResult.totalCount} deterministic checks passed.`,
    );

    // Re-run Devil's Advocate with previous AI issues
    pushEvent(
      "Devil's Advocate",
      "running",
      `Re-auditing Draft v${draft.version} against prior findings...`,
    );
    try {
      const criticOut = await callAgent(
        {
          step: "critic",
          input,
          plan,
          draft,
          ruleIssues: ruleResult.issues,
          previousIssues: activeAiIssues,
        },
        signal,
      );
      criticSucceeded = true;
      lastError = undefined;
      const merged = mergeCriticIssues(activeAiIssues, criticOut);
      for (const id of merged.newlyResolvedIds) {
        resolvedIssueIds.add(id);
      }
      activeAiIssues = merged.activeAiIssues;
      pushEvent(
        "Devil's Advocate",
        activeAiIssues.some((i) => i.severity === "critical") ? "warning" : "done",
        activeAiIssues.length === 0
          ? "All AI judgement checks cleared."
          : `${activeAiIssues.length} judgement issue(s) remain open.`,
      );
    } catch (err) {
      criticSucceeded = false;
      lastError = toStepError("critic", err);
      pushEvent(
        "Devil's Advocate",
        "error",
        `Re-audit failed (${lastError.message}). Keeping Draft v${draft.version}.`,
      );
      combinedIssues = [...ruleResult.issues, ...activeAiIssues];
      break;
    }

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

export async function orchestratePlan(
  input: EventInput,
  options: OrchestrateOptions = {},
): Promise<OrchestrationResult> {
  const today = options.today ?? getTodayInIndia();
  const callAgent = options.callAgent ?? defaultHttpAgentCaller;
  const { timeline, pushEvent } = createTimelineLogger([], options.onEvent);

  // 1. Deterministic feasibility gate (no AI call if infeasible)
  const feasibility = checkFeasibility(input);
  if (!feasibility.feasible) {
    pushEvent(
      "System",
      "error",
      feasibility.reason ?? "Budget cannot cover food floor and 5% contingency.",
    );
    return {
      input,
      today,
      status: "Not feasible as entered",
      feasibility,
      plan: null,
      draft: null,
      checks: [],
      passedCount: 0,
      totalCount: 0,
      issues: [],
      resolvedIssueIds: [],
      changes: [],
      repairRounds: 0,
      notes: [],
      criticSucceeded: false,
      timeline,
    };
  }

  pushEvent(
    "System",
    "done",
    `Feasibility passed (minimum budget check cleared; ${input.guestCount} guests).`,
  );

  // 2. Mastermind
  pushEvent("Mastermind", "running", "Breaking event into roles, 8–14 tasks, and dependencies...");
  let plan: MastermindPlan;
  try {
    plan = await callAgent({ step: "mastermind", input }, options.signal);
  } catch (err) {
    const error = toStepError("mastermind", err);
    pushEvent("Mastermind", "error", error.message);
    return {
      input,
      today,
      status: "Needs your decision",
      feasibility,
      plan: null,
      draft: null,
      checks: [],
      passedCount: 0,
      totalCount: 0,
      issues: [],
      resolvedIssueIds: [],
      changes: [],
      repairRounds: 0,
      notes: [],
      criticSucceeded: false,
      timeline,
      error,
    };
  }
  pushEvent(
    "Mastermind",
    "done",
    `Created ${plan.tasks.length} tasks across ${plan.roles.length} roles.`,
  );

  // 3. Workhorse initial draft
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
  } catch (err) {
    const error = toStepError("workhorse", err);
    pushEvent("Workhorse", "error", error.message);
    return {
      input,
      today,
      status: "Needs your decision",
      feasibility,
      plan,
      draft: null,
      checks: [],
      passedCount: 0,
      totalCount: 0,
      issues: [],
      resolvedIssueIds: [],
      changes: [],
      repairRounds: 0,
      notes: [],
      criticSucceeded: false,
      timeline,
      error,
    };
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
 * Phase 7 stress tests ("+50 guests" or "Budget -20%"):
 * Reruns feasibility first, then reruns checks, critic, and repair on the
 * existing plan and draft WITHOUT calling Mastermind.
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
    return {
      input: nextInput,
      today,
      status: "Not feasible as entered",
      feasibility,
      plan: previousResult.plan,
      draft: null,
      checks: [],
      passedCount: 0,
      totalCount: 0,
      issues: [],
      resolvedIssueIds: [],
      changes: [],
      repairRounds: 0,
      notes: [],
      criticSucceeded: false,
      timeline,
    };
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
 * Phase 7 "Inject a clash":
 * Deliberately overlaps two schedule items in the same location in code,
 * labels it "Injected for testing" in both timeline and ledger, then runs audit and repair
 * without calling Mastermind.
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
