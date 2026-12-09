import { describe, expect, it } from "vitest";
import type {
  AgentRequest,
  EventInput,
  MastermindPlan,
  RepairPayload,
  WorkhorseDraftPayload,
} from "./schema";
import { formatPlanAsMarkdown } from "./export";
import {
  AgentCallError,
  injectClashAndRepair,
  orchestratePlan,
  stressTestPlan,
  type AgentCaller,
  type AgentResponseMap,
  type AgentStepName,
} from "./orchestrator";

const TODAY = "2026-12-09";

function createFakeCaller(
  handler: (req: AgentRequest) => Promise<AgentResponseMap[AgentStepName]> | AgentResponseMap[AgentStepName],
): AgentCaller {
  return (async (req) => handler(req)) as AgentCaller;
}

function makeInput(overrides: Partial<EventInput> = {}): EventInput {
  return {
    eventType: "College TechFest",
    eventDate: "2026-12-23",
    budget: 50000,
    guestCount: 300,
    coordinatorCount: 8,
    startTime: "10:00",
    durationHours: 6,
    foodFloorPerGuest: 80,
    notes: "",
    ...overrides,
  };
}

function makePlan(): MastermindPlan {
  return {
    roles: [
      { name: "Event Lead", headcount: 1 },
      { name: "Tech Lead", headcount: 2 },
    ],
    tasks: [
      { id: "T1", title: "Book venue", ownerRole: "Event Lead", daysBeforeEvent: 10, dependsOn: [] },
      { id: "T2", title: "Book AV", ownerRole: "Tech Lead", daysBeforeEvent: 9, dependsOn: ["T1"] },
      { id: "T3", title: "Confirm catering", ownerRole: "Event Lead", daysBeforeEvent: 7, dependsOn: ["T1"] },
      { id: "T4", title: "Print badges", ownerRole: "Event Lead", daysBeforeEvent: 5, dependsOn: ["T1"] },
      { id: "T5", title: "Open registration", ownerRole: "Tech Lead", daysBeforeEvent: 5, dependsOn: ["T1"] },
      { id: "T6", title: "Test projector", ownerRole: "Tech Lead", daysBeforeEvent: 2, dependsOn: ["T2"] },
      { id: "T7", title: "Confirm headcount", ownerRole: "Event Lead", daysBeforeEvent: 2, dependsOn: ["T3", "T5"] },
      { id: "T8", title: "Sound check", ownerRole: "Tech Lead", daysBeforeEvent: 0, dependsOn: ["T6"] },
    ],
    risksToWatch: ["AV delay"],
  };
}

function makeValidPayload(): WorkhorseDraftPayload {
  return {
    schedule: [
      { id: "S1", start: "10:00", end: "11:00", activity: "Sound check & registration", location: "Main Hall", ownerRole: "Tech Lead" },
      { id: "S2", start: "11:00", end: "16:00", activity: "Keynote & tracks", location: "Main Hall", ownerRole: "Event Lead" },
    ],
    budget: [
      { id: "B1", category: "food", item: "Snacks & lunch", quantity: 300, unitCost: 90, rationale: "Food floor" },
      { id: "B2", category: "equipment", item: "AV setup", quantity: 1, unitCost: 12000, rationale: "Hall AV" },
      { id: "B3", category: "contingency", item: "Reserve", quantity: 1, unitCost: 3000, rationale: "6% reserve" },
    ],
    checklist: makePlan().tasks.map((t) => ({
      taskId: t.id,
      action: t.title,
      ownerRole: t.ownerRole,
      daysBeforeEvent: t.daysBeforeEvent,
    })),
  };
}

describe("orchestratePlan", () => {
  it("short-circuits infeasible inputs with zero AI calls", async () => {
    let calls = 0;
    const caller = createFakeCaller(() => {
      calls++;
      throw new Error("Should not call AI");
    });

    const result = await orchestratePlan(
      makeInput({ budget: 15000, guestCount: 300, foodFloorPerGuest: 80 }),
      { today: TODAY, callAgent: caller },
    );

    expect(calls).toBe(0);
    expect(result.status).toBe("Not feasible as entered");
    expect(result.feasibility.minRequiredBudget).toBe(25264);
    expect(result.feasibility.maxGuestsAtBudget).toBe(178);
    expect(result.draft).toBeNull();
  });

  it("handles a clean pass in 3 AI calls with zero repairs", async () => {
    const calledSteps: string[] = [];
    const caller = createFakeCaller((req) => {
      calledSteps.push(req.step);
      if (req.step === "mastermind") return makePlan();
      if (req.step === "workhorse") return makeValidPayload();
      if (req.step === "critic") return { issues: [], resolvedIds: [] };
      throw new Error(`Unexpected step ${req.step}`);
    });

    const result = await orchestratePlan(makeInput(), { today: TODAY, callAgent: caller });
    expect(calledSteps).toEqual(["mastermind", "workhorse", "critic"]);
    expect(result.status).toBe("Checks passed");
    expect(result.passedCount).toBe(14);
    expect(result.repairRounds).toBe(0);
    expect(result.changes).toHaveLength(0);
    expect(result.criticSucceeded).toBe(true);
  });

  it("repairs a critical issue in one round and records exact ledger diffs", async () => {
    const initial = makeValidPayload();
    const secondBudget = initial.budget[1];
    if (secondBudget) {
      initial.budget[1] = { ...secondBudget, unitCost: 28000 };
    }

    let criticCalls = 0;
    const caller = createFakeCaller((req) => {
      if (req.step === "mastermind") return makePlan();
      if (req.step === "workhorse") return initial;
      if (req.step === "critic") {
        criticCalls++;
        if (criticCalls === 1) {
          return {
            issues: [
              {
                id: "A1",
                severity: "critical",
                area: "schedule",
                evidence: "No transition buffer before S2",
                fix: "Start S2 at 11:15",
              },
            ],
            resolvedIds: [],
          };
        }
        return { issues: [], resolvedIds: ["A1"] };
      }
      if (req.step === "repair") {
        const repaired = makeValidPayload();
        const secondSched = repaired.schedule[1];
        if (secondSched) {
          repaired.schedule[1] = { ...secondSched, start: "11:15" };
        }
        return { ...repaired, notes: ["Reduced AV cost and added 15m buffer"] };
      }
      throw new Error("Unexpected step");
    });

    const result = await orchestratePlan(makeInput(), { today: TODAY, callAgent: caller });
    expect(result.status).toBe("Checks passed");
    expect(result.repairRounds).toBe(1);
    expect(result.draft?.version).toBe(2);
    expect(result.changes.length).toBeGreaterThanOrEqual(2);
    expect(result.resolvedIssueIds).toContain("A1");
    expect(result.passedCount).toBe(14);
  });

  it("stops after 2 repair rounds and marks Needs your decision when critical issues remain", async () => {
    const broken = makeValidPayload();
    const secondBudget = broken.budget[1];
    if (secondBudget) {
      broken.budget[1] = { ...secondBudget, unitCost: 35000 };
    }

    let repairCalls = 0;
    const caller = createFakeCaller((req) => {
      if (req.step === "mastermind") return makePlan();
      if (req.step === "workhorse") return broken;
      if (req.step === "critic") return { issues: [], resolvedIds: [] };
      if (req.step === "repair") {
        repairCalls++;
        return { ...broken, notes: ["Could not cut AV further"] };
      }
      throw new Error("Unexpected step");
    });

    const result = await orchestratePlan(makeInput(), { today: TODAY, callAgent: caller });
    expect(repairCalls).toBe(2);
    expect(result.repairRounds).toBe(2);
    expect(result.status).toBe("Needs your decision");
    expect(result.issues.some((i) => i.id === "V1" && i.severity === "critical")).toBe(true);
  });

  it("marks status Partially checked and keeps valid draft when critic fails", async () => {
    const caller = createFakeCaller((req) => {
      if (req.step === "mastermind") return makePlan();
      if (req.step === "workhorse") return makeValidPayload();
      if (req.step === "critic") {
        throw new AgentCallError("Gemini quota temporarily unavailable.", true, 503);
      }
      throw new Error("Unexpected step");
    });

    const result = await orchestratePlan(makeInput(), { today: TODAY, callAgent: caller });
    expect(result.status).toBe("Partially checked");
    expect(result.criticSucceeded).toBe(false);
    expect(result.draft?.version).toBe(1);
    expect(result.passedCount).toBe(14);
    expect(result.error?.step).toBe("critic");
    expect(result.error?.retryable).toBe(true);
  });
});

describe("Phase 7 stress tests, clash injection, and Markdown export", () => {
  it("stressTestPlan (+50 guests) skips Mastermind and triggers V3 repair", async () => {
    const baseCaller = createFakeCaller((req) => {
      if (req.step === "mastermind") return makePlan();
      if (req.step === "workhorse") return makeValidPayload();
      return { issues: [], resolvedIds: [] };
    });
    const baseResult = await orchestratePlan(makeInput(), { today: TODAY, callAgent: baseCaller });

    const stressSteps: string[] = [];
    const stressCaller = createFakeCaller((req) => {
      stressSteps.push(req.step);
      if (req.step === "mastermind") {
        throw new Error("Mastermind must not be called during stress test");
      }
      if (req.step === "critic") return { issues: [], resolvedIds: [] };
      if (req.step === "repair") {
        const next = makeValidPayload();
        const b0 = next.budget[0];
        const b1 = next.budget[1];
        if (b0) next.budget[0] = { ...b0, quantity: 350, unitCost: 85 };
        if (b1) next.budget[1] = { ...b1, unitCost: 10000 };
        return { ...next, notes: ["Increased food quantity to 350 and trimmed AV"] };
      }
      throw new Error(`Unexpected step ${req.step}`);
    });

    const stressed = await stressTestPlan({
      previousResult: baseResult,
      nextInput: { ...baseResult.input, guestCount: 350 },
      label: "+50 guests",
      options: { today: TODAY, callAgent: stressCaller },
    });

    expect(stressSteps).not.toContain("mastermind");
    expect(stressSteps).toEqual(["critic", "repair", "critic"]);
    expect(stressed.status).toBe("Checks passed");
    expect(stressed.passedCount).toBe(14);
  });

  it("stressTestPlan (Budget -20%) stops with 0 AI calls if budget becomes infeasible", async () => {
    const borderline = makeInput({ budget: 26000 });
    const validFor26k = makeValidPayload();
    validFor26k.budget = [
      { id: "B1", category: "food", item: "Snacks", quantity: 300, unitCost: 80, rationale: "Floor" },
      { id: "B3", category: "contingency", item: "Reserve", quantity: 1, unitCost: 1300, rationale: "5%" },
    ];
    const baseResult = await orchestratePlan(borderline, {
      today: TODAY,
      callAgent: createFakeCaller((req) => {
        if (req.step === "mastermind") return makePlan();
        if (req.step === "workhorse") return validFor26k;
        return { issues: [], resolvedIds: [] };
      }),
    });

    let aiCalls = 0;
    const stressed = await stressTestPlan({
      previousResult: baseResult,
      nextInput: { ...baseResult.input, budget: Math.round(baseResult.input.budget * 0.8) },
      label: "Budget -20%",
      options: {
        today: TODAY,
        callAgent: createFakeCaller(() => {
          aiCalls++;
          throw new Error("Should not call AI");
        }),
      },
    });

    expect(aiCalls).toBe(0);
    expect(stressed.status).toBe("Not feasible as entered");
  });

  it("injectClashAndRepair injects a labeled fault, catches V5, and repairs without Mastermind", async () => {
    const baseResult = await orchestratePlan(makeInput(), {
      today: TODAY,
      callAgent: createFakeCaller((req) => {
        if (req.step === "mastermind") return makePlan();
        if (req.step === "workhorse") return makeValidPayload();
        return { issues: [], resolvedIds: [] };
      }),
    });

    const steps: string[] = [];
    let criticCallCount = 0;
    const clashCaller = createFakeCaller((req) => {
      steps.push(req.step);
      if (req.step === "mastermind") throw new Error("Mastermind must not run");
      if (req.step === "critic") {
        criticCallCount++;
        if (criticCallCount === 1) {
          const v5 = req.ruleIssues.find((i) => i.id === "V5");
          expect(v5).toBeDefined();
          expect(v5?.severity).toBe("critical");
        }
        return { issues: [], resolvedIds: [] };
      }
      if (req.step === "repair") {
        return { ...makeValidPayload(), notes: ["Restored S2 non-overlapping slot"] };
      }
      throw new Error(`Unexpected step ${req.step}`);
    });

    const repaired = await injectClashAndRepair({
      previousResult: baseResult,
      options: { today: TODAY, callAgent: clashCaller },
    });

    expect(steps).toEqual(["critic", "repair", "critic"]);
    expect(repaired.status).toBe("Checks passed");
    expect(repaired.timeline.some((e) => e.message.includes("Injected for testing"))).toBe(true);
    expect(
      repaired.changes.some((c) => c.injected === true && c.issueId === "Injected for testing"),
    ).toBe(true);

    const md = formatPlanAsMarkdown(repaired);
    expect(md).toContain("EventPilot AI Run Sheet");
    expect(md).toContain("Coordinators:");
    expect(md).toContain("Team Responsibilities Summary");
    expect(md).toContain("Injected for testing");
    expect(md).toContain("AI Estimates, Not Vendor Quotes");
  });

  it("passes coordinatorCount through orchestrator and repairs a headcount violation", async () => {
    let seenCoordInput: number | undefined;
    const singleCoordPlan: MastermindPlan = {
      ...makePlan(),
      roles: [{ name: "Event Lead", headcount: 1 }],
      tasks: makePlan().tasks.map((t) => ({ ...t, ownerRole: "Event Lead" })),
    };
    const overStaffedDraft = makeValidPayload();

    const caller = createFakeCaller((req) => {
      seenCoordInput = req.input.coordinatorCount;
      if (req.step === "mastermind") return singleCoordPlan;
      if (req.step === "workhorse") return overStaffedDraft;
      if (req.step === "critic") return { issues: [], resolvedIds: [] };
      if (req.step === "repair") {
        expect(req.issues.some((i) => i.id === "V11")).toBe(true);
        const fixed: RepairPayload = {
          schedule: overStaffedDraft.schedule.map((s) => ({ ...s, ownerRole: "Event Lead" })),
          budget: overStaffedDraft.budget,
          checklist: overStaffedDraft.checklist.map((c) => ({ ...c, ownerRole: "Event Lead" })),
          notes: ["Consolidated all ownership to Event Lead for 1 coordinator"],
        };
        return fixed;
      }
      throw new Error("Unexpected step");
    });

    const result = await orchestratePlan(
      makeInput({ guestCount: 40, coordinatorCount: 1 }),
      { today: TODAY, callAgent: caller },
    );
    expect(seenCoordInput).toBe(1);
    expect(result.repairRounds).toBe(1);
    expect(result.status).toBe("Checks passed");
    expect(result.passedCount).toBe(14);
  });
});
