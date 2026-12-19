import { it, expect } from "vitest";
import { buildHabitWidgetItems } from "@/lib/habit-widget-items";

const today = new Date(2026, 11, 20);

it("sends today's habits with their done state, at most four", () => {
  const items = buildHabitWidgetItems({
    habits: [
      { id: "a", title: "قراءة", reminderTimes: ["08:00"] },
      { id: "b", title: "مشي", reminderTimes: ["18:00"] },
      { id: "c", title: "ماء", reminderTimes: ["10:00"] },
      { id: "d", title: "ذكر", reminderTimes: ["07:00"] },
      { id: "e", title: "خامس", reminderTimes: ["07:00"] },
    ],
    counts: { "a:2026-12-20": 1, "b:2026-12-20": 0 },
    isPremium: false,
    today,
  });
  expect(items).toHaveLength(4);
  expect(items[0]).toEqual({ id: "a", title: "قراءة", done: true });
  expect(items[1].done).toBe(false);
});

it("a premium habit needs its full daily target", () => {
  const items = buildHabitWidgetItems({
    habits: [{ id: "a", title: "ماء", reminderTimes: ["08:00", "12:00"] }],
    counts: { "a:2026-12-20": 1 },
    isPremium: true,
    today,
  });
  expect(items[0].done).toBe(false);
});
