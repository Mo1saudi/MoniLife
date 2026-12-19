import { describe, expect, it } from "vitest";

import { buildImprovements, buildReportHtml, buildReportSections, type ReportInput } from "../lib/health-report";

const base: ReportInput = {
  isArabic: true,
  now: new Date("2026-12-19T08:00:00Z"),
  tasks: { total: 10, done: 7, overdue: 2 },
  habits: { total: 4, doneToday: 3, bestStreak: 12 },
  health: { steps: 3200, sleepMinutes: 390, waterLiters: 1.2, pulse: 72 },
  money: { spentThisMonth: 4200, incomeThisMonth: 8000, currency: "ج.م" },
  worship: { prayersLogged: 4, prayersExpected: 5 },
};

describe("user report", () => {
  it("summarises every part without inventing numbers", () => {
    const sections = buildReportSections(base);
    expect(sections.map((section) => section.key)).toEqual(["tasks", "habits", "health", "money", "worship"]);
    expect(sections[0].lines[0]).toContain("7");
    expect(sections[2].lines[0]).toContain("3");
  });

  it("says «مفيش بيانات» instead of zero when a reading is missing", () => {
    const sections = buildReportSections({ ...base, health: { steps: null, sleepMinutes: null, waterLiters: null, pulse: null } });
    expect(sections[2].lines.join(" ")).toContain("مفيش بيانات");
    expect(sections[2].lines.join(" ")).not.toContain("0 خطوة");
  });

  it("builds plain improvements from the same numbers", () => {
    const tips = buildImprovements(base);
    expect(tips.some((tip) => tip.includes("مهمة عدّى وقتها"))).toBe(true);
    expect(tips.some((tip) => tip.includes("المية"))).toBe(true);
  });

  it("praises a steady week instead of inventing problems", () => {
    const tips = buildImprovements({
      ...base,
      tasks: { total: 10, done: 10, overdue: 0 },
      habits: { total: 4, doneToday: 4, bestStreak: 20 },
      health: { steps: 9000, sleepMinutes: 480, waterLiters: 2.5, pulse: 68 },
      money: { spentThisMonth: 1000, incomeThisMonth: 8000, currency: "ج.م" },
      worship: { prayersLogged: 5, prayersExpected: 5 },
    });
    expect(tips).toHaveLength(1);
    expect(tips[0]).toContain("كويس");
  });

  it("renders Arabic HTML from the right", () => {
    const html = buildReportHtml(base, buildReportSections(base), buildImprovements(base));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("إيه اللي محتاج تحسنه");
  });
});
