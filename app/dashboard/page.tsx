"use client";

import { useMutation, useQuery } from "convex/react";
import { FormEvent, useMemo, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { TOOL_CATEGORIES } from "@/convex/lib/constants";
import { availabilityLabel } from "@/lib/format";

type ToolRow = {
  id: Id<"tools">;
  name: string;
  category: string;
  condition: string;
  description: string;
  availability: "available" | "requested" | "on_loan" | "overdue";
  ownerDisplayName: string;
  ownerTrustedLender: boolean;
  isOwnListing: boolean;
};

export default function DashboardPage() {
  const [category, setCategory] = useState<"" | (typeof TOOL_CATEGORIES)[number]>("");
  const tools = useQuery(
    api.tools.list,
    category ? { category } : {},
  ) as ToolRow[] | undefined;
  const createRequest = useMutation(api.requests.create);
  const [activeTool, setActiveTool] = useState<Id<"tools"> | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  async function onRequest(event: FormEvent) {
    event.preventDefault();
    if (!activeTool) {
      return;
    }
    setError(null);
    try {
      await createRequest({ toolId: activeTool, startDate, endDate });
      setActiveTool(null);
      setStartDate("");
      setEndDate("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send request.");
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">All tools</h1>
          <p className="text-sm text-muted">
            Filter by category and request a date range.
          </p>
        </div>
        <label className="text-sm">
          Category
          <select
            className="mt-1 block rounded-xl border border-line bg-card px-3 py-2"
            value={category}
            onChange={(event) => setCategory(event.target.value as "" | (typeof TOOL_CATEGORIES)[number])}
          >
            <option value="">All categories</option>
            {TOOL_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      {tools === undefined ? (
        <p className="text-muted">Loading tools…</p>
      ) : tools.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card px-5 py-8 text-muted">
          No tools match this filter.
        </p>
      ) : (
        <ul className="grid gap-4">
          {tools.map((tool) => (
            <li
              key={tool.id}
              className="rounded-2xl border border-line bg-card p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{tool.name}</h2>
                    <span className="rounded-full bg-[#efe4d2] px-2.5 py-0.5 text-xs capitalize">
                      {tool.category}
                    </span>
                    <span className="rounded-full border border-line px-2.5 py-0.5 text-xs">
                      {availabilityLabel(tool.availability)}
                    </span>
                  </div>
                  <p className="text-sm text-muted">{tool.description}</p>
                  <p className="text-sm text-muted">
                    Condition: {tool.condition} · Lender: {tool.ownerDisplayName}
                    {tool.ownerTrustedLender ? (
                      <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                        Trusted Lender
                      </span>
                    ) : null}
                  </p>
                </div>
                {!tool.isOwnListing && tool.availability !== "overdue" ? (
                  <button
                    className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
                    onClick={() => {
                      setActiveTool(tool.id);
                      setError(null);
                    }}
                  >
                    Request to borrow
                  </button>
                ) : null}
              </div>
              {activeTool === tool.id ? (
                <form
                  onSubmit={onRequest}
                  className="mt-4 grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-3"
                >
                  <label className="text-sm">
                    Start
                    <input
                      required
                      type="date"
                      min={today}
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                      className="mt-1 block w-full rounded-xl border border-line px-3 py-2"
                    />
                  </label>
                  <label className="text-sm">
                    End
                    <input
                      required
                      type="date"
                      min={startDate || today}
                      value={endDate}
                      onChange={(event) => setEndDate(event.target.value)}
                      className="mt-1 block w-full rounded-xl border border-line px-3 py-2"
                    />
                  </label>
                  <div className="flex items-end gap-2">
                    <button
                      type="submit"
                      className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
                    >
                      Send request
                    </button>
                    <button
                      type="button"
                      className="rounded-full border border-line px-4 py-2 text-sm"
                      onClick={() => setActiveTool(null)}
                    >
                      Cancel
                    </button>
                  </div>
                  {error ? (
                    <p className="text-sm text-warn sm:col-span-3">{error}</p>
                  ) : null}
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
