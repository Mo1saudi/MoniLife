import { it, expect } from "vitest";
import { TRASH_RETENTION_DAYS, addTrashItem, daysLeft, purgeExpired, restoreTrashItem, type TrashItem } from "@/lib/trash";

const item = (id: string, deletedAt: string): TrashItem => ({ id, kind: "task", title: `مهمة ${id}`, deletedAt, payload: { id } });
const now = new Date(2026, 11, 20, 12, 0, 0);

it("newly deleted items come first", () => {
  const list = addTrashItem([item("a", "2026-12-18T10:00:00.000Z")], item("b", "2026-12-19T10:00:00.000Z"));
  expect(list.map((entry) => entry.id)).toEqual(["b", "a"]);
});

it("restoring takes the item out of the bin", () => {
  const { items, restored } = restoreTrashItem([item("a", "2026-12-18T10:00:00.000Z")], "a");
  expect(restored?.id).toBe("a");
  expect(items).toHaveLength(0);
});

it("items older than the retention window are purged", () => {
  const old = new Date(now.getTime() - (TRASH_RETENTION_DAYS + 1) * 86_400_000).toISOString();
  const fresh = new Date(now.getTime() - 2 * 86_400_000).toISOString();
  expect(purgeExpired([item("old", old), item("fresh", fresh)], now).map((entry) => entry.id)).toEqual(["fresh"]);
});

it("counts the days left before the item is gone for good", () => {
  const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000).toISOString();
  expect(daysLeft(item("a", twoDaysAgo), now)).toBe(TRASH_RETENTION_DAYS - 2);
});
