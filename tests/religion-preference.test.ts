import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
    multiRemove: vi.fn(async (keys: string[]) => { keys.forEach((key) => store.delete(key)); }),
  },
}));

const {
  clearReligionPreference,
  dismissReligionStep,
  isReligionStepDismissed,
  loadReligionChoice,
  religionLabel,
  saveReligionChoice,
  showsReligiousFeatures,
} = await import("../lib/religion-preference");

describe("religion preference", () => {
  beforeEach(() => store.clear());

  it("keeps each account's answer separate and case-insensitive", async () => {
    await saveReligionChoice("Mohamed@Example.com ", "muslim");
    expect(await loadReligionChoice("mohamed@example.com")).toBe("muslim");
    expect(await loadReligionChoice("someone@example.com")).toBeNull();
  });

  it("only shows religious features for a Muslim answer", async () => {
    expect(showsReligiousFeatures(null)).toBe(false);
    expect(showsReligiousFeatures("christian")).toBe(false);
    expect(showsReligiousFeatures("other")).toBe(false);
    expect(showsReligiousFeatures("undisclosed")).toBe(false);
    expect(showsReligiousFeatures("muslim")).toBe(true);
  });

  it("remembers that the question was skipped instead of asking again", async () => {
    expect(await isReligionStepDismissed("a@b.com")).toBe(false);
    await dismissReligionStep("a@b.com");
    expect(await isReligionStepDismissed("a@b.com")).toBe(true);
    expect(await loadReligionChoice("a@b.com")).toBeNull();
    expect(showsReligiousFeatures(await loadReligionChoice("a@b.com"))).toBe(false);
  });

  it("ignores a corrupted stored value", async () => {
    store.set("omni-life:religion:a@b.com", "something-else");
    expect(await loadReligionChoice("a@b.com")).toBeNull();
  });

  it("labels the stored answer and clears it on reset", async () => {
    await saveReligionChoice("a@b.com", "undisclosed");
    expect(religionLabel("undisclosed", true)).toBe("أفضل عدم الإجابة");
    expect(religionLabel(null, true)).toBe("مش محددة");
    await clearReligionPreference("a@b.com");
    expect(await loadReligionChoice("a@b.com")).toBeNull();
  });
});
