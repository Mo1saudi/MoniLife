import { describe, expect, it } from "vitest";

import { describeSleepStages, summarizeSleep } from "../lib/sleep-summary";

const night = (start: string, end: string, stages?: Array<{ stage: number; startTime: string; endTime: string }>) => ({ startTime: start, endTime: end, stages });

describe("sleep summary from Health Connect", () => {
  it("reads the duration when the source has no stages", () => {
    const summary = summarizeSleep([night("2026-12-18T23:00:00Z", "2026-12-19T06:30:00Z")]);
    expect(summary).not.toBeNull();
    expect(summary!.totalMinutes).toBe(450);
    expect(summary!.stages).toBeNull();
    expect(describeSleepStages(summary!)).toBe("المراحل مش متاحة من المصدر ده");
  });

  it("splits the stages when they exist", () => {
    const summary = summarizeSleep([
      night("2026-12-18T23:00:00Z", "2026-12-19T06:30:00Z", [
        { stage: 4, startTime: "2026-12-18T23:00:00Z", endTime: "2026-12-19T02:00:00Z" },
        { stage: 5, startTime: "2026-12-19T02:00:00Z", endTime: "2026-12-19T03:30:00Z" },
        { stage: 6, startTime: "2026-12-19T03:30:00Z", endTime: "2026-12-19T05:00:00Z" },
        { stage: 1, startTime: "2026-12-19T05:00:00Z", endTime: "2026-12-19T05:30:00Z" },
        { stage: 4, startTime: "2026-12-19T05:30:00Z", endTime: "2026-12-19T06:30:00Z" },
      ]),
    ]);
    expect(summary!.stages).toEqual({ awake: 30, light: 240, deep: 90, rem: 90, asleep: 0 });
    expect(summary!.asleepMinutes).toBe(420);
    expect(describeSleepStages(summary!)).toContain("عميق 1:30");
    expect(describeSleepStages(summary!)).toContain("REM 1:30");
  });

  it("picks the longest session when the phone has several", () => {
    const summary = summarizeSleep([
      night("2026-12-18T14:00:00Z", "2026-12-18T14:30:00Z"),
      night("2026-12-18T23:00:00Z", "2026-12-19T06:00:00Z"),
    ]);
    expect(summary!.totalMinutes).toBe(420);
  });

  it("returns nothing when there is no sleep at all", () => {
    expect(summarizeSleep([])).toBeNull();
    expect(summarizeSleep([night("2026-12-19T06:00:00Z", "2026-12-19T06:00:00Z")])).toBeNull();
  });
});
