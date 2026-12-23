import { describe, expect, it } from "vitest";

import { beadIndex, completedRounds, DEFAULT_WIRD, localDateKey, roundIndex, wirdLeft, wirdProgress } from "@/lib/tasbeeh";

describe("tasbeeh maths", () => {
  it("puts the current bead at 15 when the day total is 312", () => {
    expect(beadIndex(312)).toBe(15);
    expect(completedRounds(312)).toBe(9);
    expect(roundIndex(312)).toBe(0);
  });

  it("wraps the bead every 33 and the round every 3", () => {
    expect(beadIndex(33)).toBe(0);
    expect(roundIndex(33)).toBe(1);
    expect(roundIndex(99)).toBe(0);
  });

  it("keeps the wird arithmetic honest", () => {
    expect(wirdLeft(312, DEFAULT_WIRD)).toBe(188);
    expect(wirdLeft(600, DEFAULT_WIRD)).toBe(0);
    expect(wirdProgress(312, DEFAULT_WIRD)).toBeCloseTo(0.624, 3);
  });

  it("formats a local day key", () => {
    expect(localDateKey(new Date(2026, 11, 23))).toBe("2026-12-23");
  });
});
