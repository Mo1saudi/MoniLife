import { it, expect } from "vitest";
import { buildHabitHeatmap, heatmapWeeks } from "@/lib/habit-heatmap";

const today = new Date(2026, 11, 20);

it("counts the days a habit was logged and leaves the rest empty", () => {
  const counts = { "h1:2026-12-20": 1, "h1:2026-12-19": 1, "h1:2026-12-15": 1 };
  const map = buildHabitHeatmap({ counts, habitId: "h1", today, days: 30 });
  expect(map.cells).toHaveLength(30);
  expect(map.cells[29].day).toBe("2026-12-20");
  expect(map.cells[29].level).toBe(3);
  expect(map.cells[28].level).toBe(3);
  expect(map.cells[27].level).toBe(0);
  expect(map.consistency30).toBe(10);
});

it("reads the daily target when a habit is logged more than once", () => {
  const counts = { "h2:2026-12-20": 1, "h2:2026-12-19": 2 };
  const map = buildHabitHeatmap({ counts, habitId: "h2", today, days: 7, dailyTarget: 2 });
  expect(map.cells[6].level).toBe(2);
  expect(map.cells[5].level).toBe(3);
});

it("reports the longest and the current streak", () => {
  const counts = { "h3:2026-12-18": 1, "h3:2026-12-19": 1, "h3:2026-12-20": 1, "h3:2026-12-10": 1 };
  const map = buildHabitHeatmap({ counts, habitId: "h3", today, days: 30 });
  expect(map.currentStreak).toBe(3);
  expect(map.longestStreak).toBe(3);
});

it("groups the cells into calendar weeks", () => {
  const map = buildHabitHeatmap({ counts: {}, habitId: "h4", today, days: 14 });
  const weeks = heatmapWeeks(map.cells);
  expect(weeks).toHaveLength(2);
  expect(weeks[0]).toHaveLength(7);
});
