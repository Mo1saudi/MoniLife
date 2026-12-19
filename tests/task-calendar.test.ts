import { it, expect } from "vitest";
import { buildCalendarMonth, taskDayKey, tasksOnDay } from "@/lib/task-calendar";

const today = new Date(2026, 11, 20);

it("a month grid starts on Saturday and ends on Friday", () => {
  const month = buildCalendarMonth({ tasks: [], year: 2026, month: 11, today });
  expect(month.label).toBe("ديسمبر 2026");
  for (const week of month.weeks) expect(week).toHaveLength(7);
  const firstReal = month.weeks[0].find((cell) => cell.dateNumber === 1);
  expect(firstReal).toBeTruthy();
  // ١ ديسمبر ٢٠٢٦ يوم ثلاثاء = العمود الرابع (س ح ن ث)
  expect(month.weeks[0].findIndex((cell) => cell.dateNumber === 1)).toBe(3);
});

it("counts the tasks of a day and marks today", () => {
  const tasks = [
    { id: "a", title: "فاتورة", done: false, scheduledAt: new Date(2026, 11, 20, 10, 0).toISOString() },
    { id: "b", title: "مكالمة", done: true, scheduledAt: new Date(2026, 11, 20, 18, 0).toISOString() },
    { id: "c", title: "بدون موعد", done: false },
  ];
  const month = buildCalendarMonth({ tasks, year: 2026, month: 11, today });
  const cell = month.weeks.flat().find((day) => day.day === "2026-12-20");
  expect(cell?.total).toBe(2);
  expect(cell?.done).toBe(1);
  expect(cell?.today).toBe(true);
  expect(cell?.preview).toEqual(["فاتورة", "مكالمة"]);
  expect(month.total).toBe(2);
});

it("a day key uses the local date, not UTC", () => {
  const late = new Date(2026, 11, 20, 23, 30);
  expect(taskDayKey(late.toISOString())).toBe("2026-12-20");
  expect(taskDayKey(null)).toBeNull();
});

it("lists one day's tasks by time", () => {
  const tasks = [
    { id: "b", title: "بعد", done: false, scheduledAt: new Date(2026, 11, 20, 18, 0).toISOString() },
    { id: "a", title: "قبل", done: false, scheduledAt: new Date(2026, 11, 20, 9, 0).toISOString() },
  ];
  expect(tasksOnDay(tasks, "2026-12-20").map((task) => task.id)).toEqual(["a", "b"]);
});
