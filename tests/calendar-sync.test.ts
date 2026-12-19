import { it, expect } from "vitest";
import { buildCalendarSyncItems, pendingSyncItems, syncMarker } from "@/lib/calendar-sync";

const now = new Date(2026, 11, 19, 12, 0, 0);

it("dated open tasks become calendar items, done or undated ones do not", () => {
  const items = buildCalendarSyncItems({
    tasks: [
      { id: "a", title: "مكالمة", done: false, scheduledAt: new Date(2026, 11, 20, 10, 0).toISOString() },
      { id: "b", title: "خلصت", done: true, scheduledAt: new Date(2026, 11, 21, 10, 0).toISOString() },
      { id: "c", title: "بلا موعد", done: false },
      { id: "d", title: "فات", done: false, scheduledAt: new Date(2026, 11, 18, 10, 0).toISOString() },
    ],
    plans: [],
    now,
  });
  expect(items.map((item) => item.key)).toEqual(["task-a"]);
  expect(items[0].minutes).toBe(30);
});

it("installment due dates land at 9 in the morning with a stable key", () => {
  const items = buildCalendarSyncItems({ tasks: [], plans: [{ id: "p1", name: "Mylo", dueDate: new Date(2026, 11, 28, 9, 0).toISOString() }], now });
  expect(items).toHaveLength(1);
  expect(items[0].title).toBe("قسط Mylo");
  expect(items[0].startsAt.getHours()).toBe(9);
  expect(items[0].key.startsWith("installment-p1-")).toBe(true);
});

it("items already written are skipped by their notes marker", () => {
  const items = buildCalendarSyncItems({ tasks: [{ id: "a", title: "مكالمة", done: false, scheduledAt: new Date(2026, 11, 20, 10, 0).toISOString() }], plans: [], now });
  expect(pendingSyncItems(items, [])).toHaveLength(1);
  expect(pendingSyncItems(items, [syncMarker("task-a")])).toHaveLength(0);
  expect(syncMarker("task-a")).toBe("omni-life:task-a");
});
