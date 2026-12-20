import { describe, expect, it } from "vitest";

import { createHomeGuidanceProgress, dismissHomeGuidanceTip, getActiveHomeGuidanceTip, getHomeGuidanceDay, restartHomeGuidance, setHomeGuidanceEnabled } from "../lib/home-guidance";

describe("seven-day home guidance", () => {
  const start = new Date(2026, 7, 1, 10, 0, 0);

  it("selects one contextual tip for each day of the first week", () => {
    const progress = createHomeGuidanceProgress(start);
    expect(getHomeGuidanceDay(progress, new Date(2026, 7, 1, 22, 0, 0))).toBe(1);
    expect(getActiveHomeGuidanceTip(progress, new Date(2026, 7, 4, 12, 0, 0))?.id).toBe("day-4-focus");
    expect(getActiveHomeGuidanceTip(progress, new Date(2026, 7, 8, 12, 0, 0))).toBeNull();
  });

  it("keeps a dismissed tip from returning", () => {
    const progress = createHomeGuidanceProgress(start);
    const dismissed = dismissHomeGuidanceTip(progress, "day-1-priority");
    expect(getActiveHomeGuidanceTip(dismissed, new Date(2026, 7, 1, 22, 0, 0))).toBeNull();
    expect(dismissHomeGuidanceTip(dismissed, "day-1-priority")).toEqual(dismissed);
  });

  it("can be disabled and restarted from Settings", () => {
    const progress = createHomeGuidanceProgress(start);
    expect(getActiveHomeGuidanceTip(setHomeGuidanceEnabled(progress, false), new Date(2026, 7, 1, 22, 0, 0))).toBeNull();
    expect(restartHomeGuidance(new Date(2026, 7, 10, 9, 0, 0))).toEqual({ startedAt: new Date(2026, 7, 10, 9, 0, 0).toISOString(), dismissedTipIds: [], enabled: true });
  });
});
