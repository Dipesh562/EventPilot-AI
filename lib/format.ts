import { MINUTES_PER_DAY, MINUTES_PER_HOUR, READINESS_SCORE_MAX } from "./constants";

export {
  buildHumanReviewGroups,
  stripInternalIdTitle,
  type HumanChangeItem,
  type HumanReviewGroup,
  type ReviewChangeInput,
  type ReviewSourceInput,
} from "./review-format";

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Normalizes text values for case- and whitespace-insensitive comparison. */
export function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Strips accidental surrounding quotes and whitespace from environment strings. */
export function stripEnvQuotes(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/^['"]|['"]$/g, "").trim();
}

/** Runtime type guard for plain non-array JSON objects. */
export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Formats an Indian Rupee amount using standard en-IN digit grouping. */
export function formatINR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeAmount * 100) / 100;
  return `₹${rounded.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Parses strict 24-hour HH:MM into minutes from midnight, or null when invalid. */
export function parseTimeToMinutes(time: string): number | null {
  const match = HH_MM_REGEX.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * MINUTES_PER_HOUR + minutes;
}

/** Parses schedule end times, supporting inclusive 24:00 end-of-day. */
export function parseEndTimeToMinutes(time: string): number | null {
  if (time.trim() === "24:00") return MINUTES_PER_DAY;
  return parseTimeToMinutes(time);
}

/** Formats total minutes from midnight as clamped 24-hour HH:MM. */
export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(MINUTES_PER_DAY, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / MINUTES_PER_HOUR);
  const minutes = clamped % MINUTES_PER_HOUR;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Computes human-readable session duration from start and end HH:MM strings. */
export function formatDuration(start: string, end: string): string {
  const startMins = parseTimeToMinutes(start);
  const endMins = parseEndTimeToMinutes(end);
  if (startMins === null || endMins === null || endMins <= startMins) {
    return "—";
  }
  const mins = endMins - startMins;
  const hrs = Math.floor(mins / MINUTES_PER_HOUR);
  const rem = mins % MINUTES_PER_HOUR;
  if (hrs === 0) return `${rem}m`;
  if (rem === 0) return `${hrs}h`;
  return `${hrs}h ${rem}m`;
}

/** Computes the deterministic 0–100 Readiness Score from passed rule counts. */
export function computeReadinessScore(passedCount: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  return Math.max(
    0,
    Math.min(READINESS_SCORE_MAX, Math.round((passedCount / totalCount) * READINESS_SCORE_MAX)),
  );
}
