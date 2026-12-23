import { projectProgress, type Project } from "@/lib/projects-store";

/** حسابات خطة السنة: اليوم كام، والباقي، وتقدّم كل شهر — كلها من بيانات المستخدم نفسها. */

export const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number) {
  return isLeapYear(year) ? 366 : 365;
}

/** رقم اليوم في السنة، من 1 لـ 365/366. */
export function dayOfYear(date: Date = new Date()) {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((today - start) / 86_400_000) + 1;
}

export function daysLeftInYear(date: Date = new Date()) {
  return daysInYear(date.getFullYear()) - dayOfYear(date);
}

export type MonthActivity = { index: number; label: string; labelEn: string; events: number; share: number };

/** يوم بصيغة YYYY-MM-DD من مفتاح عادة أو من تاريخ. */
function dayKeyOf(value: string | number | Date): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  if (typeof value === "number") return dayKeyOf(new Date(value));
  const match = /(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/**
 * نشاط كل شهر في السنة: أي يوم اتحرّك فيه هدف (تعديل) أو اتسجّلت فيه عادة.
 * مفيش أرقام مخترعة — الشهر اللي مفيهوش نشاط بيفضل فاضي.
 */
export function monthActivity(input: { goals: Project[]; habitDayKeys?: string[]; year: number; today?: Date }): MonthActivity[] {
  const counts = new Array(12).fill(0) as number[];
  const seen = new Set<string>();
  const add = (key: string | null) => {
    if (!key || seen.has(key)) return;
    const [year, month] = key.split("-").map(Number);
    if (year !== input.year || !month || month < 1 || month > 12) return;
    seen.add(key);
    counts[month - 1] += 1;
  };
  for (const goal of input.goals) {
    add(dayKeyOf(goal.updatedAt));
    add(dayKeyOf(goal.createdAt));
  }
  for (const key of input.habitDayKeys ?? []) add(dayKeyOf(key));
  const peak = Math.max(1, ...counts);
  return counts.map((events, index) => ({
    index,
    label: AR_MONTHS[index],
    labelEn: EN_MONTHS[index],
    events,
    share: Math.round((events / peak) * 100),
  }));
}

export type YearSummary = {
  year: number;
  percent: number;
  dayNumber: number;
  days: number;
  daysLeft: number;
  yearGoals: Project[];
  openGoals: Project[];
  stepsDone: number;
  stepsTotal: number;
  linkedHabits: number;
  months: MonthActivity[];
  bestMonth: MonthActivity | null;
};

/** ملخص السنة: نسبة الإنجاز = متوسط تقدّم أهداف السنة، والأرقام كلها محسوبة من الأهداف نفسها. */
export function yearSummary(input: { goals: Project[]; habitDayKeys?: string[]; today?: Date }): YearSummary {
  const today = input.today ?? new Date();
  const year = today.getFullYear();
  const yearGoals = input.goals.filter((goal) => goal.year === year && goal.status !== "done");
  const openGoals = input.goals.filter((goal) => goal.year === null || goal.year === undefined);
  const progress = yearGoals.map((goal) => projectProgress(goal).percent);
  const percent = progress.length === 0 ? 0 : Math.round(progress.reduce((sum, value) => sum + value, 0) / progress.length);
  const steps = yearGoals.map((goal) => projectProgress(goal));
  const months = monthActivity({ goals: input.goals, habitDayKeys: input.habitDayKeys, year, today });
  const bestMonth = months.reduce<MonthActivity | null>((best, month) => (month.events > 0 && (!best || month.events > best.events) ? month : best), null);
  const habitIds = new Set<string>();
  for (const goal of input.goals) for (const id of goal.habitIds ?? []) habitIds.add(id);
  return {
    year,
    percent,
    dayNumber: dayOfYear(today),
    days: daysInYear(year),
    daysLeft: daysLeftInYear(today),
    yearGoals,
    openGoals,
    stepsDone: steps.reduce((sum, item) => sum + item.done, 0),
    stepsTotal: steps.reduce((sum, item) => sum + item.total, 0),
    linkedHabits: habitIds.size,
    months,
    bestMonth,
  };
}

/** الأيام السبعة الأخيرة (من السبت للجمعة) بحالة كل يوم — لشريط الأسبوع في شاشة العادات. */
export function lastSevenDays(habitDayKeys: string[] | Set<string>, today: Date = new Date()) {
  const done = habitDayKeys instanceof Set ? habitDayKeys : new Set(habitDayKeys.map((key) => dayKeyOf(key)).filter((key): key is string => Boolean(key)));
  const labels = ["س", "ح", "ن", "ث", "ر", "خ", "ج"];
  const out: { label: string; key: string; done: boolean; today: boolean }[] = [];
  // الأسبوع العربي يبدأ السبت: نرجع لورا لحد السبت اللي فات.
  const start = new Date(today);
  const offset = (today.getDay() + 1) % 7; // السبت = 0
  start.setDate(today.getDate() - offset);
  for (let index = 0; index < 7; index += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    const key = dayKeyOf(day) as string;
    out.push({ label: labels[index], key, done: done.has(key), today: key === dayKeyOf(today) });
  }
  return out;
}
