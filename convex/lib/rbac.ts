export type Role = "admin" | "user";

export type Actor = {
  userId: string;
  role: Role;
};

export function isAdmin(actor: Actor): boolean {
  return actor.role === "admin";
}

export function canManageListing(actor: Actor, ownerId: string): boolean {
  return isAdmin(actor) || actor.userId === ownerId;
}

export function canEditOwnListing(actor: Actor, ownerId: string): boolean {
  return actor.userId === ownerId;
}

export function canDeleteListing(actor: Actor, ownerId: string): boolean {
  return isAdmin(actor) || actor.userId === ownerId;
}

export function canDecideRequest(actor: Actor, lenderId: string): boolean {
  return actor.userId === lenderId;
}

export function canMarkReturned(
  actor: Actor,
  lenderId: string,
  borrowerId: string,
): boolean {
  return actor.userId === lenderId || actor.userId === borrowerId;
}

export function canViewRequest(
  actor: Actor,
  lenderId: string,
  borrowerId: string,
): boolean {
  return (
    isAdmin(actor) ||
    actor.userId === lenderId ||
    actor.userId === borrowerId
  );
}

export function canViewAllLoans(actor: Actor): boolean {
  return isAdmin(actor);
}

export function canMarkTrustedLender(actor: Actor): boolean {
  return isAdmin(actor);
}

export function canBorrowTool(actor: Actor, ownerId: string): boolean {
  return actor.userId !== ownerId;
}

export function assertAdmin(actor: Actor): void {
  if (!isAdmin(actor)) {
    throw new Error("Admin access required.");
  }
}
