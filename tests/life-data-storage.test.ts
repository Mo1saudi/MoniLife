import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => disk.get(key) ?? null,
    setItem: async (key: string, value: string) => { disk.set(key, value); },
  },
}));
import { loadOmniLifeData, omniLifeDataStorageKey, saveOmniLifeData } from "../lib/life-data-storage";

const old = { tasks: [{ id: "one", done: true }], habits: [{ id: "two", streak: 21 }],
  ideas: [], subscriptions: [{ id: "three", amount: 1500 }], contacts: [],
  wealthAccounts: [], savingsGoals: [], wealthSnapshots: [], habitCompletionCounts: { two: 1 }, dailyEnergy: "low", dailyMood: "good" };

describe("reading pre-upgrade account data", () => {
  beforeEach(() => disk.clear());
  it("keeps tasks, habits and finance under the existing case-normalized key", async () => {
    disk.set(omniLifeDataStorageKey("owner@example.test"), JSON.stringify({ ...old, futureField: 123 }));
    const restored = await loadOmniLifeData(" Owner@Example.Test ");
    expect(restored).toMatchObject({ ...old, futureField: 123 });
    await saveOmniLifeData("owner@example.test", restored!);
    expect(await loadOmniLifeData("owner@example.test")).toEqual(restored);
    expect(await loadOmniLifeData("another@example.test")).toBeNull();
  });
  it("keeps intentionally empty lists, and never treats unreadable data as missing", async () => {
    const key = omniLifeDataStorageKey("owner@example.test");
    disk.set(key, JSON.stringify({ tasks: [], habits: [], ideas: [], subscriptions: [] }));
    expect(await loadOmniLifeData("owner@example.test")).toMatchObject({ tasks: [], habits: [], subscriptions: [] });
    disk.set(key, "broken");
    await expect(loadOmniLifeData("owner@example.test")).rejects.toThrow("unreadable");
    expect(disk.get(key)).toBe("broken");
  });
});
