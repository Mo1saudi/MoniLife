import { parseCampaignNotification } from "../lib/notification-routing";
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
  },
}));

const {
  isNotificationSection,
  normalizeNotificationSection,
  parseMutedSections,
  sectionForCategory,
  serializeMutedSections,
  isSectionDeliverable,
  notificationSectionLabel,
  notificationSectionScreen,
} = await import("../shared/notification-sections");
const { loadMutedSections, saveMutedSections, sectionAllowed, toggleMutedSection } = await import("../lib/notification-sections");

describe("notification sections", () => {
  beforeEach(() => store.clear());

  it("falls back to the other section for unknown values", () => {
    expect(normalizeNotificationSection("promotion")).toBe("other");
    expect(normalizeNotificationSection(null)).toBe("other");
    expect(isNotificationSection("habits")).toBe(true);
    expect(isNotificationSection("finance")).toBe(false);
  });

  it("maps the older categories onto sections", () => {
    expect(sectionForCategory("habit_tip")).toBe("habits");
    expect(sectionForCategory("task_tip")).toBe("tasks");
    expect(sectionForCategory("announcement")).toBe("other");
  });

  it("keeps only real sections and never repeats one", () => {
    expect(parseMutedSections("tasks, habits ,tasks,junk")).toEqual(["tasks", "habits"]);
    expect(parseMutedSections(["habits", "other", "nope"])).toEqual(["habits", "other"]);
    expect(serializeMutedSections(["tasks", "tasks"])).toBe("tasks");
  });

  it("mutes one section without touching the others", () => {
    const muted = ["habits"] as const;
    expect(isSectionDeliverable("tasks", [...muted])).toBe(true);
    expect(isSectionDeliverable("habits", [...muted])).toBe(false);
    expect(isSectionDeliverable("relationships", [...muted])).toBe(true);
  });

  it("stores the mute list per account", async () => {
    await saveMutedSections("A@Example.com", ["habits"]);
    expect(await loadMutedSections("a@example.com")).toEqual(["habits"]);
    expect(await loadMutedSections("someone@else.com")).toEqual([]);
    expect(await sectionAllowed("a@example.com", "habits")).toBe(false);
    expect(await sectionAllowed("a@example.com", "tasks")).toBe(true);
  });

  it("toggles a section back on", async () => {
    await toggleMutedSection("a@b.com", "relationships", true);
    expect(await loadMutedSections("a@b.com")).toEqual(["relationships"]);
    await toggleMutedSection("a@b.com", "relationships", false);
    expect(await loadMutedSections("a@b.com")).toEqual([]);
  });

  it("labels sections in both languages", () => {
    expect(notificationSectionLabel("tasks", true)).toBe("مهام");
    expect(notificationSectionLabel("habits", false)).toBe("Habits");
  });
});

describe("campaign notification cards", () => {
  it("reads one card from a campaign push whatever its section", () => {
    const card = parseCampaignNotification({ campaignId: 12, section: "habits", campaignTitle: "تذكير عادة", campaignBody: "مشي الصباح", category: "habit_tip" });
    expect(card).toMatchObject({ campaignId: 12, title: "تذكير عادة", body: "مشي الصباح", section: "habits", externalUrl: null });
  });

  it("keeps the external link when the administrator attached one", () => {
    expect(parseCampaignNotification({ campaignId: 5, section: "other", campaignTitle: "عرض", campaignBody: "خصم", externalUrl: "https://example.com/offer" })?.externalUrl).toBe("https://example.com/offer");
  });

  it("ignores pushes that are not campaigns", () => {
    expect(parseCampaignNotification({ target: { kind: "task", id: "t1" } })).toBeNull();
    expect(parseCampaignNotification({ campaignId: 0, campaignTitle: "x" })).toBeNull();
  });

  it("routes a tap with no link to the notification's own section", () => {
    expect(notificationSectionScreen("tasks")).toBe("tasks");
    expect(notificationSectionScreen("habits")).toBe("habits");
    expect(notificationSectionScreen("relationships")).toBe("relationships");
    expect(notificationSectionScreen("other")).toBe("notifications");
  });
});
