import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { Actor, Role } from "./rbac";

type Ctx = QueryCtx | MutationCtx;

export async function getIdentityOrThrow(ctx: Ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Sign in required.");
  }
  return identity;
}

export async function getUserByIdentity(
  ctx: Ctx,
  tokenIdentifier: string,
): Promise<Doc<"users"> | null> {
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const identity = await getIdentityOrThrow(ctx);
  const user = await getUserByIdentity(ctx, identity.tokenIdentifier);
  if (!user) {
    throw new Error("User profile is not synced yet.");
  }
  return user;
}

export function actorFromUser(user: Doc<"users">): Actor {
  return { userId: user._id, role: user.role };
}

export async function requireActor(
  ctx: Ctx,
): Promise<{ user: Doc<"users">; actor: Actor }> {
  const user = await requireUser(ctx);
  return { user, actor: actorFromUser(user) };
}

export function parseAdminClerkIds(raw: string | undefined): Set<string> {
  if (!raw) {
    return new Set();
  }
  return new Set(
    raw
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function parseAdminEmails(raw: string | undefined): Set<string> {
  if (!raw) {
    return new Set();
  }
  return new Set(
    raw
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function roleForIdentity(options: {
  clerkUserId: string;
  email?: string | null;
  existingRole?: Role;
}): Role {
  const adminIds = parseAdminClerkIds(process.env.ADMIN_CLERK_USER_IDS);
  const adminEmails = parseAdminEmails(process.env.ADMIN_EMAILS);
  if (adminIds.has(options.clerkUserId)) {
    return "admin";
  }
  if (options.email && adminEmails.has(options.email.toLowerCase())) {
    return "admin";
  }
  return options.existingRole ?? "user";
}

export function displayNameFromIdentity(identity: {
  name?: string | null;
  givenName?: string | null;
  nickname?: string | null;
}): string {
  const name = identity.name?.trim() || identity.givenName?.trim();
  if (name) {
    return name.slice(0, 80);
  }
  if (identity.nickname?.trim()) {
    return identity.nickname.trim().slice(0, 80);
  }
  return "Neighbor";
}

export async function loadUserOrThrow(
  ctx: Ctx,
  userId: Id<"users">,
): Promise<Doc<"users">> {
  const user = await ctx.db.get(userId);
  if (!user) {
    throw new Error("User not found.");
  }
  return user;
}
