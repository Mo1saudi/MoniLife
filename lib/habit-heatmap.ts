/**
 * خريطة العادات: آخر ١٢ أسبوع لكل عادة، ونسبة الالتزام وأطول سلسلة.
 * منطق نقي بيشتغل على عدّادات الأيام المحفوظة على الجهاز.
 */

import { habitDayKey } from "@/lib/task-habit-rules";

export type HeatmapCell = {
  /** yyyy-mm-dd */
  day: string;
  count: number;
  /** 0 = مفيش، 1..3 = شدة الالتزام. */
  level: 0 | 1 | 2 | 3;
  /** جزء من الأسبوع الحالي ولا لأ (للأيام اللي لسه مجاتش). */
  future: boolean;
};

export type HabitHeatmap = {
  cells: HeatmapCell[];
  /** نسبة الأيام اللي اتسجلت فيها العادة في آخر ٣٠ يوم. */
  consistency30: number;
  /** أطول سلسلة متصلة في الفترة المعروضة. */
  longestStreak: number;
  /** السلسلة الحالية اللي بتخلص النهاردة أو إمبارح. */
  currentStreak: number;
};

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function levelFor(count: number, target: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0;
  if (target > 1) {
    const ratio = count / target;
    if (ratio >= 1) return 3;
    return ratio >= 0.5 ? 2 : 1;
  }
  return count >= 1 ? 3 : 0;
}

export function buildHabitHeatmap(input: {
  counts: Record<string, number>;
  habitId: string;
  today?: Date;
  /** عدد الأيام المعروضة — ٨٤ يوم = ١٢ أسبوع. */
  days?: number;
  /** الهدف اليومي للعادة (عدد المرات). */
  dailyTarget?: number;
}): HabitHeatmap {
  const today = input.today ?? new Date();
  const days = Math.max(7, input.days ?? 84);
  const target = Math.max(1, input.dailyTarget ?? 1);
  const cells: HeatmapCell[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const day = dayKey(date);
    const count = input.counts[`${input.habitId}:${day}`] ?? 0;
    cells.push({ day, count, level: levelFor(count, target), future: false });
  }

  // نسبة الالتزام: آخر ٣٠ يوم من الفترة.
  const window = cells.slice(-Math.min(30, cells.length));
  const done = window.filter((cell) => cell.count > 0).length;
  const consistency30 = window.length ? Math.round((done / window.length) * 100) : 0;

  let longest = 0;
  let run = 0;
  for (const cell of cells) {
    if (cell.count > 0) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }

  let current = 0;
  for (let index = cells.length - 1; index >= 0; index -= 1) {
    if (cells[index].count > 0) current += 1;
    else break;
  }

  return { cells, consistency30, longestStreak: longest, currentStreak: current };
}

/** الخريطة بتتقسم أسابيع (٧ أيام في العمود) عشان تترسم زي تقويم. */
export function heatmapWeeks(cells: HeatmapCell[]): HeatmapCell[][] {
  const weeks: HeatmapCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

export { habitDayKey };
