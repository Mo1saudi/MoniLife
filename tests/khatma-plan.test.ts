import { describe, expect, it } from "vitest";

import { buildKhatmaPlan, clampKhatmaDays, dailyPagesForDays, khatmaProgress, khatmaSummaryAr, nextStreak, TOTAL_QURAN_PAGES } from "@/lib/khatma-plan";

describe("khatma plan", () => {
  it("derives the daily wird from the number of days", () => {
    expect(dailyPagesForDays(3)).toBe(202);
    expect(dailyPagesForDays(40)).toBe(16);
    expect(dailyPagesForDays(30)).toBe(21);
  });

  it("keeps the plan between 3 and 40 days", () => {
    expect(clampKhatmaDays(1)).toBe(3);
    expect(clampKhatmaDays(99)).toBe(40);
    expect(buildKhatmaPlan("2026-12-23", 10).dailyPages).toBe(61);
  });

  it("counts days left, percent and the wird honestly", () => {
    const plan = buildKhatmaPlan("2026-12-23", 10);
    const progress = khatmaProgress(plan, 122, "2026-12-24");
    expect(progress.percent).toBeCloseTo(20.2, 1);
    expect(progress.daysLeft).toBe(9);
    expect(progress.targetToday).toBe(122);
    expect(progress.onTrack).toBe(true);
    expect(progress.remainingPages).toBe(TOTAL_QURAN_PAGES - 122);
  });

  it("builds a streak across consecutive days only", () => {
    expect(nextStreak("2026-12-22", "2026-12-23", 4)).toBe(5);
    expect(nextStreak("2026-12-23", "2026-12-23", 4)).toBe(4);
    expect(nextStreak("2026-12-20", "2026-12-23", 9)).toBe(1);
    expect(nextStreak(null, "2026-12-23", 0)).toBe(1);
  });
});

describe("khatma summary wording", () => {
  it("does not call a fresh start late", () => {
    const plan = buildKhatmaPlan("2026-12-23", 30);
    const progress = khatmaProgress(plan, 0, "2026-12-23");
    expect(khatmaSummaryAr(progress, plan.dailyPages)).toContain("لسه ما بدأتش");
  });

  it("calls it late only after a full missed day", () => {
    const plan = buildKhatmaPlan("2026-12-20", 30);
    const progress = khatmaProgress(plan, 0, "2026-12-23");
    expect(khatmaSummaryAr(progress, plan.dailyPages)).toContain("متأخر");
  });
});
