import { describe, expect, it } from "vitest";

import { DEFAULT_WATER_REMINDER, reminderHours } from "../lib/water-reminder-schedule";
import { normalizeTextScale, textScaleFactor } from "../lib/text-scale";

describe("water reminders", () => {
  it("spreads reminders across the waking hours", () => {
    expect(reminderHours({ enabled: true, everyHours: 2, startHour: 9, endHour: 22 })).toEqual([9, 11, 13, 15, 17, 19, 21]);
  });

  it("never goes past the end hour", () => {
    const hours = reminderHours({ enabled: true, everyHours: 3, startHour: 8, endHour: 20 });
    expect(hours).toEqual([8, 11, 14, 17, 20]);
    expect(Math.max(...hours)).toBeLessThanOrEqual(20);
  });

  it("treats a broken interval as the default", () => {
    const hours = reminderHours({ ...DEFAULT_WATER_REMINDER, everyHours: 0, startHour: 9, endHour: 13 });
    expect(hours).toEqual([9, 11, 13]);
  });
});

describe("text scale", () => {
  it("falls back to normal for anything unexpected", () => {
    expect(normalizeTextScale("huge")).toBe("normal");
    expect(normalizeTextScale(undefined)).toBe("normal");
    expect(textScaleFactor("large")).toBeGreaterThan(1);
    expect(textScaleFactor("small")).toBeLessThan(1);
  });
});
