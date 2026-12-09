import { describe, expect, it } from "vitest";
import { buildHumanReviewGroups } from "@/components/review-helpers";
import type { OrchestrationResult } from "@/lib/orchestrator";

function makeResult(overrides: Partial<OrchestrationResult> = {}): OrchestrationResult {
  return {
    input: {
      eventType: "Family Birthday Party",
      eventDate: "2026-12-20",
      budget: 25000,
      guestCount: 50,
      coordinatorCount: 2,
      startTime: "17:00",
      durationHours: 4,
      foodFloorPerGuest: 80,
      notes: "",
    },
    today: "2026-12-09",
    status: "Checks passed",
    feasibility: {
      feasible: true,
      foodTotal: 4000,
      minContingency: 1250,
      minRequiredBudget: 4211,
      maxGuestsAtBudget: 296,
    },
    plan: {
      roles: [{ name: "Event Coordinator", headcount: 1 }],
      tasks: [
        { id: "T1", title: "Book hall", ownerRole: "Event Coordinator", daysBeforeEvent: 5, dependsOn: [] },
      ],
      risksToWatch: [],
    },
    draft: null,
    checks: [],
    passedCount: 10,
    totalCount: 10,
    issues: [],
    resolvedIssueIds: [],
    changes: [],
    repairRounds: 1,
    notes: [],
    criticSucceeded: true,
    timeline: [],
    ...overrides,
  };
}

describe("buildHumanReviewGroups", () => {
  it("suppresses identical diffs and strips internal IDs from changed items", () => {
    const result = makeResult({
      changes: [
        {
          id: "C1-1",
          round: 1,
          issueId: "V5",
          what: "Schedule S1_new (Guest arrival)",
          before: "17:00–17:30 · Main Hall (Event Coordinator)",
          after: "17:00–17:30 · Main Hall (Event Coordinator)", // identical!
        },
        {
          id: "C1-2",
          round: 1,
          issueId: "V5",
          what: "Schedule S2 (Cake cutting)",
          before: "17:30–18:30 · Main Hall (Event Coordinator)",
          after: "18:00–18:45 · Main Hall (Event Coordinator)",
        },
        {
          id: "C1-3",
          round: 1,
          issueId: "A1",
          what: "Added schedule S4_prep (Cake delivery check and setup)",
          before: "Not scheduled",
          after: "17:30–18:00 · Main Hall (Event Coordinator)",
        },
      ],
    });

    const groups = buildHumanReviewGroups(result);
    const allItems = groups.flatMap((g) => g.items);

    // Identical S1_new diff must be suppressed
    expect(allItems.some((i) => i.title === "Guest arrival")).toBe(false);

    // Cake cutting shows only Time moved, no S2/Round jargon
    const cake = allItems.find((i) => i.title === "Cake cutting");
    expect(cake).toBeDefined();
    expect(cake?.fieldDiffs).toEqual(["Time moved: 17:30–18:30 → 18:00–18:45"]);

    // Added item strips S4_prep
    const prep = allItems.find((i) => i.title === "Cake delivery check and setup");
    expect(prep).toBeDefined();
    expect(prep?.kind).toBe("added");
    expect(prep?.summaryLine).toBe("17:30–18:00 · Main Hall · Event Coordinator");
  });
});

