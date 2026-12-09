import { MS_PER_DAY } from "./constants";

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Validates that a YYYY-MM-DD string represents a real calendar date. */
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

/** Returns today's calendar date (YYYY-MM-DD) in India Standard Time (Asia/Kolkata). */
export function getTodayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Adds whole calendar days to a YYYY-MM-DD string in UTC and returns YYYY-MM-DD. */
export function addDaysToDate(dateStr: string, days: number): string {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  dt.setUTCDate(dt.getUTCDate() + days);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Computes whole calendar days between two YYYY-MM-DD strings (`toDate - fromDate`). */
export function diffCalendarDays(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split("-").map(Number);
  const [y2, m2, d2] = toDate.split("-").map(Number);
  const utc1 = Date.UTC(y1 ?? 0, (m1 ?? 1) - 1, d1 ?? 1);
  const utc2 = Date.UTC(y2 ?? 0, (m2 ?? 1) - 1, d2 ?? 1);
  return Math.round((utc2 - utc1) / MS_PER_DAY);
}

