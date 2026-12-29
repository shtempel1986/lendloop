import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  displayNameFromIdentity,
  getIdentityOrThrow,
  getUserByIdentity,
  requireActor,
  roleForIdentity,
} from "./lib/auth";
import { canMarkTrustedLender } from "./lib/rbac";

export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await getIdentityOrThrow(ctx);
    const existing = await getUserByIdentity(ctx, identity.tokenIdentifier);
    const displayName = displayNameFromIdentity(identity);
    const email = identity.email ?? undefined;
    const role = roleForIdentity({
      clerkUserId: identity.subject,
      email,
      existingRole: existing?.role,
    });

    if (existing) {
      await ctx.db.patch(existing._id, {
        displayName,
        email,
        role,
      });
      return existing._id;
    }

    return await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      clerkUserId: identity.subject,
      displayName,
      email,
      role,
      trustedLender: false,
    });
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return null;
    }
    const user = await getUserByIdentity(ctx, identity.tokenIdentifier);
    if (!user) {
      return null;
    }
    return {
      displayName: user.displayName,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

export const adminList = query({
  args: {},
  handler: async (ctx) => {
    const { actor } = await requireActor(ctx);
    if (!canMarkTrustedLender(actor)) {
      throw new Error("Admin access required.");
    }
    const users = await ctx.db.query("users").collect();
    return users.map((user) => ({
      id: user._id,
      displayName: user.displayName,
      role: user.role,
      trustedLender: user.trustedLender,
    }));
  },
});

export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    trustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { actor } = await requireActor(ctx);
    if (!canMarkTrustedLender(actor)) {
      throw new Error("Admin access required.");
    }
    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new Error("User not found.");
    }
    await ctx.db.patch(user._id, { trustedLender: args.trustedLender });
  },
});
