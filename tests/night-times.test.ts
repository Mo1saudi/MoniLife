import { describe, expect, it } from "vitest";

import { clockLabel, nightTimes } from "@/lib/night-times";

describe("night times", () => {
  it("splits the night from maghrib to fajr", () => {
    const maghrib = new Date(2026, 11, 23, 17, 2, 0);
    const fajr = new Date(2026, 11, 24, 5, 18, 0);
    const { midnight, lastThird } = nightTimes(maghrib, fajr);
    expect(midnight && clockLabel(midnight, true)).toBe("11:10 م");
    expect(lastThird && clockLabel(lastThird, true)).toBe("1:13 ص");
  });

  it("returns nothing without both ends", () => {
    expect(nightTimes(null, new Date())).toEqual({ midnight: null, lastThird: null });
  });

  it("rolls the fajr into the next day when needed", () => {
    const maghrib = new Date(2026, 11, 23, 22, 0, 0);
    const fajr = new Date(2026, 11, 23, 5, 0, 0);
    const { midnight } = nightTimes(maghrib, fajr);
    expect(midnight && midnight.getDate()).toBe(24);
  });
});
