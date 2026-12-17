/**
 * Habit psychology: the app makes keeping a habit easier instead of making a missed day feel like a loss.
 * Everything here is derived from what a habit already records, so no extra storage or schema is needed.
 */

export type HabitDayState = "done" | "missed" | "today" | "upcoming";

export type HabitLike = {
  id: string;
  title: string;
  streak: number;
  lastCompletedAt?: string;
  createdAt?: string;
  emergency?: boolean;
  isMicroGoal?: boolean;
  frequency?: string;
};

export type HabitMomentum =
  | { kind: "celebrate"; streak: number; nextMilestone: number; daysToMilestone: number }
  | { kind: "comeback"; missedDays: number; streak: number }
  | { kind: "steady"; streak: number; nextMilestone: number; daysToMilestone: number };

const MILESTONES = [3, 7, 14, 30, 60, 100];

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** The last seven days, oldest first, with today marked so the strip reads right to left in Arabic. */
export function habitWeek(habit: HabitLike, today: Date = new Date()): Array<{ key: string; weekday: number; state: HabitDayState }> {
  const start = startOfDay(today);
  const last = habit.lastCompletedAt ? startOfDay(new Date(habit.lastCompletedAt)) : null;
  const created = habit.createdAt ? startOfDay(new Date(habit.createdAt)) : null;
  const streak = Math.max(0, habit.streak);
  const days: Array<{ key: string; weekday: number; state: HabitDayState }> = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(start);
    date.setDate(start.getDate() - offset);
    const daysBeforeLast = last ? Math.round((last.getTime() - date.getTime()) / 86_400_000) : null;
    const covered = daysBeforeLast !== null && daysBeforeLast >= 0 && daysBeforeLast < Math.max(1, streak);
    const beforeStart = created ? date.getTime() < created.getTime() : false;
    const state: HabitDayState = offset === 0
      ? (covered ? "done" : "today")
      : covered
        ? "done"
        : beforeStart
          ? "upcoming"
          : "missed";
    days.push({ key: dayKey(date), weekday: date.getDay(), state });
  }
  return days;
}

/** What the app should say right now: keep going, celebrate a finish, or offer a comeback after a gap. */
export function habitMomentum(habit: HabitLike, today: Date = new Date()): HabitMomentum {
  const start = startOfDay(today);
  const streak = Math.max(0, habit.streak);
  const nextMilestone = MILESTONES.find((value) => value > streak) ?? streak + 30;
  const daysToMilestone = nextMilestone - streak;

  if (!habit.lastCompletedAt) return { kind: "steady", streak, nextMilestone, daysToMilestone };

  const last = startOfDay(new Date(habit.lastCompletedAt));
  const gap = Math.round((start.getTime() - last.getTime()) / 86_400_000);
  if (gap > 1) return { kind: "comeback", missedDays: gap - 1, streak };
  if (gap === 0) return { kind: "celebrate", streak, nextMilestone, daysToMilestone };
  return { kind: "steady", streak, nextMilestone, daysToMilestone };
}

/** The one small step that makes showing up cheap today, instead of the whole goal. */
export function smallestStep(habit: HabitLike, isArabic: boolean): string {
  const title = habit.title.trim();
  if (/فجر|fajr/i.test(title)) return isArabic ? "ركعتين بس قبل ما تسيب السرير." : "Just two rakats before you leave the bed.";
  if (/صلا|prayer|salah/i.test(title)) return isArabic ? "صلاة واحدة في وقتها — مش كل الفروض مرة واحدة." : "One prayer on time, not all of them at once.";
  if (/قرآن|quran|ورد|قراءة/i.test(title)) return isArabic ? "آية واحدة تقراها وتفهمها." : "One verse, read and understood.";
  if (/رياضة|تمرين|مشي|جيم|walk|gym|run/i.test(title)) return isArabic ? "5 دقايق حركة بس." : "Just five minutes of movement.";
  if (/مذاكرة|قراية|study|read/i.test(title)) return isArabic ? "صفحة واحدة بس." : "Just one page.";
  return isArabic ? "خطوة واحدة صغيرة، وبس." : "One small step, nothing more.";
}

export type HabitWeekStats = { completedOf7: number; longestStreak: number; bestWeekday: number | null };

const WEEKDAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The week in one line: how many days landed, the longest streak, and the strongest weekday. */
export function habitWeekStats(habits: HabitLike[], today: Date = new Date()): HabitWeekStats {
  const perWeekday = new Map<number, number>();
  let completedOf7 = 0;
  for (const habit of habits) {
    for (const day of habitWeek(habit, today)) {
      if (day.state !== "done") continue;
      completedOf7 += 1;
      perWeekday.set(day.weekday, (perWeekday.get(day.weekday) ?? 0) + 1);
    }
  }
  let bestWeekday: number | null = null;
  let bestCount = 0;
  for (const [weekday, count] of perWeekday) {
    if (count > bestCount) {
      bestCount = count;
      bestWeekday = weekday;
    }
  }
  return {
    completedOf7: Math.min(7, completedOf7),
    longestStreak: habits.reduce((best, habit) => Math.max(best, Math.max(0, habit.streak)), 0),
    bestWeekday,
  };
}

export function weekdayName(weekday: number, isArabic: boolean) {
  return (isArabic ? WEEKDAYS_AR : WEEKDAYS_EN)[weekday] ?? "";
}

export function habitMomentumCopy(momentum: HabitMomentum, isArabic: boolean) {
  const days = (value: number) => value.toLocaleString(isArabic ? "ar-EG-u-nu-latn" : "en-US");
  if (momentum.kind === "celebrate") {
    return {
      title: isArabic ? "خلصت!" : "Done!",
      body: isArabic
        ? `بكرة سهل تكمل — ${days(momentum.streak + 1)} أيام.`
        : `Tomorrow is easy to keep — day ${days(momentum.streak + 1)}.`,
    };
  }
  if (momentum.kind === "comeback") {
    return {
      title: isArabic ? "يوم فاتك؟ عادي" : "Missed a day? That's fine",
      body: isArabic
        ? "السلسلة مش شرط. اللي بيفرّق إنك ترجع النهاردة — خطوة واحدة صغيرة وخلاص."
        : "The chain is not the point. What matters is coming back today — one small step is enough.",
    };
  }
  return {
    title: isArabic ? "خطوة النهاردة" : "Today's step",
    body: isArabic
      ? `فاضل ${days(momentum.daysToMilestone)} يوم على ${days(momentum.nextMilestone)} أيام متواصلة.`
      : `${days(momentum.daysToMilestone)} days to a ${days(momentum.nextMilestone)}-day run.`,
  };
}
