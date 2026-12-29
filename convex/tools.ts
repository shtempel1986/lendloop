import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requireActor } from "./lib/auth";
import {
  categoryValidator,
  conditionValidator,
} from "./schema";
import { coversDate, isOverdue, todayUtc } from "./lib/dates";
import { projectPublicTool } from "./lib/projection";
import {
  canDeleteListing,
  canEditOwnListing,
} from "./lib/rbac";

const NAME_MAX = 80;
const DESCRIPTION_MAX = 280;

function normalizeText(value: string, max: number, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${field} is required.`);
  }
  if (trimmed.length > max) {
    throw new Error(`${field} must be at most ${max} characters.`);
  }
  return trimmed;
}

async function approvedLoansForTool(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("requests")
    .withIndex("by_tool_and_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
}

async function pendingLoansForTool(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("requests")
    .withIndex("by_tool_and_status", (q) =>
      q.eq("toolId", toolId).eq("status", "pending"),
    )
    .collect();
}

export async function availabilityForTool(
  ctx: QueryCtx,
  tool: Doc<"tools">,
  today: string,
): Promise<"available" | "requested" | "on_loan" | "overdue"> {
  const approved = await approvedLoansForTool(ctx, tool._id);
  if (approved.some((loan) => isOverdue(loan.status, loan.endDate, today))) {
    return "overdue";
  }
  if (approved.some((loan) => coversDate(loan.startDate, loan.endDate, today))) {
    return "on_loan";
  }
  const pending = await pendingLoansForTool(ctx, tool._id);
  if (pending.length > 0) {
    return "requested";
  }
  return "available";
}

export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_removed", (q) => q.eq("removed", false))
      .collect();

    const available = [];
    for (const tool of tools) {
      const availability = await availabilityForTool(ctx, tool, today);
      if (availability === "available") {
        available.push(projectPublicTool(tool));
      }
    }
    return available;
  },
});

export const list = query({
  args: {
    category: v.optional(categoryValidator),
  },
  handler: async (ctx, args) => {
    const { user } = await requireActor(ctx);
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_removed", (q) => q.eq("removed", false))
      .collect();

    const rows = [];
    for (const tool of tools) {
      if (args.category && tool.category !== args.category) {
        continue;
      }
      const owner = await ctx.db.get(tool.ownerId);
      if (!owner) {
        continue;
      }
      rows.push({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        availability: await availabilityForTool(ctx, tool, today),
        ownerDisplayName: owner.displayName,
        ownerTrustedLender: owner.trustedLender,
        isOwnListing: tool.ownerId === user._id,
      });
    }
    return rows;
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireActor(ctx);
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();

    const rows = [];
    for (const tool of tools) {
      if (tool.removed) {
        continue;
      }
      rows.push({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        availability: await availabilityForTool(ctx, tool, today),
      });
    }
    return rows;
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireActor(ctx);
    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name: normalizeText(args.name, NAME_MAX, "Name"),
      category: args.category,
      condition: args.condition,
      description: normalizeText(args.description, DESCRIPTION_MAX, "Description"),
      removed: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireActor(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removed) {
      throw new Error("Listing not found.");
    }
    if (!canEditOwnListing({ userId: user._id, role: user.role }, tool.ownerId)) {
      throw new Error("You can edit only your own listings.");
    }
    await ctx.db.patch(tool._id, {
      name: normalizeText(args.name, NAME_MAX, "Name"),
      category: args.category,
      condition: args.condition,
      description: normalizeText(args.description, DESCRIPTION_MAX, "Description"),
      updatedAt: Date.now(),
    });
  },
});

export const remove = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const { actor } = await requireActor(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removed) {
      throw new Error("Listing not found.");
    }
    if (!canDeleteListing(actor, tool.ownerId)) {
      throw new Error("You can remove only your own listings.");
    }
    await ctx.db.patch(tool._id, {
      removed: true,
      updatedAt: Date.now(),
    });
  },
});
