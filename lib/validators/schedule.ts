import { MINUTES_PER_HOUR } from "../constants";
import {
  formatMinutesToTime,
  normalizeText,
  parseEndTimeToMinutes,
  parseTimeToMinutes,
} from "../format";
import { getEffectiveCoordinatorCount, type Change, type Draft, type EventInput } from "../schema";
import { failedRule, passedRule, type SingleRuleOutcome } from "./types";

/** V4: Verifies every schedule session ends after it starts and fits inside the event window. */
export function checkScheduleWindow(input: EventInput, draft: Draft): SingleRuleOutcome {
  const windowStart = parseTimeToMinutes(input.startTime) ?? 0;
  const windowEnd = windowStart + Math.round(input.durationHours * MINUTES_PER_HOUR);
  const windowStartLabel = input.startTime;
  const windowEndLabel = formatMinutesToTime(windowEnd);

  const invalidTimeItems: string[] = [];
  for (const item of draft.schedule) {
    const startMins = parseTimeToMinutes(item.start);
    const endMins = parseEndTimeToMinutes(item.end);
    if (startMins === null || endMins === null) {
      invalidTimeItems.push(`${item.id} (${item.start}-${item.end} invalid time format)`);
    } else if (endMins <= startMins) {
      invalidTimeItems.push(`${item.id} (${item.start}-${item.end} does not end after start)`);
    } else if (startMins < windowStart || endMins > windowEnd) {
      invalidTimeItems.push(
        `${item.id} (${item.start}-${item.end} outside ${windowStartLabel}-${windowEndLabel})`,
      );
    }
  }

  if (invalidTimeItems.length === 0) {
    return passedRule(
      "V4",
      "Schedule fits event window",
      "critical",
      `All ${draft.schedule.length} items fit ${windowStartLabel}–${windowEndLabel}.`,
    );
  }
  return failedRule(
    "V4",
    "Schedule fits event window",
    "critical",
    "schedule",
    `Schedule time violation: ${invalidTimeItems.join("; ")}.`,
    `Adjust those schedule items so every item has end > start and runs strictly inside ${windowStartLabel}–${windowEndLabel}.`,
  );
}

/** V5: Ensures no overlapping schedule sessions share the same room or coordinator role. */
export function checkScheduleOverlaps(draft: Draft): SingleRuleOutcome {
  const clashes: string[] = [];

  for (let i = 0; i < draft.schedule.length; i++) {
    const a = draft.schedule[i];
    if (!a) continue;
    const aStart = parseTimeToMinutes(a.start);
    const aEnd = parseEndTimeToMinutes(a.end);
    if (aStart === null || aEnd === null || aEnd <= aStart) continue;

    for (let j = i + 1; j < draft.schedule.length; j++) {
      const b = draft.schedule[j];
      if (!b) continue;
      const bStart = parseTimeToMinutes(b.start);
      const bEnd = parseEndTimeToMinutes(b.end);
      if (bStart === null || bEnd === null || bEnd <= bStart) continue;
      if (!(aStart < bEnd && bStart < aEnd)) continue;

      const sameLocation = normalizeText(a.location) === normalizeText(b.location);
      const sameOwner = normalizeText(a.ownerRole) === normalizeText(b.ownerRole);
      if (sameLocation && sameOwner) {
        clashes.push(
          `${a.ownerRole} and room "${a.location}" are double-booked across ${a.start}–${a.end} (${a.activity}) and ${b.start}–${b.end} (${b.activity})`,
        );
      } else if (sameOwner) {
        clashes.push(
          `${a.ownerRole} is assigned to two overlapping activities (${a.start}–${a.end} and ${b.start}–${b.end})`,
        );
      } else if (sameLocation) {
        clashes.push(
          `"${a.location}" has overlapping sessions (${a.start}–${a.end} and ${b.start}–${b.end})`,
        );
      }
    }
  }

  if (clashes.length === 0) {
    return passedRule(
      "V5",
      "No location or owner clash",
      "critical",
      "No overlapping items share a room or owner role.",
    );
  }
  return failedRule(
    "V5",
    "No location or owner clash",
    "critical",
    "schedule",
    `Schedule conflict detected: ${clashes.join("; ")}.`,
    "Move one conflicting item to a non-overlapping time slot, or assign a different room and owner role.",
  );
}

/** V12: Ensures peak concurrent schedule sessions never exceed coordinator headcount. */
export function checkConcurrentCapacity(input: EventInput, draft: Draft): SingleRuleOutcome {
  const coordCount = getEffectiveCoordinatorCount(input);
  const sweepEvents: Array<{ time: number; delta: number }> = [];

  for (const item of draft.schedule) {
    const start = parseTimeToMinutes(item.start);
    const end = parseEndTimeToMinutes(item.end);
    if (start !== null && end !== null && end > start) {
      sweepEvents.push({ time: start, delta: 1 }, { time: end, delta: -1 });
    }
  }
  sweepEvents.sort((a, b) => (a.time !== b.time ? a.time - b.time : a.delta - b.delta));

  let activeSessions = 0;
  let peakSessions = 0;
  let peakStart = 0;
  let peakEnd = 0;

  for (let idx = 0; idx < sweepEvents.length; idx++) {
    const event = sweepEvents[idx];
    if (!event) continue;
    activeSessions += event.delta;
    if (activeSessions > peakSessions) {
      peakSessions = activeSessions;
      peakStart = event.time;
      peakEnd = sweepEvents[idx + 1]?.time ?? event.time;
    }
  }

  if (peakSessions <= coordCount) {
    return passedRule(
      "V12",
      "Concurrent sessions fit coordinator capacity",
      "critical",
      `Peak concurrency (${peakSessions}) fits ${coordCount} coordinator(s).`,
    );
  }

  const windowStr =
    peakEnd > peakStart
      ? `between ${formatMinutesToTime(peakStart)} and ${formatMinutesToTime(peakEnd)}`
      : `at ${formatMinutesToTime(peakStart)}`;
  return failedRule(
    "V12",
    "Concurrent sessions fit coordinator capacity",
    "critical",
    "schedule",
    `${peakSessions} concurrent sessions run ${windowStr}, exceeding your ${coordCount} available coordinator${coordCount === 1 ? "" : "s"}.`,
    `Stagger or combine concurrent sessions so at most ${coordCount} activit${coordCount === 1 ? "y runs" : "ies run"} at once.`,
  );
}

/** Deliberately introduces a deterministic same-location schedule overlap for testing self-repair. */
export function injectScheduleClash(draft: Draft): {
  clashingDraft: Draft;
  injectedChange: Change;
  summary: string;
} {
  const first = draft.schedule[0];
  if (!first) {
    throw new Error("Cannot inject a clash into an empty schedule.");
  }

  const second = draft.schedule[1];
  if (second) {
    const beforeLabel = `${second.start}–${second.end} · ${second.location} (${second.ownerRole})`;
    const updatedSecond = {
      ...second,
      start: first.start,
      end: first.end,
      location: first.location,
    };
    const afterLabel = `${updatedSecond.start}–${updatedSecond.end} · ${updatedSecond.location} (${updatedSecond.ownerRole})`;
    return {
      clashingDraft: {
        ...draft,
        version: draft.version + 1,
        schedule: [first, updatedSecond, ...draft.schedule.slice(2)],
      },
      injectedChange: {
        id: `INJ-${Date.now()}`,
        round: 0,
        issueId: "Injected for testing",
        what: `Schedule ${second.id} (${second.activity}) — Injected for testing`,
        before: beforeLabel,
        after: afterLabel,
        injected: true,
      },
      summary: `Injected for testing: overlapped ${second.id} with ${first.id} in "${first.location}" (${first.start}–${first.end}).`,
    };
  }

  const cloned = {
    ...first,
    id: `${first.id}-CLASH`,
    activity: `${first.activity} (Injected overlap)`,
  };
  return {
    clashingDraft: { ...draft, version: draft.version + 1, schedule: [first, cloned] },
    injectedChange: {
      id: `INJ-${Date.now()}`,
      round: 0,
      issueId: "Injected for testing",
      what: `Added ${cloned.id} — Injected for testing`,
      before: "No overlapping item",
      after: `${cloned.start}–${cloned.end} · ${cloned.location} (${cloned.ownerRole})`,
      injected: true,
    },
    summary: `Injected for testing: duplicated ${first.id} into ${cloned.id} in "${first.location}" (${first.start}–${first.end}).`,
  };
}

