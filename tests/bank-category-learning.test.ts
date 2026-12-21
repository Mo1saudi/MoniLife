import { describe, expect, it } from "vitest";

import { merchantKey, preferredCategory, resolveCategory, type LearnedMap } from "../lib/bank-category-learning";

describe("bank category learning", () => {
  it("keys the same merchant the same way whatever the message prints around it", () => {
    expect(merchantKey("STARBUCKS 1234")).toBe(merchantKey("starbucks"));
    expect(merchantKey("كارفور - ٥٥٥٥")).toBe(merchantKey("كارفور"));
    expect(merchantKey("")).toBe("");
  });

  it("returns the rule category when the user never corrected that merchant", () => {
    const map: LearnedMap = {};
    expect(preferredCategory("uber", map)).toBeNull();
    expect(resolveCategory("uber", "transport", map)).toEqual({ category: "transport", learned: false });
  });

  it("puts the user's own correction ahead of the rule", () => {
    const map: LearnedMap = { starbucks: { category: "food", count: 2, at: "2026-12-21T10:00:00.000Z" } };
    expect(resolveCategory("Starbucks 1234", "entertainment", map)).toEqual({ category: "food", learned: true });
  });
});
