import type {
  AgentRequest,
  Change,
  CriticOutput,
  Draft,
  EventInput,
  FeasibilityResult,
  Issue,
  MastermindPlan,
  PlanStatus,
  RepairPayload,
  WorkhorseDraftPayload,
} from "../schema";
import type { RuleCheckSummary } from "../validators";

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

export type PushEventFn = (
  agent: TimelineEvent["agent"],
  status: TimelineEvent["status"],
  message: string,
) => void;

/** Structured error thrown when an agent API step fails or is aborted. */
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

