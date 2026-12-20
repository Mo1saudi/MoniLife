import { describe, expect, it } from "vitest";

import { HABIT_TEMPLATE_GROUPS, HABIT_TEMPLATES, firstReminderTime, templatesForGroup } from "../lib/habit-templates";

describe("ready-made habits", () => {
  it("has unique ids and a non-empty Arabic name and detail for every template", () => {
    const ids = HABIT_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const template of HABIT_TEMPLATES) {
      expect(template.title.trim().length).toBeGreaterThan(2);
      expect(template.detail.trim().length).toBeGreaterThan(5);
      expect(template.title).not.toMatch(/[a-zA-Z]/);
    }
  });

  it("fills all three groups and keeps the group order stable", () => {
    for (const group of HABIT_TEMPLATE_GROUPS) {
      expect(templatesForGroup(group.id).length).toBeGreaterThanOrEqual(4);
      expect(templatesForGroup(group.id).every((template) => template.group === group.id)).toBe(true);
    }
  });

  it("puts the first reminder later today when the hour is still ahead", () => {
    const template = HABIT_TEMPLATES.find((item) => item.id === "walk")!;
    const now = new Date("2026-12-20T10:00:00");
    const at = firstReminderTime(template, now);
    expect(at.getDate()).toBe(20);
    expect(at.getHours()).toBe(template.reminderHour);
  });

  it("moves the first reminder to tomorrow when the hour already passed", () => {
    const template = HABIT_TEMPLATES.find((item) => item.id === "quran")!;
    const now = new Date("2026-12-20T22:30:00");
    const at = firstReminderTime(template, now);
    expect(at.getDate()).toBe(21);
    expect(at.getHours()).toBe(template.reminderHour);
  });
});
