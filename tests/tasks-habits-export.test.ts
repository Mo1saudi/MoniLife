import { it, expect } from "vitest";
import { buildHabitsCsv, buildTasksCsv } from "@/lib/tasks-habits-export";

it("exports tasks with status, date and tracked minutes", () => {
  const csv = buildTasksCsv([{ id: "a", title: "فاتورة الكهربا", done: false, priority: "high", scheduledAt: "2026-12-21T09:30:00.000Z", timeSpentSeconds: 600 }]);
  const [header, row] = csv.split("\n");
  expect(header).toContain("المهمة");
  expect(row).toContain("فاتورة الكهربا");
  expect(row).toContain("مفتوحة");
  expect(row).toContain("10");
});

it("escapes quotes so Excel keeps the text", () => {
  const csv = buildTasksCsv([{ id: "b", title: 'قول "تمام"', done: true }]);
  expect(csv).toContain('""تمام""');
});

it("exports habits with their streak", () => {
  const csv = buildHabitsCsv([{ id: "h", title: "قراءة", streak: 9, frequency: "daily" }]);
  expect(csv.split("\n")[1]).toContain("قراءة");
  expect(csv.split("\n")[1]).toContain("9");
});
