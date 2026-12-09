import { z } from "zod";
import { isPlainRecord } from "../format";
import {
  CriticOutputSchema,
  MastermindPlanSchema,
  RepairPayloadSchema,
  WorkhorseDraftPayloadSchema,
  type AgentRequest,
  type CriticOutput,
  type EventInput,
  type FeasibilityResult,
  type Issue,
  type MastermindPlan,
  type PlanStatus,
} from "../schema";
import {
  AgentCallError,
  type AgentResponseMap,
  type AgentStepName,
  type OrchestrationResult,
  type PushEventFn,
  type StepError,
  type TimelineEvent,
} from "./types";

const STEP_RESPONSE_SCHEMAS: { [K in AgentStepName]: z.ZodType<AgentResponseMap[K]> } = {
  mastermind: MastermindPlanSchema,
  workhorse: WorkhorseDraftPayloadSchema,
  critic: CriticOutputSchema,
  repair: RepairPayloadSchema,
};

/** Default HTTP caller invoking the server-side `/api/agent` endpoint. */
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
    const errRecord = isPlainRecord(body) ? body : {};
    const rawMsg = errRecord.error;
    const msg =
      typeof rawMsg === "string" && rawMsg.trim().length > 0
        ? rawMsg
        : `Agent step "${request.step}" failed (HTTP ${response.status}).`;
    const retryable =
      typeof errRecord.retryable === "boolean" ? errRecord.retryable : response.status >= 500;
    throw new AgentCallError(msg, retryable, response.status);
  }

  if (!isPlainRecord(body) || !("data" in body) || !body.data) {
    throw new AgentCallError("Server response did not contain agent data.", true, 502);
  }

  const parsedData = STEP_RESPONSE_SCHEMAS[request.step].safeParse(body.data);
  if (!parsedData.success) {
    throw new AgentCallError("Server returned unexpected agent payload format.", true, 502);
  }
  return parsedData.data;
}

/** Converts an unknown thrown step exception into a UI-safe StepError record. */
export function toStepError(step: AgentStepName, err: unknown): StepError {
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

/** Merges updated Devil's Advocate issues and tracks AI issues explicitly resolved by ID. */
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
      activeAiIssues.push(prev);
    }
  }

  for (const remainingNew of newIssuesById.values()) {
    activeAiIssues.push(remainingNew);
  }

  return { activeAiIssues, newlyResolvedIds };
}

/** Creates an isolated timeline accumulator notifying listeners on each orchestration milestone. */
export function createTimelineLogger(
  initialEvents: TimelineEvent[] = [],
  onEvent?: (event: TimelineEvent) => void,
): { timeline: TimelineEvent[]; pushEvent: PushEventFn } {
  const timeline: TimelineEvent[] = [...initialEvents];
  let eventSeq = initialEvents.length + 1;

  const pushEvent: PushEventFn = (agent, status, message) => {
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

/** Builds a safe terminal OrchestrationResult when pre-flight feasibility or an early step halts. */
export function buildStoppedResult(params: {
  input: EventInput;
  today: string;
  status: PlanStatus;
  feasibility: FeasibilityResult;
  plan: MastermindPlan | null;
  timeline: TimelineEvent[];
  error?: StepError;
}): OrchestrationResult {
  return {
    input: params.input,
    today: params.today,
    status: params.status,
    feasibility: params.feasibility,
    plan: params.plan,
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
    timeline: params.timeline,
    error: params.error,
  };
}

