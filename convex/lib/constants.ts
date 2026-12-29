export const TOOL_CATEGORIES = [
  "power tools",
  "garden",
  "kitchen",
  "camping",
  "other",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_CONDITIONS = ["excellent", "good", "fair"] as const;

export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export const REQUEST_STATUSES = [
  "pending",
  "approved",
  "declined",
  "returned",
] as const;

export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const MAX_LOAN_DAYS = 30;
export const HMAC_MAX_SKEW_SECONDS = 300;
export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
