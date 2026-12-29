import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = [
  "request-notification.json",
  "overdue-reminders.json",
  "error-workflow.json",
];

describe("exported n8n workflows", () => {
  it("exist, parse, and contain no embedded secrets", () => {
    for (const file of files) {
      const raw = readFileSync(join("n8n/workflows", file), "utf8");
      const workflow = JSON.parse(raw) as { name: string; nodes: unknown[] };
      expect(workflow.name.length).toBeGreaterThan(0);
      expect(workflow.nodes.length).toBeGreaterThan(0);
      expect(raw).not.toMatch(/sk_live|sk_test_[A-Za-z0-9]{10,}/);
      expect(raw).not.toMatch(/pk_live|pk_test_[A-Za-z0-9]{10,}/);
      expect(raw.toLowerCase()).not.toContain("pl@");
      expect(raw).not.toMatch(/LENDLOOP_HMAC_SECRET\s*[:=]\s*['\"][^'\"]+['\"]/);
    }
  });
});
