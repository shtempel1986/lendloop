"use client";

import { useMutation, useQuery } from "convex/react";
import { FormEvent, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { TOOL_CATEGORIES, TOOL_CONDITIONS } from "@/convex/lib/constants";
import { availabilityLabel } from "@/lib/format";

type Listing = {
  id: Id<"tools">;
  name: string;
  category: (typeof TOOL_CATEGORIES)[number];
  condition: (typeof TOOL_CONDITIONS)[number];
  description: string;
  availability: "available" | "requested" | "on_loan" | "overdue";
};

const emptyForm = {
  name: "",
  category: "power tools" as (typeof TOOL_CATEGORIES)[number],
  condition: "good" as (typeof TOOL_CONDITIONS)[number],
  description: "",
};

export default function ListingsPage() {
  const listings = useQuery(api.tools.listMine, {}) as Listing[] | undefined;
  const createListing = useMutation(api.tools.create);
  const updateListing = useMutation(api.tools.update);
  const removeListing = useMutation(api.tools.remove);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<Id<"tools"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (editingId) {
        await updateListing({ toolId: editingId, ...form });
      } else {
        await createListing(form);
      }
      setForm(emptyForm);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save listing.");
    }
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <form
        onSubmit={onSubmit}
        className="space-y-3 rounded-2xl border border-line bg-card p-5"
      >
        <h1 className="text-2xl font-semibold">
          {editingId ? "Edit listing" : "List a tool"}
        </h1>
        <label className="block text-sm">
          Name
          <input
            required
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            className="mt-1 block w-full rounded-xl border border-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Category
          <select
            value={form.category}
            onChange={(event) =>
              setForm({
                ...form,
                category: event.target.value as Listing["category"],
              })
            }
            className="mt-1 block w-full rounded-xl border border-line px-3 py-2"
          >
            {TOOL_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Condition
          <select
            value={form.condition}
            onChange={(event) =>
              setForm({
                ...form,
                condition: event.target.value as Listing["condition"],
              })
            }
            className="mt-1 block w-full rounded-xl border border-line px-3 py-2"
          >
            {TOOL_CONDITIONS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Short description
          <textarea
            required
            value={form.description}
            onChange={(event) =>
              setForm({ ...form, description: event.target.value })
            }
            className="mt-1 block min-h-24 w-full rounded-xl border border-line px-3 py-2"
          />
        </label>
        {error ? <p className="text-sm text-warn">{error}</p> : null}
        <div className="flex gap-2">
          <button
            type="submit"
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
          >
            {editingId ? "Save changes" : "Publish listing"}
          </button>
          {editingId ? (
            <button
              type="button"
              className="rounded-full border border-line px-4 py-2 text-sm"
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm);
              }}
            >
              Cancel
            </button>
          ) : null}
        </div>
      </form>

      <div className="space-y-3">
        <h2 className="text-xl font-semibold">My listings</h2>
        {listings === undefined ? (
          <p className="text-muted">Loading listings…</p>
        ) : listings.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card px-5 py-8 text-muted">
            You have not listed a tool yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {listings.map((listing) => (
              <li
                key={listing.id}
                className="rounded-2xl border border-line bg-card p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{listing.name}</h3>
                    <p className="text-sm text-muted">
                      {listing.category} · {listing.condition} ·{" "}
                      {availabilityLabel(listing.availability)}
                    </p>
                    <p className="mt-2 text-sm">{listing.description}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="rounded-full border border-line px-3 py-1.5 text-sm"
                      onClick={() => {
                        setEditingId(listing.id);
                        setForm({
                          name: listing.name,
                          category: listing.category,
                          condition: listing.condition,
                          description: listing.description,
                        });
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="rounded-full border border-line px-3 py-1.5 text-sm text-warn"
                      onClick={() => void removeListing({ toolId: listing.id })}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
