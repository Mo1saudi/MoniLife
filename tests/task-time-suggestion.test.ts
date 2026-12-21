import { describe, expect, it } from "vitest";

import { suggestTaskTime } from "../lib/task-time-suggestion";

describe("task time suggestion", () => {
  it("never suggests a time that already passed", () => {
    const now = new Date(2026, 11, 21, 14, 10, 0);
    const at = suggestTaskTime(now, []);
    expect(at.getTime()).toBeGreaterThan(now.getTime());
  });

  it("stays inside the working day and skips a busy slot", () => {
    const now = new Date(2026, 11, 21, 9, 5, 0);
    const busy = [{ at: new Date(2026, 11, 21, 10, 0, 0).toISOString() }];
    const at = suggestTaskTime(now, busy);
    expect(at.getHours()).toBeGreaterThanOrEqual(8);
    expect(at.getHours()).toBeLessThanOrEqual(21);
    expect(at.getHours()).not.toBe(10);
  });

  it("moves to tomorrow morning when the day is over", () => {
    const now = new Date(2026, 11, 21, 22, 30, 0);
    const at = suggestTaskTime(now, []);
    expect(at.getDate()).toBe(22);
    expect(at.getHours()).toBe(8);
  });
});
