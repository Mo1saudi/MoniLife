import { describe, expect, it } from "vitest";

import { angleDelta, isAligned, needleRotation } from "../lib/qibla-geometry";

describe("live qibla compass", () => {
  it("measures the shortest turn across north", () => {
    expect(angleDelta(359, 1)).toBe(2);
    expect(angleDelta(1, 359)).toBe(-2);
    expect(angleDelta(90, 270)).toBe(180);
  });

  it("counts as aligned only inside three degrees", () => {
    expect(isAligned(136, 137.5)).toBe(true);
    expect(isAligned(136, 139)).toBe(true);
    expect(isAligned(136, 139.5)).toBe(false);
    expect(isAligned(2, 359)).toBe(true);
    expect(isAligned(null, 136)).toBe(false);
  });

  it("turns the needle by the difference between the phone and the qibla", () => {
    expect(needleRotation(100, 136)).toBe(36);
    expect(needleRotation(200, 136)).toBe(296);
    expect(needleRotation(null, 136)).toBe(136);
  });
});
