import { describe, expect, it } from "vitest";

import { habitMomentum, habitMomentumCopy, habitWeek, habitWeekStats, smallestStep, weekdayName } from "../lib/habit-psychology";

const today = new Date(2026, 11, 15, 12, 0, 0);

function habit(overrides: Partial<Parameters<typeof habitMomentum>[0]> = {}) {
  return { id: "h1", title: "صلاة الفجر", streak: 5, lastCompletedAt: new Date(2026, 11, 15, 6, 0, 0).toISOString(), ...overrides };
}

describe("habit psychology", () => {
  it("marks the last streak days as done and today as done once it is logged", () => {
    const week = habitWeek(habit(), today);
    expect(week).toHaveLength(7);
    expect(week[6].state).toBe("done");
    expect(week.filter((day) => day.state === "done")).toHaveLength(5);
  });

  it("offers a comeback instead of a failure after a missed day", () => {
    const momentum = habitMomentum(habit({ lastCompletedAt: new Date(2026, 11, 12, 6, 0, 0).toISOString() }), today);
    expect(momentum.kind).toBe("comeback");
    if (momentum.kind === "comeback") expect(momentum.missedDays).toBe(2);
    expect(habitMomentumCopy(momentum, true).title).toBe("يوم فاتك؟ عادي");
  });

  it("celebrates a finished day and names tomorrow", () => {
    const copy = habitMomentumCopy(habitMomentum(habit(), today), true);
    expect(copy.title).toBe("خلصت!");
    expect(copy.body).toContain("٦");
  });

  it("keeps the next milestone in view while a streak is running", () => {
    const momentum = habitMomentum(habit({ lastCompletedAt: new Date(2026, 11, 14, 6, 0, 0).toISOString() }), today);
    expect(momentum.kind).toBe("steady");
    if (momentum.kind === "steady") expect(momentum.nextMilestone).toBe(7);
  });

  it("turns a prayer habit into a step small enough to start", () => {
    expect(smallestStep(habit(), true)).toContain("ركعتين");
    expect(smallestStep({ ...habit(), title: "مشي الصباح" }, true)).toContain("٥ دقايق");
  });

  it("summarises the week without counting the same day twice", () => {
    const stats = habitWeekStats([habit(), habit({ id: "h2", streak: 9 })], today);
    expect(stats.completedOf7).toBe(7);
    expect(stats.longestStreak).toBe(9);
    expect(weekdayName(stats.bestWeekday ?? 0, true)).toBeTruthy();
  });
});
