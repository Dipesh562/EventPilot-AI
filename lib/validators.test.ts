import { describe, expect, it } from "vitest";
import type { Draft, EventInput, Issue, MastermindPlan } from "./schema";
import {
  checkFeasibility,
  determinePlanStatus,
  diffDrafts,
  runCodeChecks,
} from "./validators";

const TODAY = "2026-12-09";

function makeBaseInput(overrides: Partial<EventInput> = {}): EventInput {
  return {
    eventType: "College TechFest",
    eventDate: "2026-12-23",
    budget: 50000,
    guestCount: 300,
    coordinatorCount: 8,
    startTime: "10:00",
    durationHours: 6,
    foodFloorPerGuest: 80,
    notes: "Keynote and coding contest",
    ...overrides,
  };
}

function makeBasePlan(): MastermindPlan {
  return {
    roles: [
      { name: "Event Lead", headcount: 1 },
      { name: "Technical Lead", headcount: 2 },
      { name: "Hospitality Lead", headcount: 3 },
      { name: "Logistics Lead", headcount: 2 },
    ],
    tasks: [
      { id: "T1", title: "Book main auditorium", ownerRole: "Event Lead", daysBeforeEvent: 12, dependsOn: [] },
      { id: "T2", title: "Confirm AV and sound vendor", ownerRole: "Technical Lead", daysBeforeEvent: 10, dependsOn: ["T1"] },
      { id: "T3", title: "Finalize snacks & tea menu", ownerRole: "Hospitality Lead", daysBeforeEvent: 8, dependsOn: [] },
      { id: "T4", title: "Order badges and signage", ownerRole: "Logistics Lead", daysBeforeEvent: 6, dependsOn: ["T1"] },
      { id: "T5", title: "Publish schedule & registration", ownerRole: "Event Lead", daysBeforeEvent: 5, dependsOn: ["T1"] },
      { id: "T6", title: "Test Wi-Fi and power strips", ownerRole: "Technical Lead", daysBeforeEvent: 2, dependsOn: ["T2"] },
      { id: "T7", title: "Confirm food headcount", ownerRole: "Hospitality Lead", daysBeforeEvent: 2, dependsOn: ["T3", "T5"] },
      { id: "T8", title: "Stage setup and sound check", ownerRole: "Technical Lead", daysBeforeEvent: 0, dependsOn: ["T6"] },
    ],
    risksToWatch: ["Late AV setup delaying keynote"],
  };
}

function makeBaseDraft(overrides: Partial<Draft> = {}): Draft {
  return {
    version: 1,
    schedule: [
      { id: "S1", start: "10:00", end: "11:00", activity: "Registration & tea", location: "Foyer", ownerRole: "Hospitality Lead" },
      { id: "S2", start: "11:00", end: "12:30", activity: "Opening keynote", location: "Main Hall", ownerRole: "Event Lead" },
      { id: "S3", start: "12:30", end: "14:00", activity: "Coding round", location: "Lab A", ownerRole: "Technical Lead" },
      { id: "S4", start: "12:30", end: "14:00", activity: "Demo stalls", location: "Foyer", ownerRole: "Logistics Lead" },
      { id: "S5", start: "14:00", end: "16:00", activity: "Finals & awards", location: "Main Hall", ownerRole: "Event Lead" },
    ],
    budget: [
      { id: "B1", category: "food", item: "Snacks & tea", quantity: 300, unitCost: 85, rationale: "Meets ₹80/guest floor" },
      { id: "B2", category: "equipment", item: "Sound & projector", quantity: 1, unitCost: 12000, rationale: "Main hall AV" },
      { id: "B3", category: "logistics", item: "Badges & signage", quantity: 300, unitCost: 20, rationale: "Attendee badges" },
      { id: "B4", category: "contingency", item: "Emergency reserve", quantity: 1, unitCost: 3000, rationale: "6% reserve" },
    ],
    checklist: [
      { taskId: "T1", action: "Book main auditorium", ownerRole: "Event Lead", daysBeforeEvent: 12 },
      { taskId: "T2", action: "Confirm AV and sound vendor", ownerRole: "Technical Lead", daysBeforeEvent: 10 },
      { taskId: "T3", action: "Finalize snacks & tea menu", ownerRole: "Hospitality Lead", daysBeforeEvent: 8 },
      { taskId: "T4", action: "Order badges and signage", ownerRole: "Logistics Lead", daysBeforeEvent: 6 },
      { taskId: "T5", action: "Publish schedule & registration", ownerRole: "Event Lead", daysBeforeEvent: 5 },
      { taskId: "T6", action: "Test Wi-Fi and power strips", ownerRole: "Technical Lead", daysBeforeEvent: 2 },
      { taskId: "T7", action: "Confirm food headcount", ownerRole: "Hospitality Lead", daysBeforeEvent: 2 },
      { taskId: "T8", action: "Stage setup and sound check", ownerRole: "Technical Lead", daysBeforeEvent: 0 },
    ],
    ...overrides,
  };
}

describe("checkFeasibility", () => {
  it("flags 300 guests, ₹15,000 budget, ₹80 floor as infeasible with minimum ₹25,264 and max 178 guests", () => {
    const input = makeBaseInput({ guestCount: 300, budget: 15000, foodFloorPerGuest: 80 });
    const result = checkFeasibility(input);
    expect(result.feasible).toBe(false);
    expect(result.foodTotal).toBe(24000);
    expect(result.minContingency).toBe(750);
    expect(result.minRequiredBudget).toBe(25264);
    expect(result.maxGuestsAtBudget).toBe(178);
  });

  it("marks TechFest preset (300 guests, ₹50,000, ₹80 floor) as feasible", () => {
    const result = checkFeasibility(makeBaseInput());
    expect(result.feasible).toBe(true);
    expect(result.foodTotal).toBe(24000);
    expect(result.minContingency).toBe(2500);
  });

  it("allows zero food floor without capping guests", () => {
    const result = checkFeasibility(makeBaseInput({ budget: 5000, guestCount: 200, foodFloorPerGuest: 0 }));
    expect(result.feasible).toBe(true);
    expect(result.maxGuestsAtBudget).toBeNull();
  });
});

describe("runCodeChecks (V1–V10)", () => {
  it("passes all 14 checks for a valid balanced plan within coordinator count", () => {
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), makeBaseDraft(), TODAY);
    expect(res.passedCount).toBe(14);
    expect(res.totalCount).toBe(14);
    expect(res.issues).toHaveLength(0);
    expect(res.hasCritical).toBe(false);
  });

  it("V1: flags lines totalling ₹58,000 on ₹50,000 budget and reports ₹8,000 over", () => {
    const draft = makeBaseDraft({
      budget: [
        { id: "B1", category: "food", item: "Snacks & tea", quantity: 300, unitCost: 100, rationale: "Food" },
        { id: "B2", category: "equipment", item: "AV", quantity: 1, unitCost: 25000, rationale: "AV" },
        { id: "B4", category: "contingency", item: "Reserve", quantity: 1, unitCost: 3000, rationale: "Reserve" },
      ],
    });
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), draft, TODAY);
    const v1 = res.issues.find((i) => i.id === "V1");
    expect(v1).toBeDefined();
    expect(v1?.severity).toBe("critical");
    expect(v1?.evidence).toContain("₹8,000");
  });

  it("V2: flags contingency at 2% of budget and passes at exact 5%", () => {
    const lowDraft = makeBaseDraft({
      budget: [
        { id: "B1", category: "food", item: "Snacks", quantity: 300, unitCost: 90, rationale: "Food" },
        { id: "B4", category: "contingency", item: "Reserve", quantity: 1, unitCost: 1000, rationale: "Only 2%" },
      ],
    });
    const lowRes = runCodeChecks(makeBaseInput(), makeBasePlan(), lowDraft, TODAY);
    expect(lowRes.issues.some((i) => i.id === "V2" && i.severity === "critical")).toBe(true);

    const exactDraft = makeBaseDraft({
      budget: [
        { id: "B1", category: "food", item: "Snacks", quantity: 300, unitCost: 90, rationale: "Food" },
        { id: "B4", category: "contingency", item: "Reserve", quantity: 1, unitCost: 2500, rationale: "Exact 5%" },
      ],
    });
    const exactRes = runCodeChecks(makeBaseInput(), makeBasePlan(), exactDraft, TODAY);
    expect(exactRes.issues.some((i) => i.id === "V2")).toBe(false);
  });

  it("V3: flags food spend below guestCount × foodFloorPerGuest", () => {
    const draft = makeBaseDraft({
      budget: [
        { id: "B1", category: "food", item: "Snacks", quantity: 300, unitCost: 60, rationale: "Under floor" },
        { id: "B4", category: "contingency", item: "Reserve", quantity: 1, unitCost: 3000, rationale: "6%" },
      ],
    });
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), draft, TODAY);
    expect(res.issues.some((i) => i.id === "V3" && i.severity === "critical")).toBe(true);
  });

  it("V4: flags schedule items outside event window or ending before/at start", () => {
    const draft = makeBaseDraft({
      schedule: [
        { id: "S1", start: "09:30", end: "10:30", activity: "Early setup", location: "Main Hall", ownerRole: "Event Lead" },
        { id: "S2", start: "12:00", end: "11:30", activity: "Reversed time", location: "Foyer", ownerRole: "Hospitality Lead" },
      ],
    });
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), draft, TODAY);
    expect(res.issues.some((i) => i.id === "V4" && i.severity === "critical")).toBe(true);
  });

  it("V5: flags overlap in same room as critical while allowing different rooms & owners", () => {
    const draft = makeBaseDraft({
      schedule: [
        { id: "S1", start: "10:00", end: "11:30", activity: "Keynote", location: "Main Hall", ownerRole: "Event Lead" },
        { id: "S2", start: "11:00", end: "12:00", activity: "Workshop", location: "Main Hall", ownerRole: "Technical Lead" },
      ],
    });
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), draft, TODAY);
    const v5 = res.issues.find((i) => i.id === "V5");
    expect(v5?.severity).toBe("critical");
    expect(v5?.evidence).toContain("Main Hall");
  });

  it("V5: flags overlap sharing the same owner role even in different rooms", () => {
    const draft = makeBaseDraft({
      schedule: [
        { id: "S1", start: "10:00", end: "11:30", activity: "Keynote", location: "Main Hall", ownerRole: "Event Lead" },
        { id: "S2", start: "11:00", end: "12:00", activity: "Panel", location: "Lab A", ownerRole: "Event Lead" },
      ],
    });
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), draft, TODAY);
    expect(res.issues.some((i) => i.id === "V5" && i.severity === "critical")).toBe(true);
  });

  it("V6: flags missing Mastermind tasks in checklist", () => {
    const draft = makeBaseDraft();
    draft.checklist = draft.checklist.filter((c) => c.taskId !== "T8");
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), draft, TODAY);
    const v6 = res.issues.find((i) => i.id === "V6");
    expect(v6?.severity).toBe("critical");
    expect(v6?.evidence).toContain("T8");
  });

  it("V7: detects dependency cycle", () => {
    const plan = makeBasePlan();
    const t0 = plan.tasks[0];
    if (t0) plan.tasks[0] = { ...t0, dependsOn: ["T2"] };
    const res = runCodeChecks(makeBaseInput(), plan, makeBaseDraft(), TODAY);
    const v7 = res.issues.find((i) => i.id === "V7");
    expect(v7?.severity).toBe("critical");
    expect(v7?.evidence.toLowerCase()).toContain("cycle");
  });

  it("V8: flags when Task A depends on B but B is due later (smaller daysBeforeEvent)", () => {
    const plan = makeBasePlan();
    // T2 depends on T1; make T1 due 3 days before while T2 is due 10 days before
    const t0 = plan.tasks[0];
    if (t0) plan.tasks[0] = { ...t0, daysBeforeEvent: 3 };
    const res = runCodeChecks(makeBaseInput(), plan, makeBaseDraft(), TODAY);
    const v8 = res.issues.find((i) => i.id === "V8");
    expect(v8?.severity).toBe("critical");
    expect(v8?.evidence).toContain("T2");
    expect(v8?.evidence).toContain("T1");
  });

  it("V9: flags tasks due before today", () => {
    const input = makeBaseInput({ eventDate: "2026-12-10" }); // tomorrow relative to TODAY
    const res = runCodeChecks(input, makeBasePlan(), makeBaseDraft(), TODAY);
    expect(res.issues.some((i) => i.id === "V9" && i.severity === "critical")).toBe(true);
  });

  it("V10: emits a warning (not critical) for undefined owner role", () => {
    const draft = makeBaseDraft();
    const s0 = draft.schedule[0];
    if (s0) draft.schedule[0] = { ...s0, ownerRole: "External Caterer" };
    const res = runCodeChecks(makeBaseInput(), makeBasePlan(), draft, TODAY);
    const v10 = res.issues.find((i) => i.id === "V10");
    expect(v10?.severity).toBe("warning");
    expect(res.hasCritical).toBe(false);
  });

  it("V11: flags critical issue when assigned unique roles exceed coordinatorCount", () => {
    const res = runCodeChecks(
      makeBaseInput({ coordinatorCount: 2, guestCount: 80 }),
      makeBasePlan(),
      makeBaseDraft(),
      TODAY,
    );
    const v11 = res.issues.find((i) => i.id === "V11");
    expect(v11?.severity).toBe("critical");
    expect(v11?.evidence).toContain("4 different leads");
    expect(v11?.evidence).toContain("2 coordinators");
  });

  it("V12: flags critical issue when concurrent sessions exceed coordinatorCount", () => {
    const draft = makeBaseDraft();
    // S3 and S4 already run 12:30-14:00 (2 concurrent). Set coordinatorCount to 1.
    const res = runCodeChecks(
      makeBaseInput({ coordinatorCount: 1, guestCount: 50 }),
      makeBasePlan(),
      draft,
      TODAY,
    );
    const v12 = res.issues.find((i) => i.id === "V12");
    expect(v12?.severity).toBe("critical");
    expect(v12?.evidence).toContain("2 concurrent sessions");
  });

  it("V13: flags workload imbalance warning when one coordinator owns >60% while another has <=1", () => {
    const draft = makeBaseDraft();
    // Reassign 6 of 8 checklist items to Event Lead, leaving Logistics Lead with 0
    draft.checklist = draft.checklist.map((c, idx) => ({
      ...c,
      ownerRole: idx < 6 ? "Event Lead" : "Technical Lead",
    }));
    const res = runCodeChecks(makeBaseInput({ coordinatorCount: 4 }), makeBasePlan(), draft, TODAY);
    const v13 = res.issues.find((i) => i.id === "V13");
    expect(v13?.severity).toBe("warning");
    expect(v13?.evidence).toContain("Event Lead");
  });

  it("V14: flags high guest-to-coordinator ratio as advisory warning without infinite loop", () => {
    const res = runCodeChecks(
      makeBaseInput({ guestCount: 300, coordinatorCount: 2 }),
      makeBasePlan(),
      makeBaseDraft(),
      TODAY,
    );
    const v14 = res.issues.find((i) => i.id === "V14");
    expect(v14?.severity).toBe("warning");
    expect(v14?.evidence).toContain("150 guests per coordinator");
  });
});

describe("diffDrafts and determinePlanStatus", () => {
  it("computes accurate revision ledger diffs linked to matching issues", () => {
    const prev = makeBaseDraft();
    const next = makeBaseDraft();
    const b1 = next.budget[1];
    if (b1) next.budget[1] = { ...b1, unitCost: 8000 };
    const s1 = next.schedule[1];
    if (s1) next.schedule[1] = { ...s1, start: "11:15", end: "12:30" };

    const issues: Issue[] = [
      { id: "V1", source: "rule", severity: "critical", area: "budget", evidence: "B2 too high", fix: "Lower B2" },
      { id: "A1", source: "ai", severity: "critical", area: "schedule", evidence: "S2 buffer", fix: "Delay S2" },
    ];

    const changes = diffDrafts(prev, next, 1, issues);
    expect(changes).toHaveLength(2);
    expect(changes[0]?.issueId).toBe("A1");
    expect(changes[0]?.before).toContain("11:00–12:30");
    expect(changes[0]?.after).toContain("11:15–12:30");
    expect(changes[1]?.issueId).toBe("V1");
    expect(changes[1]?.before).toContain("₹12,000");
    expect(changes[1]?.after).toContain("₹8,000");

    // Verify 2-argument call also works per contract
    const twoArgChanges = diffDrafts(prev, next);
    expect(twoArgChanges).toHaveLength(2);
  });

  it("determines all 4 honest status labels", () => {
    expect(determinePlanStatus({ feasible: false, remainingIssues: [], criticSucceeded: true })).toBe(
      "Not feasible as entered",
    );
    expect(
      determinePlanStatus({
        feasible: true,
        remainingIssues: [{ id: "V1", source: "rule", severity: "critical", area: "budget", evidence: "x", fix: "y" }],
        criticSucceeded: true,
      }),
    ).toBe("Needs your decision");
    expect(determinePlanStatus({ feasible: true, remainingIssues: [], criticSucceeded: false })).toBe(
      "Partially checked",
    );
    expect(
      determinePlanStatus({
        feasible: true,
        remainingIssues: [{ id: "V10", source: "rule", severity: "warning", area: "tasks", evidence: "x", fix: "y" }],
        criticSucceeded: true,
      }),
    ).toBe("Checks passed");
  });
});

