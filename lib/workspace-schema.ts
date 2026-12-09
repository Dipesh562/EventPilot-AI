import { z } from "zod";
import {
  ChangeSchema,
  DraftSchema,
  EventInputSchema,
  FeasibilityResultSchema,
  IssueSchema,
  MastermindPlanSchema,
  PLAN_STATUSES,
} from "./schema";

export const RuleCheckSummarySchema = z.object({
  id: z.string(),
  label: z.string(),
  severity: z.enum(["critical", "warning"]),
  passed: z.boolean(),
  detail: z.string(),
});

export const TimelineEventSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  agent: z.enum(["System", "Mastermind", "Workhorse", "Code Rules", "Devil's Advocate"]),
  status: z.enum(["running", "done", "warning", "error"]),
  message: z.string(),
});

export const StepErrorSchema = z.object({
  step: z.enum(["mastermind", "workhorse", "critic", "repair"]),
  message: z.string(),
  retryable: z.boolean(),
});

/** Runtime schema for validating workspace state restored from browser localStorage. */
export const PersistedWorkspaceSchema = z.object({
  input: EventInputSchema,
  result: z
    .object({
      input: EventInputSchema,
      today: z.string(),
      status: z.enum(PLAN_STATUSES),
      feasibility: FeasibilityResultSchema,
      plan: MastermindPlanSchema.nullable(),
      draft: DraftSchema.nullable(),
      checks: z.array(RuleCheckSummarySchema),
      passedCount: z.number().int().min(0),
      totalCount: z.number().int().min(0),
      issues: z.array(IssueSchema),
      resolvedIssueIds: z.array(z.string()),
      changes: z.array(ChangeSchema),
      repairRounds: z.number().int().min(0),
      notes: z.array(z.string()),
      criticSucceeded: z.boolean(),
      timeline: z.array(TimelineEventSchema),
      error: StepErrorSchema.optional(),
    })
    .nullable(),
  completedTaskIds: z.array(z.string()).default([]),
  acknowledgedIssueIds: z.array(z.string()).default([]),
});

