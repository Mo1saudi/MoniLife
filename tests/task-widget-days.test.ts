import { expect, it } from "vitest";
import { buildTaskWidgetSnapshot } from "../lib/task-widget-snapshot";

it("groups fixture tasks by local date, skips empty dates and preserves priorities and checkbox state", () => {
  const now = new Date(2026, 11, 31, 14);
  const tomorrow = new Date(2027, 0, 1, 9).toISOString();
  const later = new Date(2027, 0, 3, 9).toISOString();
  const actual = buildTaskWidgetSnapshot([
    { id: "l", title: "low", priority: "low", scheduledAt: tomorrow },
    { id: "u", title: "urgent", priority: "urgent", scheduledAt: tomorrow, done: true },
    { id: "later", title: "later", scheduledAt: later },
    { id: "p", title: "past", scheduledAt: new Date(2026, 11, 30, 9).toISOString() },
  ], now);
  expect(actual.map(({ id, day, done }) => [id, day, done])).toEqual([
    ["u", "2027-01-01", true], ["l", "2027-01-01", false], ["later", "2027-01-03", false],
  ]);
});
