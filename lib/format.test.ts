import { describe, expect, it } from "vitest";
import {
  buildHumanReviewGroups,
  computeReadinessScore,
  formatDuration,
  formatINR,
  isPlainRecord,
  normalizeText,
  stripEnvQuotes,
  stripInternalIdTitle,
} from "./format";

describe("format utilities", () => {
  it("formats Indian rupee values using en-IN grouping and guards non-finite numbers", () => {
    expect(formatINR(50000)).toBe("₹50,000");
    expect(formatINR(1250000)).toBe("₹12,50,000");
    expect(formatINR(Number.NaN)).toBe("₹0");
  });

  it("normalizes roles, strips quotes, validates plain records, and computes duration/readiness", () => {
    expect(normalizeText("  Event   Lead ")).toBe("event lead");
    expect(stripEnvQuotes('  "abc-123"  ')).toBe("abc-123");
    expect(isPlainRecord({ ok: true })).toBe(true);
    expect(isPlainRecord([1, 2])).toBe(false);
    expect(isPlainRecord(null)).toBe(false);
    expect(formatDuration("10:00", "11:30")).toBe("1h 30m");
    expect(formatDuration("11:00", "10:00")).toBe("—");
    expect(computeReadinessScore(13, 14)).toBe(93);
    expect(computeReadinessScore(0, 0)).toBe(0);
  });

  it("suppresses identical field diffs, formats budget/checklist updates, and strips internal IDs", () => {
    const plan = {
      tasks: [{ id: "T2", title: "Book AV & speakers" }],
    };

    expect(stripInternalIdTitle("Added schedule S4_prep (Sound check)", plan)).toBe("Sound check");
    expect(stripInternalIdTitle("Checklist T2", plan)).toBe("Book AV & speakers");

    const groups = buildHumanReviewGroups({
      plan,
      issues: [],
      changes: [
        {
          id: "C1-1",
          issueId: "V5",
          what: "Schedule S1 (Unchanged slot)",
          before: "10:00–11:00 · Main Hall (Event Lead)",
          after: "10:00–11:00 · Main Hall (Event Lead)",
        },
        {
          id: "C1-2",
          issueId: "V1",
          what: "Budget B2 (Sound & lights)",
          before: "equipment: Sound & lights (1 × ₹20,000 = ₹20,000)",
          after: "equipment: Sound & lights (1 × ₹12,000 = ₹12,000)",
        },
        {
          id: "C1-3",
          issueId: "V11",
          what: "Checklist T2",
          before: "Book AV & speakers (AV Lead, 5d before)",
          after: "Book AV & speakers (Event Lead, 5d before)",
        },
        {
          id: "C1-4",
          issueId: "V5",
          what: "Schedule S9 (Removed break)",
          before: "12:00–12:30 · Foyer (Host)",
          after: "Removed",
        },
      ],
    });

    const items = groups.flatMap((g) => g.items);
    expect(items.some((i) => i.title === "Unchanged slot")).toBe(false);
    expect(items.find((i) => i.id === "C1-2")?.fieldDiffs).toEqual([
      "Budget adjusted: ₹20,000 → ₹12,000",
    ]);
    expect(items.find((i) => i.id === "C1-3")?.fieldDiffs).toEqual([
      "Owner updated: AV Lead → Event Lead",
    ]);
    expect(items.find((i) => i.id === "C1-4")?.kind).toBe("removed");
  });
});

