import { describe, expect, it } from "vitest";

import { adhkarDailyWird, allAdhkar, normalizeArabic, searchAdhkar } from "@/lib/adhkar";

describe("adhkar search and wird", () => {
  it("matches a dhikr without its diacritics", () => {
    const results = searchAdhkar("سبحان");
    expect(results.length).toBeGreaterThan(0);
    expect(normalizeArabic("سُبْحَانَ اللَّهِ")).toContain("سبحان");
  });

  it("returns everything for an empty query", () => {
    expect(searchAdhkar("").length).toBe(allAdhkar().length);
    expect(searchAdhkar("").length).toBeGreaterThan(10);
  });

  it("counts the daily wird across all periods", () => {
    const items = allAdhkar();
    const wird = adhkarDailyWird({});
    expect(wird.done).toBe(0);
    expect(wird.total).toBe(items.length);
    expect(wird.ratio).toBe(0);
  });
});
