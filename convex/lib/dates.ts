import { MAX_LOAN_DAYS } from "./constants";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const date = new Date(utc);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function compareIsoDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function addUtcDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

export function inclusiveDayCount(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export function rangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA <= endB && startB <= endA;
}

export function coversDate(
  startDate: string,
  endDate: string,
  day: string,
): boolean {
  return startDate <= day && day <= endDate;
}

export type DateRangeValidation =
  | { ok: true }
  | { ok: false; error: string };

export function validateLoanRange(
  startDate: string,
  endDate: string,
  today: string = todayUtc(),
): DateRangeValidation {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    return { ok: false, error: "Dates must use YYYY-MM-DD." };
  }
  if (compareIsoDates(startDate, endDate) > 0) {
    return { ok: false, error: "Start date must be on or before end date." };
  }
  if (compareIsoDates(startDate, today) < 0) {
    return { ok: false, error: "Start date cannot be in the past." };
  }
  if (inclusiveDayCount(startDate, endDate) > MAX_LOAN_DAYS) {
    return {
      ok: false,
      error: `Loans can last at most ${MAX_LOAN_DAYS} days.`,
    };
  }
  return { ok: true };
}

export function isOverdue(
  status: string,
  endDate: string,
  today: string = todayUtc(),
): boolean {
  return status === "approved" && compareIsoDates(endDate, today) < 0;
}
