/**
 * مزامنة الكالندر: بنجهّز قائمة البنود اللي هتتكتب في كالندر «OMNI LIFE» قبل أي إذن أو كتابة.
 * منطق نقي — بيتختبر لوحده.
 */

export type SyncSourceTask = { id: string; title: string; done: boolean; scheduledAt?: string | null };
export type SyncSourcePlan = { id: string; name: string; dueDate: string | null };

export type CalendarSyncItem = {
  /** مفتاح ثابت يمنع التكرار لو المزامنة اشتغلت تاني. */
  key: string;
  title: string;
  notes: string;
  startsAt: Date;
  minutes: number;
};

export const OMNI_LIFE_CALENDAR_NAME = "OMNI LIFE";
const SYNC_MARKER = "omni-life:";

export function syncMarker(key: string): string {
  return `${SYNC_MARKER}${key}`;
}

export function buildCalendarSyncItems(input: { tasks: SyncSourceTask[]; plans: SyncSourcePlan[]; now: Date }): CalendarSyncItem[] {
  const items: CalendarSyncItem[] = [];

  for (const task of input.tasks) {
    if (task.done || !task.scheduledAt) continue;
    const startsAt = new Date(task.scheduledAt);
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= input.now.getTime()) continue;
    items.push({ key: `task-${task.id}`, title: task.title, notes: syncMarker(`task-${task.id}`), startsAt, minutes: 30 });
  }

  for (const plan of input.plans) {
    if (!plan.dueDate) continue;
    const due = new Date(plan.dueDate);
    if (Number.isNaN(due.getTime()) || due.getTime() <= input.now.getTime()) continue;
    const startsAt = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9, 0, 0, 0);
    if (startsAt.getTime() <= input.now.getTime()) continue;
    items.push({ key: `installment-${plan.id}-${plan.dueDate.slice(0, 10)}`, title: `قسط ${plan.name}`, notes: syncMarker(`installment-${plan.id}-${plan.dueDate.slice(0, 10)}`), startsAt, minutes: 30 });
  }

  return items.sort((left, right) => left.startsAt.getTime() - right.startsAt.getTime());
}

/** البنود اللي لسه محتاجة كتابة، بعد استبعاد اللي اتكتبت قبل كده. */
export function pendingSyncItems(items: CalendarSyncItem[], existingNotes: string[]): CalendarSyncItem[] {
  const written = new Set(existingNotes.map((note) => note.trim()));
  return items.filter((item) => !written.has(item.notes));
}
