import { describe, expect, it } from "vitest";
import { formatPlanAsMarkdown } from "./export";
import type { OrchestrationResult } from "./orchestrator";

function makeExportResult(overrides: Partial<OrchestrationResult> = {}): OrchestrationResult {
  return {
    input: {
      eventType: "Design & AI Summit",
      eventDate: "2027-01-20",
      budget: 50000,
      guestCount: 200,
      coordinatorCount: 4,
      startTime: "10:00",
      durationHours: 6,
      foodFloorPerGuest: 80,
      notes: "Includes AV & tea",
    },
    today: "2026-12-09",
    status: "Checks passed",
    feasibility: {
      feasible: true,
      foodTotal: 16000,
      minContingency: 2500,
      minRequiredBudget: 16843,
      maxGuestsAtBudget: 593,
    },
    plan: {
      roles: [
        { name: "Event Lead", headcount: 1 },
        { name: "Hospitality Lead", headcount: 1 },
      ],
      tasks: [
        { id: "T1", title: "Book auditorium", ownerRole: "Event Lead", daysBeforeEvent: 10, dependsOn: [] },
      ],
      risksToWatch: ["Generator backup for projector"],
    },
    draft: {
      version: 2,
      schedule: [
        { id: "S1", start: "10:00", end: "11:00", activity: "Check-in & tea", location: "Foyer", ownerRole: "Hospitality Lead" },
      ],
      budget: [
        { id: "B1", category: "food", item: "Tea & snacks", quantity: 200, unitCost: 90, rationale: "Meets ₹80 floor" },
        { id: "B2", category: "contingency", item: "Reserve fund", quantity: 1, unitCost: 3000, rationale: "6% reserve" },
      ],
      checklist: [
        { taskId: "T1", action: "Confirm auditorium keys", ownerRole: "Event Lead", daysBeforeEvent: 10 },
      ],
    },
    checks: [],
    passedCount: 14,
    totalCount: 14,
    issues: [],
    resolvedIssueIds: [],
    changes: [
      {
        id: "C1-1",
        round: 1,
        issueId: "V2",
        what: "Budget B2 (Reserve fund)",
        before: "contingency: Reserve fund (1 × ₹1,000 = ₹1,000)",
        after: "contingency: Reserve fund (1 × ₹3,000 = ₹3,000)",
      },
    ],
    repairRounds: 1,
    notes: ["Adjusted reserve fund"],
    criticSucceeded: true,
    timeline: [],
    ...overrides,
  };
}

describe("formatPlanAsMarkdown", () => {
  it("exports header, coordinator summary, budget totals, IST checklist, and audit sections", () => {
    const md = formatPlanAsMarkdown(makeExportResult());

    expect(md).toContain("# EventPilot AI Run Sheet — Design & AI Summit");
    expect(md).toContain("- **Coordinators:** 4");
    expect(md).toContain("## Schedule (Draft v2)");
    expect(md).toContain("## Budget (AI Estimates, Not Vendor Quotes)");
    expect(md).toContain("- **Code-verified total:** ₹21,000 / ₹50,000");
    expect(md).toContain("## Checklist");
    expect(md).toContain("2027-01-10 (10d before)");
    expect(md).toContain("## Team Responsibilities Summary");
    expect(md).toContain("### Event Lead (0 sessions, 1 task)");
    expect(md).toContain("### Hospitality Lead (1 session, 0 tasks)");
    expect(md).toContain("## Revision Ledger");
    expect(md).toContain("## Risks to Watch");
    expect(md).toContain("## Repair Notes");
  });

  it("exports feasibility verdict cleanly when input is infeasible", () => {
    const md = formatPlanAsMarkdown(
      makeExportResult({
        status: "Not feasible as entered",
        feasibility: {
          feasible: false,
          foodTotal: 24000,
          minContingency: 750,
          minRequiredBudget: 25264,
          maxGuestsAtBudget: 178,
          reason: "Exceeds ₹15,000 budget.",
        },
        draft: null,
        totalCount: 0,
        passedCount: 0,
        changes: [],
        notes: [],
      }),
    );

    expect(md).toContain("## Feasibility Verdict");
    expect(md).toContain("₹25,264");
    expect(md).toContain("178");
    expect(md).not.toContain("## Schedule");
  });
});

