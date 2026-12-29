import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { requireActor } from "./lib/auth";
import { decideClaim } from "./lib/idempotency";
import { canViewRequest } from "./lib/rbac";

const statusValidator = v.union(
  v.literal("queued"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("skipped"),
  v.literal("duplicate"),
);

const kindValidator = v.union(
  v.literal("notification"),
  v.literal("reminder"),
  v.literal("workflow_error"),
);

export const listForRequest = query({
  args: {
    requestId: v.id("requests"),
  },
  handler: async (ctx, args) => {
    const { actor } = await requireActor(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new Error("Request not found.");
    }
    if (!canViewRequest(actor, request.lenderId, request.borrowerId)) {
      throw new Error("You cannot view activity for this loan.");
    }
    const events = await ctx.db
      .query("automationEvents")
      .withIndex("by_request", (q) => q.eq("requestId", args.requestId))
      .collect();
    return events
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 8)
      .map((event) => ({
        id: event._id,
        kind: event.kind,
        event: event.event,
        status: event.status,
        summary: event.summary,
        createdAt: event.createdAt,
      }));
  },
});

export const getByIdempotencyKey = internalQuery({
  args: { idempotencyKey: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
  },
});

export const claim = internalMutation({
  args: {
    requestId: v.optional(v.id("requests")),
    kind: kindValidator,
    event: v.string(),
    summary: v.string(),
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    const decision = decideClaim(
      existing ? { status: existing.status } : null,
    );
    const now = Date.now();
    if (decision.action === "duplicate") {
      return { claimed: false, duplicate: true };
    }
    if (decision.action === "retry" && existing) {
      await ctx.db.patch(existing._id, {
        status: "queued",
        summary: args.summary,
        updatedAt: now,
      });
      return { claimed: true, duplicate: false };
    }
    await ctx.db.insert("automationEvents", {
      requestId: args.requestId,
      kind: args.kind,
      event: args.event,
      status: "queued",
      summary: args.summary,
      idempotencyKey: args.idempotencyKey,
      createdAt: now,
      updatedAt: now,
    });
    return { claimed: true, duplicate: false };
  },
});

export const complete = internalMutation({
  args: {
    idempotencyKey: v.string(),
    status: statusValidator,
    summary: v.string(),
    requestId: v.optional(v.id("requests")),
    kind: v.optional(kindValidator),
    event: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    const now = Date.now();
    if (!existing) {
      await ctx.db.insert("automationEvents", {
        requestId: args.requestId,
        kind: args.kind ?? "notification",
        event: args.event ?? "status",
        status: args.status,
        summary: args.summary,
        idempotencyKey: args.idempotencyKey,
        createdAt: now,
        updatedAt: now,
      });
      return { duplicate: false };
    }
    if (existing.status === "sent" && args.status === "sent") {
      return { duplicate: true };
    }
    await ctx.db.patch(existing._id, {
      status: args.status,
      summary: args.summary,
      updatedAt: now,
    });
    return { duplicate: false };
  },
});
