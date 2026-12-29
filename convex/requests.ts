import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { requireActor } from "./lib/auth";
import {
  coversDate,
  isOverdue,
  rangesOverlap,
  todayUtc,
  validateLoanRange,
} from "./lib/dates";
import { notificationIdempotencyKey } from "./lib/idempotency";
import {
  canBorrowTool,
  canDecideRequest,
  canMarkReturned,
  canViewAllLoans,
  canViewRequest,
} from "./lib/rbac";

async function overlappingApproved(
  ctx: QueryCtx | MutationCtx,
  toolId: Id<"tools">,
  startDate: string,
  endDate: string,
  ignoreRequestId?: Id<"requests">,
) {
  const approved = await ctx.db
    .query("requests")
    .withIndex("by_tool_and_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
  return approved.filter(
    (loan) =>
      loan._id !== ignoreRequestId &&
      rangesOverlap(loan.startDate, loan.endDate, startDate, endDate),
  );
}

async function projectLoan(
  ctx: QueryCtx,
  request: Doc<"requests">,
  viewerId: Id<"users">,
) {
  const tool = await ctx.db.get(request.toolId);
  const borrower = await ctx.db.get(request.borrowerId);
  const lender = await ctx.db.get(request.lenderId);
  const today = todayUtc();
  return {
    id: request._id,
    toolId: request.toolId,
    toolName: tool?.name ?? "Removed tool",
    category: tool?.category ?? "other",
    startDate: request.startDate,
    endDate: request.endDate,
    status: request.status,
    overdue: isOverdue(request.status, request.endDate, today),
    borrowerDisplayName: borrower?.displayName ?? "Neighbor",
    lenderDisplayName: lender?.displayName ?? "Neighbor",
    lenderTrusted: lender?.trustedLender ?? false,
    isBorrower: request.borrowerId === viewerId,
    isLender: request.lenderId === viewerId,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

async function scheduleNotification(
  ctx: MutationCtx,
  request: Doc<"requests">,
) {
  await ctx.scheduler.runAfter(0, internal.actions.deliverRequestNotification, {
    requestId: request._id,
    status: request.status,
    updatedAt: request.updatedAt,
    attempt: 1,
  });
}

export const create = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const { user, actor } = await requireActor(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removed) {
      throw new Error("Tool is not available.");
    }
    if (!canBorrowTool(actor, tool.ownerId)) {
      throw new Error("You cannot borrow your own tool.");
    }
    const range = validateLoanRange(args.startDate, args.endDate);
    if (!range.ok) {
      throw new Error(range.error);
    }
    const conflicts = await overlappingApproved(
      ctx,
      tool._id,
      args.startDate,
      args.endDate,
    );
    if (conflicts.length > 0) {
      throw new Error("Those dates overlap an approved loan.");
    }

    const now = Date.now();
    const requestId = await ctx.db.insert("requests", {
      toolId: tool._id,
      borrowerId: user._id,
      lenderId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    const request = await ctx.db.get(requestId);
    if (request) {
      await scheduleNotification(ctx, request);
    }
    return requestId;
  },
});

export const decide = mutation({
  args: {
    requestId: v.id("requests"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const { actor } = await requireActor(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new Error("Request not found.");
    }
    if (!canDecideRequest(actor, request.lenderId)) {
      throw new Error("Only the lender can approve or decline this request.");
    }
    if (request.status !== "pending") {
      throw new Error("Only pending requests can be decided.");
    }

    const now = Date.now();
    if (args.decision === "approved") {
      const conflicts = await overlappingApproved(
        ctx,
        request.toolId,
        request.startDate,
        request.endDate,
        request._id,
      );
      if (conflicts.length > 0) {
        throw new Error("Those dates overlap an approved loan.");
      }
    }

    await ctx.db.patch(request._id, {
      status: args.decision,
      updatedAt: now,
    });

    if (args.decision === "approved") {
      const pending = await ctx.db
        .query("requests")
        .withIndex("by_tool_and_status", (q) =>
          q.eq("toolId", request.toolId).eq("status", "pending"),
        )
        .collect();
      for (const other of pending) {
        if (
          other._id !== request._id &&
          rangesOverlap(
            other.startDate,
            other.endDate,
            request.startDate,
            request.endDate,
          )
        ) {
          await ctx.db.patch(other._id, {
            status: "declined",
            updatedAt: now,
          });
          const declined = await ctx.db.get(other._id);
          if (declined) {
            await scheduleNotification(ctx, declined);
          }
        }
      }
    }

    const updated = await ctx.db.get(request._id);
    if (updated) {
      await scheduleNotification(ctx, updated);
    }
  },
});

export const markReturned = mutation({
  args: {
    requestId: v.id("requests"),
  },
  handler: async (ctx, args) => {
    const { actor } = await requireActor(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new Error("Request not found.");
    }
    if (!canMarkReturned(actor, request.lenderId, request.borrowerId)) {
      throw new Error("Only the lender or borrower can mark this loan returned.");
    }
    if (request.status !== "approved") {
      throw new Error("Only approved loans can be marked returned.");
    }
    const now = Date.now();
    await ctx.db.patch(request._id, {
      status: "returned",
      updatedAt: now,
    });
    const updated = await ctx.db.get(request._id);
    if (updated) {
      await scheduleNotification(ctx, updated);
    }
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireActor(ctx);
    const requests = await ctx.db
      .query("requests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    const rows = [];
    for (const request of requests.sort((a, b) => b.createdAt - a.createdAt)) {
      rows.push(await projectLoan(ctx, request, user._id));
    }
    return rows;
  },
});

export const listIncoming = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await requireActor(ctx);
    const requests = await ctx.db
      .query("requests")
      .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
      .collect();
    const rows = [];
    for (const request of requests.sort((a, b) => b.createdAt - a.createdAt)) {
      rows.push(await projectLoan(ctx, request, user._id));
    }
    return rows;
  },
});

export const adminList = query({
  args: {},
  handler: async (ctx) => {
    const { user, actor } = await requireActor(ctx);
    if (!canViewAllLoans(actor)) {
      throw new Error("Admin access required.");
    }
    const requests = await ctx.db.query("requests").collect();
    const rows = [];
    for (const request of requests.sort((a, b) => b.createdAt - a.createdAt)) {
      rows.push(await projectLoan(ctx, request, user._id));
    }
    return rows;
  },
});

export const get = query({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const { user, actor } = await requireActor(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new Error("Request not found.");
    }
    if (!canViewRequest(actor, request.lenderId, request.borrowerId)) {
      throw new Error("You cannot view this loan.");
    }
    return await projectLoan(ctx, request, user._id);
  },
});

export const notificationPayload = internalQuery({
  args: {
    requestId: v.id("requests"),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      return null;
    }
    const tool = await ctx.db.get(request.toolId);
    const borrower = await ctx.db.get(request.borrowerId);
    const lender = await ctx.db.get(request.lenderId);
    const recipient =
      request.status === "pending" ? lender : borrower;
    return {
      requestId: request._id,
      status: request.status,
      toolName: tool?.name ?? "Tool",
      startDate: request.startDate,
      endDate: request.endDate,
      recipientDisplayName: recipient?.displayName ?? "Neighbor",
      recipientRole: request.status === "pending" ? "lender" : "borrower",
      idempotencyKey: notificationIdempotencyKey(
        request._id,
        request.status,
        request.updatedAt,
      ),
    };
  },
});

export const listOverdue = internalQuery({
  args: {
    today: v.string(),
  },
  handler: async (ctx, args) => {
    const approved = await ctx.db
      .query("requests")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    const rows = [];
    for (const request of approved) {
      if (!isOverdue(request.status, request.endDate, args.today)) {
        continue;
      }
      const tool = await ctx.db.get(request.toolId);
      const borrower = await ctx.db.get(request.borrowerId);
      rows.push({
        loanId: request._id,
        toolName: tool?.name ?? "Tool",
        endDate: request.endDate,
        borrowerDisplayName: borrower?.displayName ?? "Neighbor",
      });
    }
    return rows;
  },
});

export const bookedRanges = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    await requireActor(ctx);
    const approved = await ctx.db
      .query("requests")
      .withIndex("by_tool_and_status", (q) =>
        q.eq("toolId", args.toolId).eq("status", "approved"),
      )
      .collect();
    return approved.map((loan) => ({
      startDate: loan.startDate,
      endDate: loan.endDate,
    }));
  },
});

export function loanCoversToday(
  request: { status: string; startDate: string; endDate: string },
  today: string,
): boolean {
  return (
    request.status === "approved" &&
    coversDate(request.startDate, request.endDate, today)
  );
}
