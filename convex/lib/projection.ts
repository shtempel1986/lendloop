export type PublicTool = {
  name: string;
  category: string;
};

export function projectPublicTool(tool: {
  name: string;
  category: string;
}): PublicTool {
  return {
    name: tool.name,
    category: tool.category,
  };
}

export type MemberTool = {
  id: string;
  name: string;
  category: string;
  condition: string;
  description: string;
  availability: "available" | "requested" | "on_loan" | "overdue";
  ownerDisplayName: string;
  ownerTrustedLender: boolean;
  isOwnListing: boolean;
};

export function projectMemberTool(input: MemberTool): MemberTool {
  return {
    id: input.id,
    name: input.name,
    category: input.category,
    condition: input.condition,
    description: input.description,
    availability: input.availability,
    ownerDisplayName: input.ownerDisplayName,
    ownerTrustedLender: input.ownerTrustedLender,
    isOwnListing: input.isOwnListing,
  };
}

export function assertNoPrivateFields(
  record: Record<string, unknown>,
  forbidden: string[],
): void {
  for (const key of forbidden) {
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      throw new Error(`Private field leaked: ${key}`);
    }
  }
}
