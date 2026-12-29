"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { isBackendConfigured, SAMPLE_PUBLIC_TOOLS } from "@/lib/config";

function ToolTable({
  tools,
}: {
  tools: ReadonlyArray<{ name: string; category: string }>;
}) {
  if (tools.length === 0) {
    return (
      <p className="rounded-2xl border border-line bg-card px-5 py-8 text-muted">
        No tools are available to borrow right now.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
      {tools.map((tool) => (
        <li
          key={`${tool.category}-${tool.name}`}
          className="flex items-center justify-between px-5 py-4"
        >
          <span className="font-medium">{tool.name}</span>
          <span className="rounded-full bg-[#efe4d2] px-3 py-1 text-sm capitalize text-muted">
            {tool.category}
          </span>
        </li>
      ))}
    </ul>
  );
}

function LivePublicBoard() {
  const tools = useQuery(api.tools.listPublic, {});
  if (tools === undefined) {
    return <p className="text-muted">Loading available tools…</p>;
  }
  return <ToolTable tools={tools} />;
}

export function PublicBoard() {
  if (!isBackendConfigured()) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">
          Sample listings for preview. Live data appears after Convex is
          connected.
        </p>
        <ToolTable tools={SAMPLE_PUBLIC_TOOLS} />
      </div>
    );
  }
  return <LivePublicBoard />;
}
