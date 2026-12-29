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
  borrowerDisplayName: string;
};

export default function IncomingPage() {
  const loans = useQuery(api.requests.listIncoming, {}) as Loan[] | undefined;
  const decide = useMutation(api.requests.decide);
  const markReturned = useMutation(api.requests.markReturned);

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Incoming requests</h1>
      {loans === undefined ? (
        <p className="text-muted">Loading incoming requests…</p>
      ) : loans.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card px-5 py-8 text-muted">
          No one has requested your tools yet.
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
                    {loan.borrowerDisplayName} · {loan.startDate} → {loan.endDate}{" "}
                    · {loan.status}
                    {loan.overdue ? " · overdue" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {loan.status === "pending" ? (
                    <>
                      <button
                        className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
                        onClick={() =>
                          void decide({
                            requestId: loan.id,
                            decision: "approved",
                          })
                        }
                      >
                        Approve
                      </button>
                      <button
                        className="rounded-full border border-line px-4 py-2 text-sm"
                        onClick={() =>
                          void decide({
                            requestId: loan.id,
                            decision: "declined",
                          })
                        }
                      >
                        Decline
                      </button>
                    </>
                  ) : null}
                  {loan.status === "approved" ? (
                    <button
                      className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
                      onClick={() => void markReturned({ requestId: loan.id })}
                    >
                      Mark returned
                    </button>
                  ) : null}
                </div>
              </div>
              <ActivityList requestId={loan.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
