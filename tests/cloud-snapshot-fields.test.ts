import { describe, expect, it } from "vitest";

import { buildCloudSnapshotPayload, DEVICE_ONLY_FIELDS } from "../lib/life-data-storage";

const base = { tasks: [], habits: [], ideas: [], subscriptions: [], habitCompletionCounts: {}, dailyEnergy: "high", dailyMood: "good" };

describe("cloud snapshot payload", () => {
  it("keeps the user's own records", () => {
    const payload = buildCloudSnapshotPayload(base, { tasks: [{ id: "t1" }] });
    expect(payload.tasks).toHaveLength(1);
    expect(payload.dailyMood).toBe("good");
  });

  it("never carries health data to the cloud", () => {
    const withHealth = { ...base, medications: [{ id: "m1" }], appointments: [{ id: "a1" }], steps: 4200, sleepMinutes: 410, waterLiters: 1.5 } as Record<string, unknown>;
    const payload = buildCloudSnapshotPayload(withHealth as never, {});
    for (const field of DEVICE_ONLY_FIELDS) expect(payload).not.toHaveProperty(field);
  });

  it("drops health fields even when they arrive in the newer state", () => {
    const payload = buildCloudSnapshotPayload(base, { steps: 9000, medications: [] } as never);
    expect(payload).not.toHaveProperty("steps");
    expect(payload).not.toHaveProperty("medications");
  });
});
