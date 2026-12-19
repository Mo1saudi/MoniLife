import { describe, expect, it } from "vitest";

import { compareMonths, monthEntries } from "../lib/month-compare";

describe("month comparison", () => {
  it("computes per-category change and the one-line sentence", () => {
    const result = compareMonths(
      [{ category: "أكل", amount: 1800 }, { category: "مواصلات", amount: 700 }, { category: "فواتير", amount: 1100 }],
      [{ category: "أكل", amount: 1200 }, { category: "مواصلات", amount: 850 }, { category: "فواتير", amount: 1100 }],
    );
    expect(result.currentTotal).toBe(3600);
    expect(result.previousTotal).toBe(3150);
    expect(result.totalChangePercent).toBe(14);
    expect(result.topRiser).toEqual({ category: "أكل", delta: 600 });
    expect(result.sentence).toContain("أعلى");
    expect(result.sentence).toContain("الأكل".slice(0, 2));
    const food = result.rows.find((row) => row.category === "أكل");
    expect(food?.changePercent).toBe(50);
    expect(food?.direction).toBe("up");
  });

  it("marks a drop as down", () => {
    const result = compareMonths([{ category: "مواصلات", amount: 500 }], [{ category: "مواصلات", amount: 800 }]);
    expect(result.rows[0].direction).toBe("down");
    expect(result.rows[0].changePercent).toBe(-37);
  });

  it("says there is nothing to compare when the previous month is empty", () => {
    const result = compareMonths([{ category: "أكل", amount: 500 }], []);
    expect(result.totalChangePercent).toBeNull();
    expect(result.sentence).toContain("أول شهر");
  });

  it("says there are no expenses at all when both months are empty", () => {
    expect(compareMonths([], []).sentence).toContain("مفيش مصروفات");
  });

  it("keeps equal totals flat", () => {
    const result = compareMonths([{ category: "فواتير", amount: 100 }], [{ category: "فواتير", amount: 100 }]);
    expect(result.rows[0].direction).toBe("same");
    expect(result.sentence).toContain("زي الشهر");
  });
});

it("monthEntries groups one month by category and skips income", () => {
  const reference = new Date(2026, 11, 19);
  const entries = monthEntries([
    { category: "طعام", amount: 100, recordedAt: new Date(2026, 11, 2).toISOString() },
    { category: "طعام", amount: 50, recordedAt: new Date(2026, 11, 9).toISOString() },
    { category: "مواصلات", amount: 40, recordedAt: new Date(2026, 11, 4).toISOString() },
    { category: "دخل", amount: 5000, recordedAt: new Date(2026, 11, 5).toISOString(), transactionDirection: "income" },
    { category: "طعام", amount: 999, recordedAt: new Date(2026, 10, 20).toISOString() },
  ], reference, 0);
  expect(entries).toEqual([{ category: "طعام", amount: 150 }, { category: "مواصلات", amount: 40 }]);
});

it("monthEntries with -1 reads the month before", () => {
  const entries = monthEntries([{ category: "طعام", amount: 999, recordedAt: new Date(2026, 10, 20).toISOString() }], new Date(2026, 11, 19), -1);
  expect(entries).toEqual([{ category: "طعام", amount: 999 }]);
});
