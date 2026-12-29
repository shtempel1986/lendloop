"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ActivityList } from "@/components/activity-list";

type Loan = {
  id: Id<"requests">;
  toolName: string;
  startDate: string;
  endDate: string;
  status: string;
  overdue: boolean;
  lenderDisplayName: string;
  lenderTrusted: boolean;
};

export default function MyRequestsPage() {
  const loans = useQuery(api.requests.listMine, {}) as Loan[] | undefined;
  const markReturned = useMutation(api.requests.markReturned);

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">My requests</h1>
      {loans === undefined ? (
        <p className="text-muted">Loading requests…</p>
      ) : loans.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card px-5 py-8 text-muted">
          You have not requested a tool yet.
        </p>
      ) : (
        <ul className="space-y-3">
          {loans.map((loan) => (
            <li
              key={loan.id}
              className="space-y-3 rounded-2xl border border-line bg-card p-5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="font-semibold">{loan.toolName}</h2>
                  <p className="text-sm text-muted">
                    {loan.startDate} → {loan.endDate} · {loan.status}
                    {loan.overdue ? " · overdue" : ""}
                  </p>
                  <p className="text-sm text-muted">
                    Lender: {loan.lenderDisplayName}
                    {loan.lenderTrusted ? (
                      <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                        Trusted Lender
                      </span>
                    ) : null}
                  </p>
                </div>
                {loan.status === "approved" ? (
                  <button
                    className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
                    onClick={() => void markReturned({ requestId: loan.id })}
                  >
                    Mark returned
                  </button>
                ) : null}
              </div>
              <ActivityList requestId={loan.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
