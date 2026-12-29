import { describe, expect, it } from "vitest";
import {
  isOverdue,
  rangesOverlap,
  validateLoanRange,
} from "../convex/lib/dates";

describe("loan date validation", () => {
  it("accepts a valid upcoming range", () => {
    expect(validateLoanRange("2026-12-28", "2026-12-30", "2026-12-28")).toEqual({
      ok: true,
    });
  });

  it("rejects inverted, past, and oversized ranges", () => {
    expect(validateLoanRange("2026-12-30", "2026-12-28", "2026-12-28").ok).toBe(
      false,
    );
    expect(validateLoanRange("2026-12-27", "2026-12-28", "2026-12-28").ok).toBe(
      false,
    );
    expect(validateLoanRange("2026-12-28", "2027-02-01", "2026-12-28").ok).toBe(
      false,
    );
  });

  it("detects overlapping approved loans and overdue status", () => {
    expect(rangesOverlap("2026-12-28", "2026-12-30", "2026-12-30", "2027-01-02")).toBe(
      true,
    );
    expect(rangesOverlap("2026-12-28", "2026-12-29", "2026-12-30", "2027-01-02")).toBe(
      false,
    );
    expect(isOverdue("approved", "2026-12-27", "2026-12-28")).toBe(true);
    expect(isOverdue("returned", "2026-12-27", "2026-12-28")).toBe(false);
  });
});
