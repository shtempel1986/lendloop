import { describe, expect, it } from "vitest";
import {
  assertNoPrivateFields,
  projectPublicTool,
} from "../convex/lib/projection";

describe("public query projection", () => {
  it("returns only name and category", () => {
    const projected = projectPublicTool({
      name: "Circular saw",
      category: "power tools",
    });
    expect(projected).toEqual({
      name: "Circular saw",
      category: "power tools",
    });
    expect(Object.keys(projected).sort()).toEqual(["category", "name"]);
  });

  it("flags private fields if they leak into a public record", () => {
    expect(() =>
      assertNoPrivateFields(
        { name: "Drill", category: "power tools", ownerId: "secret" },
        ["ownerId", "email", "description"],
      ),
    ).toThrow(/ownerId/);
  });
});
