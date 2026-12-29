"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ActivityList } from "@/components/activity-list";

type Loan = {
  id: Id<"requests">;
  toolId: Id<"tools">;
  toolName: string;
  startDate: string;
  endDate: string;
  status: string;
  overdue: boolean;
  borrowerDisplayName: string;
  lenderDisplayName: string;
};

type Member = {
  id: Id<"users">;
  displayName: string;
  role: string;
  trustedLender: boolean;
};

type ToolRow = {
  id: Id<"tools">;
  name: string;
  ownerDisplayName: string;
};

export default function AdminPage() {
  const me = useQuery(api.users.current, {});
  const isAdmin = me?.role === "admin";
  const loans = useQuery(api.requests.adminList, isAdmin ? {} : "skip") as
    | Loan[]
    | undefined;
  const members = useQuery(api.users.adminList, isAdmin ? {} : "skip") as
    | Member[]
    | undefined;
  const tools = useQuery(api.tools.list, isAdmin ? {} : "skip") as
    | ToolRow[]
    | undefined;
  const setTrusted = useMutation(api.users.setTrustedLender);
  const removeListing = useMutation(api.tools.remove);

  if (me === undefined) {
    return <p className="text-muted">Loading admin tools…</p>;
  }
  if (me?.role !== "admin") {
    return (
      <p className="rounded-2xl border border-line bg-card px-5 py-8 text-muted">
        Admin access is required for this view. Authorization is enforced in
        Convex, not only in the UI.
      </p>
    );
  }

  return (
    <section className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="text-sm text-muted">
          Review every loan, remove listings, and mark trusted lenders.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-xl font-semibold">All loans</h2>
        {loans === undefined ? (
          <p className="text-muted">Loading loans…</p>
        ) : (
          <ul className="space-y-3">
            {loans.map((loan) => (
              <li
                key={loan.id}
                className="space-y-2 rounded-2xl border border-line bg-card p-5"
              >
                <p className="font-semibold">{loan.toolName}</p>
                <p className="text-sm text-muted">
                  {loan.borrowerDisplayName} borrowed from {loan.lenderDisplayName}{" "}
                  · {loan.startDate} → {loan.endDate} · {loan.status}
                  {loan.overdue ? " · overdue" : ""}
                </p>
                <ActivityList requestId={loan.id} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-xl font-semibold">Listings</h2>
        <ul className="space-y-2">
          {(tools ?? []).map((tool) => (
            <li
              key={tool.id}
              className="flex items-center justify-between rounded-2xl border border-line bg-card px-5 py-3"
            >
              <span>
                {tool.name}{" "}
                <span className="text-sm text-muted">
                  · {tool.ownerDisplayName}
                </span>
              </span>
              <button
                className="rounded-full border border-line px-3 py-1.5 text-sm text-warn"
                onClick={() => void removeListing({ toolId: tool.id })}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-3">
        <h2 className="text-xl font-semibold">Members</h2>
        <ul className="space-y-2">
          {(members ?? []).map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between rounded-2xl border border-line bg-card px-5 py-3"
            >
              <span>
                {member.displayName}{" "}
                <span className="text-sm text-muted">· {member.role}</span>
                {member.trustedLender ? (
                  <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                    Trusted Lender
                  </span>
                ) : null}
              </span>
              <button
                className="rounded-full border border-line px-3 py-1.5 text-sm"
                onClick={() =>
                  void setTrusted({
                    userId: member.id,
                    trustedLender: !member.trustedLender,
                  })
                }
              >
                {member.trustedLender ? "Remove trusted" : "Mark trusted"}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
