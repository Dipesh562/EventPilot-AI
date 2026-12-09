import { z } from "zod";
import {
  DEFAULT_DURATION_HOURS,
  DEFAULT_FOOD_FLOOR_PER_GUEST,
  DEFAULT_START_TIME,
  MAX_BUDGET_INR,
  MAX_COORDINATORS,
  MAX_CRITIC_ISSUES,
  MAX_DURATION_HOURS,
  MAX_EVENT_TYPE_LENGTH,
  MAX_GUEST_COUNT,
  MAX_NOTES_LENGTH,
  MIN_COORDINATORS,
  MIN_DURATION_HOURS,
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
} from "./constants";
import { isValidCalendarDate } from "./date";
import { parseTimeToMinutes } from "./format";

export { addDaysToDate, diffCalendarDays, getTodayInIndia, isValidCalendarDate } from "./date";
export { formatMinutesToTime, parseTimeToMinutes } from "./format";
export { getEventPresets, type EventPreset } from "./presets";

export const BUDGET_CATEGORIES = [
  "food",
  "venue",
  "equipment",
  "decoration",
  "marketing",
  "logistics",
  "other",
  "contingency",
] as const;

export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const PLAN_STATUSES = [
  "Checks passed",
  "Needs your decision",
  "Not feasible as entered",
  "Partially checked",
] as const;

export type PlanStatus = (typeof PLAN_STATUSES)[number];

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Computes default coordinator headcount when omitted (~1 coordinator per 40 guests, clamped 2–12). */
export function getDefaultCoordinatorCount(guestCount: number): number {
  if (!Number.isFinite(guestCount) || guestCount < 1) return 3;
  return Math.max(2, Math.min(12, Math.ceil(guestCount / 40)));
}

/** Resolves valid coordinatorCount or falls back safely for legacy payloads. */
export function getEffectiveCoordinatorCount(
  input: Pick<EventInput, "guestCount"> & { coordinatorCount?: number },
): number {
  if (
    typeof input.coordinatorCount === "number" &&
    Number.isInteger(input.coordinatorCount) &&
    input.coordinatorCount >= MIN_COORDINATORS &&
    input.coordinatorCount <= MAX_COORDINATORS
  ) {
    return input.coordinatorCount;
  }
  return getDefaultCoordinatorCount(input.guestCount);
}

/** Validated event configuration schema shared by client forms, API routes, and orchestrator. */
export const EventInputSchema = z
  .object({
    eventType: z
      .string()
      .trim()
      .min(2, "Event type must be at least 2 characters.")
      .max(MAX_EVENT_TYPE_LENGTH, `Event type must be ${MAX_EVENT_TYPE_LENGTH} characters or fewer.`),
    eventDate: z
      .string()
      .trim()
      .refine(isValidCalendarDate, "Enter a valid date (YYYY-MM-DD)."),
    budget: z
      .number()
      .finite("Budget must be a valid number.")
      .gt(0, "Budget must be greater than ₹0.")
      .max(MAX_BUDGET_INR, "Budget exceeds supported limit."),
    guestCount: z
      .number()
      .int("Guest count must be a whole number.")
      .min(1, "Guest count must be at least 1.")
      .max(MAX_GUEST_COUNT, "Guest count exceeds supported limit."),
    coordinatorCount: z
      .number()
      .int("Coordinator count must be a whole number.")
      .min(MIN_COORDINATORS, `At least ${MIN_COORDINATORS} coordinator is required.`)
      .max(MAX_COORDINATORS, `Coordinator count cannot exceed ${MAX_COORDINATORS}.`)
      .optional(),
    startTime: z
      .string()
      .trim()
      .regex(HH_MM_REGEX, "Start time must use 24-hour HH:MM format.")
      .default(DEFAULT_START_TIME),
    durationHours: z
      .number()
      .finite("Duration must be a valid number.")
      .min(MIN_DURATION_HOURS, `Duration must be at least ${MIN_DURATION_HOURS} hour.`)
      .max(MAX_DURATION_HOURS, `Duration cannot exceed ${MAX_DURATION_HOURS} hours.`)
      .default(DEFAULT_DURATION_HOURS),
    foodFloorPerGuest: z
      .number()
      .finite("Food floor must be a valid number.")
      .min(0, "Minimum food spend cannot be negative.")
      .max(100_000, "Food floor exceeds supported limit.")
      .default(DEFAULT_FOOD_FLOOR_PER_GUEST),
    notes: z
      .string()
      .trim()
      .max(MAX_NOTES_LENGTH, `Notes cannot exceed ${MAX_NOTES_LENGTH} characters.`)
      .default(""),
  })
  .transform((data) => ({
    ...data,
    coordinatorCount: data.coordinatorCount ?? getDefaultCoordinatorCount(data.guestCount),
  }))
  .superRefine((data, ctx) => {
    const startMinutes = parseTimeToMinutes(data.startTime);
    if (startMinutes === null) return;
    const endMinutes = startMinutes + Math.round(data.durationHours * MINUTES_PER_HOUR);
    if (endMinutes > MINUTES_PER_DAY) {
      ctx.addIssue({
        code: "custom",
        path: ["durationHours"],
        message: "Event window cannot cross midnight (start time + duration must end by 24:00).",
      });
    }
  });

export type EventInput = z.infer<typeof EventInputSchema>;

export const RoleSchema = z.object({
  name: z.string().trim().min(1).max(80).describe("Short role title, e.g. Technical lead."),
  headcount: z.number().int().min(1).max(200).describe("Number of people needed for this role."),
});
export type Role = z.infer<typeof RoleSchema>;

export const TaskSchema = z.object({
  id: z.string().trim().min(1).max(20).describe("Unique task ID such as T1, T2."),
  title: z.string().trim().min(2).max(160).describe("Concrete action title."),
  ownerRole: z.string().trim().min(1).max(80).describe("Role name matching one of roles[].name."),
  daysBeforeEvent: z
    .number()
    .int()
    .min(0)
    .max(3650)
    .describe("Integer days before event date when this task is due (0 = event day)."),
  dependsOn: z
    .array(z.string().trim().min(1).max(20))
    .describe("Task IDs that must be completed before or on the same day as this task."),
});
export type Task = z.infer<typeof TaskSchema>;

export const MastermindPlanSchema = z.object({
  roles: z.array(RoleSchema).min(1).max(20),
  tasks: z.array(TaskSchema).min(8).max(14),
  risksToWatch: z.array(z.string().trim().min(2).max(240)).min(1).max(10),
});
export type MastermindPlan = z.infer<typeof MastermindPlanSchema>;

export const ScheduleItemSchema = z.object({
  id: z.string().trim().min(1).max(20).describe("Unique schedule ID such as S1, S2."),
  start: z
    .string()
    .trim()
    .regex(HH_MM_REGEX, "Use 24-hour HH:MM format.")
    .describe("Start time in 24-hour HH:MM format."),
  end: z
    .string()
    .trim()
    .regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, "Use 24-hour HH:MM format (up to 24:00).")
    .describe("End time in 24-hour HH:MM format."),
  activity: z.string().trim().min(2).max(180),
  location: z.string().trim().min(1).max(100),
  ownerRole: z.string().trim().min(1).max(80),
});
export type ScheduleItem = z.infer<typeof ScheduleItemSchema>;

export const BudgetLineSchema = z.object({
  id: z.string().trim().min(1).max(20).describe("Unique budget line ID such as B1, B2."),
  category: z.enum(BUDGET_CATEGORIES),
  item: z.string().trim().min(2).max(140),
  quantity: z.number().finite().nonnegative().max(1_000_000),
  unitCost: z.number().finite().nonnegative().max(MAX_BUDGET_INR),
  rationale: z.string().trim().min(2).max(240),
});
export type BudgetLine = z.infer<typeof BudgetLineSchema>;

export const ChecklistItemSchema = z.object({
  taskId: z.string().trim().min(1).max(20).describe("Mastermind task ID covered by this item."),
  action: z.string().trim().min(2).max(200),
  ownerRole: z.string().trim().min(1).max(80),
  daysBeforeEvent: z.number().int().min(0).max(3650),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const WorkhorseDraftPayloadSchema = z.object({
  schedule: z.array(ScheduleItemSchema).min(1).max(40),
  budget: z.array(BudgetLineSchema).min(1).max(40),
  checklist: z.array(ChecklistItemSchema).min(1).max(40),
});
export type WorkhorseDraftPayload = z.infer<typeof WorkhorseDraftPayloadSchema>;

export const DraftSchema = WorkhorseDraftPayloadSchema.extend({
  version: z.number().int().min(1),
});
export type Draft = z.infer<typeof DraftSchema>;

export const RepairPayloadSchema = WorkhorseDraftPayloadSchema.extend({
  notes: z.array(z.string().trim().min(1).max(280)).max(20),
});
export type RepairPayload = z.infer<typeof RepairPayloadSchema>;

export const IssueSchema = z.object({
  id: z.string().trim().min(1).max(30),
  source: z.enum(["rule", "ai"]),
  severity: z.enum(["critical", "warning"]),
  area: z.string().trim().min(1).max(40),
  evidence: z.string().trim().min(2).max(400),
  fix: z.string().trim().min(2).max(400),
});
export type Issue = z.infer<typeof IssueSchema>;

export const CriticIssueSchema = z.object({
  id: z.string().trim().min(1).max(30).describe("Unique AI issue ID such as A1, A2."),
  severity: z.enum(["critical", "warning"]),
  area: z.string().trim().min(1).max(40).describe("Area such as schedule, safety, crowd flow, permissions, logistics, budget."),
  evidence: z.string().trim().min(2).max(400).describe("Concrete evidence cited directly from the current plan or draft."),
  fix: z.string().trim().min(2).max(400).describe("One specific, actionable fix."),
});

export const CriticOutputSchema = z.object({
  issues: z.array(CriticIssueSchema).max(MAX_CRITIC_ISSUES),
  resolvedIds: z.array(z.string().trim().min(1).max(30)).max(20),
});
export type CriticOutput = z.infer<typeof CriticOutputSchema>;

export const ChangeSchema = z.object({
  id: z.string(),
  round: z.number().int().min(0),
  issueId: z.string(),
  what: z.string(),
  before: z.string(),
  after: z.string(),
  injected: z.boolean().optional(),
});
export type Change = z.infer<typeof ChangeSchema>;

export const FeasibilityResultSchema = z.object({
  feasible: z.boolean(),
  foodTotal: z.number(),
  minContingency: z.number(),
  minRequiredBudget: z.number(),
  maxGuestsAtBudget: z.number().nullable(),
  reason: z.string().optional(),
});
export type FeasibilityResult = z.infer<typeof FeasibilityResultSchema>;

export const AgentStepSchema = z.discriminatedUnion("step", [
  z.object({
    step: z.literal("mastermind"),
    input: EventInputSchema,
  }),
  z.object({
    step: z.literal("workhorse"),
    input: EventInputSchema,
    plan: MastermindPlanSchema,
  }),
  z.object({
    step: z.literal("critic"),
    input: EventInputSchema,
    plan: MastermindPlanSchema,
    draft: DraftSchema,
    ruleIssues: z.array(IssueSchema).max(50),
    previousIssues: z.array(IssueSchema).max(50),
  }),
  z.object({
    step: z.literal("repair"),
    input: EventInputSchema,
    plan: MastermindPlanSchema,
    draft: DraftSchema,
    issues: z.array(IssueSchema).min(1).max(50),
  }),
]);
export type AgentRequest = z.infer<typeof AgentStepSchema>;
