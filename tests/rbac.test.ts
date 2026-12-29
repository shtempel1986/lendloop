import { describe, expect, it } from "vitest";
import {
  canBorrowTool,
  canDecideRequest,
  canDeleteListing,
  canEditOwnListing,
  canMarkReturned,
  canMarkTrustedLender,
  canViewAllLoans,
  canViewRequest,
  type Actor,
} from "../convex/lib/rbac";

const owner: Actor = { userId: "user_owner", role: "user" };
const borrower: Actor = { userId: "user_borrower", role: "user" };
const stranger: Actor = { userId: "user_stranger", role: "user" };
const admin: Actor = { userId: "user_admin", role: "admin" };

describe("RBAC helpers", () => {
  it("lets owners edit their listings and blocks everyone else, including admins", () => {
    expect(canEditOwnListing(owner, "user_owner")).toBe(true);
    expect(canEditOwnListing(stranger, "user_owner")).toBe(false);
    expect(canEditOwnListing(admin, "user_owner")).toBe(false);
  });

  it("lets owners and admins delete listings", () => {
    expect(canDeleteListing(owner, "user_owner")).toBe(true);
    expect(canDeleteListing(admin, "user_owner")).toBe(true);
    expect(canDeleteListing(stranger, "user_owner")).toBe(false);
  });

  it("lets only the lender decide a request", () => {
    expect(canDecideRequest(owner, "user_owner")).toBe(true);
    expect(canDecideRequest(borrower, "user_owner")).toBe(false);
    expect(canDecideRequest(admin, "user_owner")).toBe(false);
  });

  it("lets the lender or borrower mark a loan returned", () => {
    expect(canMarkReturned(owner, "user_owner", "user_borrower")).toBe(true);
    expect(canMarkReturned(borrower, "user_owner", "user_borrower")).toBe(true);
    expect(canMarkReturned(stranger, "user_owner", "user_borrower")).toBe(false);
    expect(canMarkReturned(admin, "user_owner", "user_borrower")).toBe(false);
  });

  it("restricts loan visibility and admin powers", () => {
    expect(canViewRequest(owner, "user_owner", "user_borrower")).toBe(true);
    expect(canViewRequest(stranger, "user_owner", "user_borrower")).toBe(false);
    expect(canViewRequest(admin, "user_owner", "user_borrower")).toBe(true);
    expect(canViewAllLoans(admin)).toBe(true);
    expect(canViewAllLoans(owner)).toBe(false);
    expect(canMarkTrustedLender(admin)).toBe(true);
    expect(canMarkTrustedLender(owner)).toBe(false);
  });

  it("prevents borrowing your own tool", () => {
    expect(canBorrowTool(owner, "user_owner")).toBe(false);
    expect(canBorrowTool(borrower, "user_owner")).toBe(true);
  });
});
