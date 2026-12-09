import { describe, expect, it } from "vitest";
import {
  AgentStepSchema,
  EventInputSchema,
  getDefaultCoordinatorCount,
  getEffectiveCoordinatorCount,
} from "./schema";
import { PersistedWorkspaceSchema } from "./workspace-schema";

describe("EventInputSchema & coordinator defaults", () => {
  it("accepts valid input and applies sensible defaults", () => {
    const parsed = EventInputSchema.parse({
      eventType: "  College TechFest  ",
      eventDate: "2027-01-20",
      budget: 50000,
      guestCount: 300,
    });

    expect(parsed.eventType).toBe("College TechFest");
    expect(parsed.startTime).toBe("10:00");
    expect(parsed.durationHours).toBe(6);
    expect(parsed.foodFloorPerGuest).toBe(80);
    expect(parsed.notes).toBe("");
    expect(parsed.coordinatorCount).toBe(8);
  });

  it("handles legacy inputs omitting coordinatorCount gracefully", () => {
    expect(getDefaultCoordinatorCount(40)).toBe(2);
    expect(getDefaultCoordinatorCount(1000)).toBe(12);
    expect(getEffectiveCoordinatorCount({ guestCount: 120 })).toBe(3);
    expect(getEffectiveCoordinatorCount({ guestCount: 120, coordinatorCount: 5 })).toBe(5);
  });

  it("rejects boundary violations cleanly", () => {
    expect(
      EventInputSchema.safeParse({
        eventType: "A",
        eventDate: "2027-01-20",
        budget: 1000,
        guestCount: 10,
      }).success,
    ).toBe(false);

    expect(
      EventInputSchema.safeParse({
        eventType: "Workshop",
        eventDate: "2027-02-30", // Invalid calendar date
        budget: 15000,
        guestCount: 50,
      }).success,
    ).toBe(false);

    expect(
      EventInputSchema.safeParse({
        eventType: "Workshop",
        eventDate: "2027-01-20",
        budget: 0,
        guestCount: 50,
      }).success,
    ).toBe(false);

    expect(
      EventInputSchema.safeParse({
        eventType: "Workshop",
        eventDate: "2027-01-20",
        budget: 15000,
        guestCount: 0,
      }).success,
    ).toBe(false);

    expect(
      EventInputSchema.safeParse({
        eventType: "Workshop",
        eventDate: "2027-01-20",
        budget: 15000,
        guestCount: 50,
        coordinatorCount: 51,
      }).success,
    ).toBe(false);

    expect(
      EventInputSchema.safeParse({
        eventType: "Workshop",
        eventDate: "2027-01-20",
        budget: 15000,
        guestCount: 50,
        notes: "x".repeat(501),
      }).success,
    ).toBe(false);

    expect(
      EventInputSchema.safeParse({
        eventType: "Late Gala",
        eventDate: "2027-01-20",
        budget: 15000,
        guestCount: 50,
        startTime: "21:00",
        durationHours: 5, // crosses midnight
      }).success,
    ).toBe(false);
  });

  it("validates localStorage workspace hydration and rejects corrupted payloads", () => {
    const valid = PersistedWorkspaceSchema.safeParse({
      input: {
        eventType: "Legacy Workshop",
        eventDate: "2027-01-20",
        budget: 15000,
        guestCount: 80,
      },
      result: null,
      completedTaskIds: ["T1"],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.input.coordinatorCount).toBe(2);
      expect(valid.data.acknowledgedIssueIds).toEqual([]);
    }

    const tampered = PersistedWorkspaceSchema.safeParse({
      input: { eventType: "", budget: -5 },
      result: "corrupt",
    });
    expect(tampered.success).toBe(false);
  });

  it("discriminates AgentStepSchema variants strictly", () => {
    expect(
      AgentStepSchema.safeParse({
        step: "unknown",
        input: {
          eventType: "Workshop",
          eventDate: "2027-01-20",
          budget: 15000,
          guestCount: 80,
        },
      }).success,
    ).toBe(false);
  });
});

