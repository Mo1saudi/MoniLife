import { describe, expect, it } from "vitest";

import { buildWeeklyReviewScript } from "../lib/weekly-voice-review";

describe("weekly voice review", () => {
  it("reads out money, tasks and habits, then a focus line", () => {
    const review = buildWeeklyReviewScript({ expensesEgp: 4200, topCategory: "الأكل", tasksDone: 9, tasksTotal: 12, habitsDone: 5, habitsPlanned: 7 });
    expect(review.lines[0]).toContain("4,200");
    expect(review.lines[0]).toContain("الأكل");
    expect(review.lines[1]).toContain("9");
    expect(review.focus).toContain("ركّز الأسبوع الجاي");
    expect(review.text.startsWith(review.lines[0])).toBe(true);
  });

  it("pushes tasks when the completion rate is low", () => {
    const review = buildWeeklyReviewScript({ expensesEgp: 0, topCategory: null, tasksDone: 1, tasksTotal: 10, habitsDone: 7, habitsPlanned: 7 });
    expect(review.focus).toContain("المهام");
  });

  it("pushes habits when habits slip", () => {
    const review = buildWeeklyReviewScript({ expensesEgp: 100, topCategory: "أكل", tasksDone: 10, tasksTotal: 10, habitsDone: 1, habitsPlanned: 7 });
    expect(review.focus).toContain("العادات");
  });

  it("adds sleep and steps when they exist", () => {
    const review = buildWeeklyReviewScript({ expensesEgp: 0, topCategory: null, tasksDone: 1, tasksTotal: 1, habitsDone: 1, habitsPlanned: 1, steps: 42000, sleepHours: 6.67 });
    expect(review.text).toContain("42,000");
    expect(review.text).toContain("6 ساعات");
  });

  it("speaks numbers as words so the engine does not spell them out", () => {
    const review = buildWeeklyReviewScript({ expensesEgp: 1250, topCategory: "الأكل", tasksDone: 3, tasksTotal: 7, habitsDone: 2, habitsPlanned: 7 });
    expect(review.speech).toContain("ألف وميتين وخمسين");
    expect(review.speech).toContain("تلاتة مهام");
    expect(review.speech).toContain("يومين");
    expect(review.speech).not.toMatch(/[0-9]/);
  });

  it("says so when nothing is recorded", () => {
    const review = buildWeeklyReviewScript({ expensesEgp: 0, topCategory: null, tasksDone: 0, tasksTotal: 0, habitsDone: 0, habitsPlanned: 0 });
    expect(review.text).toContain("مفيش مصروفات");
    expect(review.text).toContain("مفيش مهام");
  });
});
