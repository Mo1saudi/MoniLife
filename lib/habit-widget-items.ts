/**
 * عادات النهاردة اللي بتتبعت لودجت العادات — منطق نقي، بيتختبر لوحده.
 */

export type HabitWidgetItem = { id: string; title: string; done: boolean };

export function buildHabitWidgetItems(input: {
  habits: { id: string; title: string; reminderTimes: string[] }[];
  counts: Record<string, number>;
  isPremium: boolean;
  today?: Date;
}): HabitWidgetItem[] {
  const today = input.today ?? new Date();
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return input.habits.slice(0, 4).map((habit) => {
    const target = input.isPremium ? Math.max(1, habit.reminderTimes.length) : 1;
    const count = input.counts[`${habit.id}:${day}`] ?? 0;
    return { id: habit.id, title: habit.title, done: count >= target };
  });
}
