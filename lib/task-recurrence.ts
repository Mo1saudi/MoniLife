/**
 * Repeating tasks.
 *
 * A task with a repeat rule creates its next occurrence when it is completed,
 * so the schedule moves forward instead of piling up duplicates. Times keep the
 * original clock time; a month-end date that does not exist in the next month
 * lands on that month's last day.
 */

export type TaskRepeat =
  | { kind: "daily" }
  | { kind: "weekdays"; days: number[] }
  | { kind: "everyNDays"; days: number }
  | { kind: "monthly"; day: number };

export const WEEKDAY_LABELS = [
  { day: 0, ar: "الأحد", en: "Sun" },
  { day: 1, ar: "الاثنين", en: "Mon" },
  { day: 2, ar: "الثلاثاء", en: "Tue" },
  { day: 3, ar: "الأربعاء", en: "Wed" },
  { day: 4, ar: "الخميس", en: "Thu" },
  { day: 5, ar: "الجمعة", en: "Fri" },
  { day: 6, ar: "السبت", en: "Sat" },
] as const;

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function shiftDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function shiftMonths(date: Date, months: number) {
  const next = new Date(date);
  const day = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + months);
  next.setDate(Math.min(day, daysInMonth(next.getFullYear(), next.getMonth())));
  return next;
}

/** The next due date strictly after `now`. */
export function nextTaskOccurrence(dueAt: Date, repeat: TaskRepeat, now: Date = new Date()): Date {
  let candidate = new Date(dueAt);
  for (let guard = 0; guard < 400; guard += 1) {
    switch (repeat.kind) {
      case "daily":
        candidate = shiftDays(candidate, 1);
        break;
      case "everyNDays":
        candidate = shiftDays(candidate, Math.max(1, repeat.days));
        break;
      case "weekdays": {
        const allowed = repeat.days.length ? repeat.days : [candidate.getDay()];
        let next = shiftDays(candidate, 1);
        for (let step = 0; step < 8 && !allowed.includes(next.getDay()); step += 1) next = shiftDays(next, 1);
        candidate = next;
        break;
      }
      case "monthly":
        candidate = shiftMonths(candidate, 1);
        break;
    }
    if (candidate.getTime() > now.getTime()) return candidate;
  }
  return candidate;
}

export function describeTaskRepeat(repeat: TaskRepeat | undefined, isArabic: boolean): string | null {
  if (!repeat) return null;
  if (repeat.kind === "daily") return isArabic ? "كل يوم" : "Every day";
  if (repeat.kind === "everyNDays") return isArabic ? `كل ${repeat.days} أيام` : `Every ${repeat.days} days`;
  if (repeat.kind === "monthly") return isArabic ? "كل شهر" : "Every month";
  const names = repeat.days
    .slice()
    .sort((left, right) => left - right)
    .map((day) => WEEKDAY_LABELS.find((entry) => entry.day === day)?.[isArabic ? "ar" : "en"] ?? "")
    .filter(Boolean);
  if (!names.length) return null;
  return isArabic ? `كل ${names.join(" و")}` : names.join(", ");
}

export function normalizeTaskRepeat(value: unknown): TaskRepeat | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Partial<TaskRepeat> & { kind?: string };
  if (candidate.kind === "daily") return { kind: "daily" };
  if (candidate.kind === "everyNDays" && typeof (candidate as { days?: unknown }).days === "number") return { kind: "everyNDays", days: Math.min(365, Math.max(1, Math.round((candidate as { days: number }).days))) };
  if (candidate.kind === "monthly" && typeof (candidate as { day?: unknown }).day === "number") return { kind: "monthly", day: Math.min(31, Math.max(1, Math.round((candidate as { day: number }).day))) };
  if (candidate.kind === "weekdays" && Array.isArray((candidate as { days?: unknown }).days)) {
    const days = ((candidate as { days: unknown[] }).days).filter((day): day is number => typeof day === "number" && day >= 0 && day <= 6);
    return { kind: "weekdays", days: Array.from(new Set(days)).sort((left, right) => left - right) };
  }
  return undefined;
}
