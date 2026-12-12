import { describe, expect, it } from "vitest";

import { habitDailyTarget, normalizeTaskReminderOffsets, taskReminderDate, taskReminderLimit, TASK_REMINDER_OPTIONS } from "../lib/task-habit-rules";

describe("task and habit planning rules", () => {
  it("caps new Free and Pro task reminders at three and seven unique offsets", () => {
    const choices = TASK_REMINDER_OPTIONS.map(({ id }) => id);
    expect(taskReminderLimit(false)).toBe(3);
    expect(taskReminderLimit(true)).toBe(7);
    expect(normalizeTaskReminderOffsets([...choices, choices[0]], "free")).toEqual(choices.slice(0, 3));
    expect(normalizeTaskReminderOffsets([...choices, choices[0]], "pro")).toEqual(choices.slice(0, 7));
  });

  it("adds no plan cap to Elite and keeps the existing offset timing", () => {
    const choices = TASK_REMINDER_OPTIONS.map(({ id }) => id);
    expect(taskReminderLimit("elite")).toBe(Infinity);
    expect(normalizeTaskReminderOffsets(choices, "elite")).toEqual(choices);
    const dueAt = new Date("2026-08-19T12:00:00.000Z");
    expect(taskReminderDate(dueAt, "2h").toISOString()).toBe("2026-08-19T10:00:00.000Z");
    expect(taskReminderDate(dueAt, "24h").toISOString()).toBe("2026-08-18T12:00:00.000Z");
  });

  it("requires multiple daily habit completions only for paid plans", () => {
    expect(habitDailyTarget(["2026-08-19T08:00:00.000Z", "2026-08-19T20:00:00.000Z"], false)).toBe(1);
    expect(habitDailyTarget(["2026-08-19T08:00:00.000Z", "2026-08-19T20:00:00.000Z"], true)).toBe(2);
  });
});
