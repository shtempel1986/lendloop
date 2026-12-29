"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { relativeTime } from "@/lib/format";

export function ActivityList({ requestId }: { requestId: Id<"requests"> }) {
  const events = useQuery(api.automation.listForRequest, { requestId });

  if (events === undefined) {
    return <p className="text-xs text-muted">Loading automation activity…</p>;
  }
  if (events.length === 0) {
    return <p className="text-xs text-muted">No automation activity yet.</p>;
  }

  return (
    <ul className="space-y-1">
      {events.map(
        (event: {
          id: string;
          summary: string;
          createdAt: number;
        }) => (
          <li key={event.id} className="text-xs text-muted">
            {event.summary} · {relativeTime(event.createdAt)}
          </li>
        ),
      )}
    </ul>
  );
}
