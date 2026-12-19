/**
 * سلة المحذوفات: المهمة أو العادة المحذوفة تفضل ٣٠ يوم وتقدر ترجّعها.
 * منطق نقي — بيتختبر لوحده.
 */

export type TrashKind = "task" | "habit";

export type TrashItem = {
  id: string;
  kind: TrashKind;
  title: string;
  deletedAt: string;
  /** العنصر زي ما كان قبل الحذف، عشان يرجّع بنفس بياناته. */
  payload: Record<string, unknown>;
};

export const TRASH_RETENTION_DAYS = 30;

export function addTrashItem(items: TrashItem[], item: TrashItem): TrashItem[] {
  return [item, ...items.filter((entry) => entry.id !== item.id)].slice(0, 100);
}

export function restoreTrashItem(items: TrashItem[], id: string): { items: TrashItem[]; restored: TrashItem | null } {
  const restored = items.find((entry) => entry.id === id) ?? null;
  return { items: items.filter((entry) => entry.id !== id), restored };
}

/** بيشيل اللي عدّى ٣٠ يوم. */
export function purgeExpired(items: TrashItem[], now: Date = new Date()): TrashItem[] {
  const limit = now.getTime() - TRASH_RETENTION_DAYS * 86_400_000;
  return items.filter((entry) => {
    const at = Date.parse(entry.deletedAt);
    return Number.isFinite(at) && at >= limit;
  });
}

/** الأيام الباقية قبل الحذف النهائي. */
export function daysLeft(item: TrashItem, now: Date = new Date()): number {
  const at = Date.parse(item.deletedAt);
  if (!Number.isFinite(at)) return 0;
  const passed = Math.floor((now.getTime() - at) / 86_400_000);
  return Math.max(0, TRASH_RETENTION_DAYS - passed);
}
