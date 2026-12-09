import { z } from "zod";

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
const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function parseTimeToMinutes(time: string): number | null {
  const match = HH_MM_REGEX.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!YYYY_MM_DD_REGEX.test(dateStr)) return false;
  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in India Standard Time (Asia/Kolkata).
 */
export function getTodayInIndia(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

export function addDaysToDate(dateStr: string, days: number): string {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  dt.setUTCDate(dt.getUTCDate() + days);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function diffCalendarDays(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split("-").map(Number);
  const [y2, m2, d2] = toDate.split("-").map(Number);
  const utc1 = Date.UTC(y1 ?? 0, (m1 ?? 1) - 1, d1 ?? 1);
  const utc2 = Date.UTC(y2 ?? 0, (m2 ?? 1) - 1, d2 ?? 1);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

export function getDefaultCoordinatorCount(guestCount: number): number {
  if (!Number.isFinite(guestCount) || guestCount < 1) return 3;
  return Math.max(2, Math.min(12, Math.ceil(guestCount / 40)));
}

export function getEffectiveCoordinatorCount(
  input: Pick<EventInput, "guestCount"> & { coordinatorCount?: number },
): number {
  if (
    typeof input.coordinatorCount === "number" &&
    Number.isInteger(input.coordinatorCount) &&
    input.coordinatorCount >= 1 &&
    input.coordinatorCount <= 50
  ) {
    return input.coordinatorCount;
  }
  return getDefaultCoordinatorCount(input.guestCount);
}

export const EventInputSchema = z
  .object({
    eventType: z
      .string()
      .trim()
      .min(2, "Event type must be at least 2 characters.")
      .max(100, "Event type must be 100 characters or fewer."),
    eventDate: z
      .string()
      .trim()
      .refine(isValidCalendarDate, "Enter a valid date (YYYY-MM-DD)."),
    budget: z
      .number()
      .finite("Budget must be a valid number.")
      .gt(0, "Budget must be greater than ₹0.")
      .max(100_000_000, "Budget exceeds supported limit."),
    guestCount: z
      .number()
      .int("Guest count must be a whole number.")
      .min(1, "Guest count must be at least 1.")
      .max(100_000, "Guest count exceeds supported limit."),
    coordinatorCount: z
      .number()
      .int("Coordinator count must be a whole number.")
      .min(1, "At least 1 coordinator is required.")
      .max(50, "Coordinator count cannot exceed 50.")
      .optional(),
    startTime: z
      .string()
      .trim()
      .regex(HH_MM_REGEX, "Start time must use 24-hour HH:MM format.")
      .default("10:00"),
    durationHours: z
      .number()
      .finite("Duration must be a valid number.")
      .min(1, "Duration must be at least 1 hour.")
      .max(18, "Duration cannot exceed 18 hours.")
      .default(6),
    foodFloorPerGuest: z
      .number()
      .finite("Food floor must be a valid number.")
      .min(0, "Minimum food spend cannot be negative.")
      .max(100_000, "Food floor exceeds supported limit.")
      .default(80),
    notes: z
      .string()
      .trim()
      .max(500, "Notes cannot exceed 500 characters.")
      .default(""),
  })
  .transform((data) => ({
    ...data,
    coordinatorCount: data.coordinatorCount ?? getDefaultCoordinatorCount(data.guestCount),
  }))
  .superRefine((data, ctx) => {
    const startMinutes = parseTimeToMinutes(data.startTime);
    if (startMinutes !== null) {
      const endMinutes = startMinutes + Math.round(data.durationHours * 60);
      if (endMinutes > 24 * 60) {
        ctx.addIssue({
          code: "custom",
          path: ["durationHours"],
          message:
            "Event window cannot cross midnight (start time + duration must end by 24:00).",
        });
      }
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
  unitCost: z.number().finite().nonnegative().max(100_000_000),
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
  issues: z.array(CriticIssueSchema).max(6),
  resolvedIds: z.array(z.string().trim().min(1).max(30)).max(20),
});
export type CriticOutput = z.infer<typeof CriticOutputSchema>;

export interface Change {
  id: string;
  round: number;
  issueId: string;
  what: string;
  before: string;
  after: string;
  injected?: boolean;
}

export interface FeasibilityResult {
  feasible: boolean;
  foodTotal: number;
  minContingency: number;
  minRequiredBudget: number;
  maxGuestsAtBudget: number | null;
  reason?: string;
}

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

export interface EventPreset {
  id: string;
  label: string;
  summary: string;
  buildInput: (today?: string) => EventInput;
}

export function getEventPresets(today: string = getTodayInIndia()): EventPreset[] {
  return [
    {
      id: "techfest",
      label: "TechFest",
      summary: "300 guests · ₹50,000 · 8 coordinators",
      buildInput: (baseToday = today) => ({
        eventType: "College TechFest",
        eventDate: addDaysToDate(baseToday, 14),
        budget: 50000,
        guestCount: 300,
        coordinatorCount: 8,
        startTime: "10:00",
        durationHours: 6,
        foodFloorPerGuest: 80,
        notes: "Includes keynote, coding contest, and demo stalls in two seminar halls.",
      }),
    },
    {
      id: "workshop",
      label: "Workshop",
      summary: "80 guests · ₹15,000 · 3 coordinators",
      buildInput: (baseToday = today) => ({
        eventType: "Hands-on Design & AI Workshop",
        eventDate: addDaysToDate(baseToday, 10),
        budget: 15000,
        guestCount: 80,
        coordinatorCount: 3,
        startTime: "10:00",
        durationHours: 6,
        foodFloorPerGuest: 80,
        notes: "Single auditorium with projector, Wi-Fi backup, tea breaks, and certificates.",
      }),
    },
    {
      id: "birthday",
      label: "Birthday",
      summary: "50 guests · ₹25,000 · 2 coordinators",
      buildInput: (baseToday = today) => ({
        eventType: "Family Birthday Party",
        eventDate: addDaysToDate(baseToday, 7),
        budget: 25000,
        guestCount: 50,
        coordinatorCount: 2,
        startTime: "17:00",
        durationHours: 4,
        foodFloorPerGuest: 80,
        notes: "Family-friendly evening celebration with cake cutting, music, and games.",
      }),
    },
    {
      id: "tight-budget",
      label: "Tight budget",
      summary: "300 guests · ₹15,000 · 8 coordinators",
      buildInput: (baseToday = today) => ({
        eventType: "College TechFest",
        eventDate: addDaysToDate(baseToday, 14),
        budget: 15000,
        guestCount: 300,
        coordinatorCount: 8,
        startTime: "10:00",
        durationHours: 6,
        foodFloorPerGuest: 80,
        notes: "High turnout expected with strict ₹15,000 cap.",
      }),
    },
  ];
}

