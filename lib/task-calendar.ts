/**
 * كالندر المهام: شبكة شهر كامل، وكل يوم فيه عدد المهام اللي عليه.
 * منطق نقي — بيتختبر لوحده.
 */

export type CalendarTask = { id: string; title: string; done: boolean; scheduledAt?: string | null };

export type CalendarDay = {
  /** yyyy-mm-dd، أو null لخانة فاضية في أول/آخر الشهر. */
  day: string | null;
  dateNumber: number | null;
  today: boolean;
  total: number;
  done: number;
  /** أول ٣ عناوين تظهر تحت الرقم في الخانة. */
  preview: string[];
};

export type CalendarMonth = {
  year: number;
  month: number;
  label: string;
  weeks: CalendarDay[][];
  total: number;
};

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthLabel = (year: number, month: number, isArabic: boolean) => `${(isArabic ? AR_MONTHS : EN_MONTHS)[month]} ${year}`;

export const dayKeyOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** مفتاح اليوم بتوقيت الجهاز — التاريخ المحلي مش UTC. */
export function taskDayKey(scheduledAt?: string | null): string | null {
  if (!scheduledAt) return null;
  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime())) return null;
  return dayKeyOf(date);
}

export function buildCalendarMonth(input: { tasks: CalendarTask[]; year: number; month: number; today?: Date; isArabic?: boolean }): CalendarMonth {
  const today = input.today ?? new Date();
  const todayKey = dayKeyOf(today);
  const byDay = new Map<string, CalendarTask[]>();
  for (const task of input.tasks) {
    const key = taskDayKey(task.scheduledAt);
    if (!key) continue;
    byDay.set(key, [...(byDay.get(key) ?? []), task]);
  }

  const first = new Date(input.year, input.month, 1);
  const daysInMonth = new Date(input.year, input.month + 1, 0).getDate();
  // التقويم العربي بيبدأ من السبت (index 6 في getDay) — بنحسب الفاضي اللي قبله.
  const leading = (first.getDay() + 1) % 7;
  const cells: CalendarDay[] = [];
  for (let index = 0; index < leading; index += 1) cells.push({ day: null, dateNumber: null, today: false, total: 0, done: 0, preview: [] });

  let total = 0;
  for (let dateNumber = 1; dateNumber <= daysInMonth; dateNumber += 1) {
    const key = dayKeyOf(new Date(input.year, input.month, dateNumber));
    const dayTasks = byDay.get(key) ?? [];
    total += dayTasks.length;
    cells.push({
      day: key,
      dateNumber,
      today: key === todayKey,
      total: dayTasks.length,
      done: dayTasks.filter((task) => task.done).length,
      preview: dayTasks.slice(0, 3).map((task) => task.title),
    });
  }
  while (cells.length % 7 !== 0) cells.push({ day: null, dateNumber: null, today: false, total: 0, done: 0, preview: [] });

  const weeks: CalendarDay[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

  return { year: input.year, month: input.month, label: monthLabel(input.year, input.month, input.isArabic ?? true), weeks, total };
}

/** مهام يوم واحد مرتبة بالموعد. */
export function tasksOnDay(tasks: CalendarTask[], day: string): CalendarTask[] {
  return tasks
    .filter((task) => taskDayKey(task.scheduledAt) === day)
    .sort((left, right) => Date.parse(left.scheduledAt ?? "") - Date.parse(right.scheduledAt ?? ""));
}

export const WEEKDAY_LABELS = { ar: ["س", "ح", "ن", "ث", "ر", "خ", "ج"], en: ["Sa", "Su", "Mo", "Tu", "We", "Th", "Fr"] };
