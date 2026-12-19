import { it, expect } from "vitest";
import { addTrackedSeconds, elapsedSeconds, formatTrackedTime, totalTrackedSeconds } from "@/lib/time-tracking";

it("formats tracked time with Latin digits", () => {
  expect(formatTrackedTime(0)).toBe("00:00");
  expect(formatTrackedTime(90)).toBe("01:30");
  expect(formatTrackedTime(3671)).toBe("1:01:11");
  expect(formatTrackedTime(undefined)).toBe("00:00");
});

it("adds a session to what is already tracked and never goes negative", () => {
  expect(addTrackedSeconds(120, 60)).toBe(180);
  expect(addTrackedSeconds(undefined, 60)).toBe(60);
  expect(addTrackedSeconds(120, -50)).toBe(120);
});

it("elapsed time comes from the clock", () => {
  expect(elapsedSeconds(1000, 61000)).toBe(60);
  expect(elapsedSeconds(Number.NaN)).toBe(0);
});

it("totals the day across tasks", () => {
  expect(totalTrackedSeconds([{ timeSpentSeconds: 60 }, {}, { timeSpentSeconds: 90 }])).toBe(150);
});
