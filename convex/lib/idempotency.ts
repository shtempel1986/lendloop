export function overdueIdempotencyKey(loanId: string, day: string): string {
  return `overdue:${loanId}:${day}`;
}

export function notificationIdempotencyKey(
  requestId: string,
  status: string,
  updatedAt: number,
): string {
  return `notify:${requestId}:${status}:${updatedAt}`;
}

export function workflowErrorIdempotencyKey(
  workflowName: string,
  executionId: string,
): string {
  return `error:${workflowName}:${executionId}`;
}

export type ExistingAutomation = {
  status: "queued" | "sent" | "failed" | "skipped" | "duplicate";
} | null;

export type ClaimDecision =
  | { action: "insert" }
  | { action: "retry" }
  | { action: "duplicate" };

export function decideClaim(existing: ExistingAutomation): ClaimDecision {
  if (!existing) {
    return { action: "insert" };
  }
  if (existing.status === "failed") {
    return { action: "retry" };
  }
  return { action: "duplicate" };
}

export function shouldSkipDuplicateWrite(
  existing: ExistingAutomation,
): boolean {
  return existing !== null && existing.status !== "failed";
}
