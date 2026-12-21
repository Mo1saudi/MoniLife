import { describe, expect, it } from "vitest";

import { adhkarProgress, adhkarStorageKey, buildAdhkarList, suggestedAdhkarPeriod } from "../lib/adhkar";

describe("adhkar", () => {
  it("has a non-empty list with a real count for every period", () => {
    for (const period of ["morning", "evening", "prayer"] as const) {
      const items = buildAdhkarList(period);
      expect(items.length).toBeGreaterThan(3);
      for (const item of items) {
        expect(item.text.length).toBeGreaterThan(5);
        expect(item.count).toBeGreaterThan(0);
      }
    }
  });

  it("keys the counters per day, so a new day starts from zero", () => {
    const today = adhkarStorageKey("morning", new Date(2026, 11, 21, 9, 0, 0));
    const tomorrow = adhkarStorageKey("morning", new Date(2026, 11, 22, 9, 0, 0));
    expect(today).not.toBe(tomorrow);
    expect(today).toContain("2026-12-21");
    expect(today).toContain("morning");
  });

  it("counts an item as done only when its count is reached", () => {
    const items = buildAdhkarList("prayer");
    const first = items[0];
    expect(adhkarProgress(items, { [first.id]: first.count - 1 }).done).toBe(0);
    expect(adhkarProgress(items, { [first.id]: first.count }).done).toBe(1);
    expect(adhkarProgress(items, {}).ratio).toBe(0);
  });

  it("suggests the morning set before 3pm and the evening set after", () => {
    expect(suggestedAdhkarPeriod(new Date(2026, 11, 21, 9, 0, 0))).toBe("morning");
    expect(suggestedAdhkarPeriod(new Date(2026, 11, 21, 19, 0, 0))).toBe("evening");
  });
});
