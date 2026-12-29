import { describe, expect, it } from "vitest";
import {
  decideClaim,
  notificationIdempotencyKey,
  overdueIdempotencyKey,
  shouldSkipDuplicateWrite,
  workflowErrorIdempotencyKey,
} from "../convex/lib/idempotency";

describe("idempotency keys and claim decisions", () => {
  it("builds deterministic overdue keys per loan and day", () => {
    expect(overdueIdempotencyKey("loan_123", "2026-12-28")).toBe(
      "overdue:loan_123:2026-12-28",
    );
    expect(overdueIdempotencyKey("loan_123", "2026-12-28")).toBe(
      overdueIdempotencyKey("loan_123", "2026-12-28"),
    );
    expect(overdueIdempotencyKey("loan_123", "2026-12-29")).not.toBe(
      overdueIdempotencyKey("loan_123", "2026-12-28"),
    );
  });

  it("builds notification and error keys from event identity", () => {
    expect(notificationIdempotencyKey("req_1", "approved", 42)).toBe(
      "notify:req_1:approved:42",
    );
    expect(workflowErrorIdempotencyKey("Overdue", "99")).toBe("error:Overdue:99");
  });

  it("claims a new key, retries failures, and treats other repeats as duplicates", () => {
    expect(decideClaim(null)).toEqual({ action: "insert" });
    expect(decideClaim({ status: "failed" })).toEqual({ action: "retry" });
    expect(decideClaim({ status: "queued" })).toEqual({ action: "duplicate" });
    expect(decideClaim({ status: "sent" })).toEqual({ action: "duplicate" });
    expect(decideClaim({ status: "skipped" })).toEqual({ action: "duplicate" });
  });

  it("skips duplicate write-backs unless the previous attempt failed", () => {
    expect(shouldSkipDuplicateWrite(null)).toBe(false);
    expect(shouldSkipDuplicateWrite({ status: "failed" })).toBe(false);
    expect(shouldSkipDuplicateWrite({ status: "sent" })).toBe(true);
  });
});
