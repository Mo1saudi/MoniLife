/**
 * تصدير المهام والعادات في CSV يفتح في Excel — منطق التوليد نقي وبيتختبر لوحده.
 */

export type ExportTask = { id: string; title: string; done: boolean; priority?: string; scheduledAt?: string | null; timeSpentSeconds?: number; project?: string };
export type ExportHabit = { id: string; title: string; streak: number; frequency?: string };

const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;

export function buildTasksCsv(tasks: ExportTask[]): string {
  const header = ["المهمة", "الحالة", "الأولوية", "الموعد", "الوقت المسجل (دقيقة)", "المشروع"].map(escape).join(",");
  const rows = tasks.map((task) => [
    escape(task.title),
    escape(task.done ? "منجزة" : "مفتوحة"),
    escape(task.priority ?? ""),
    escape(task.scheduledAt ? task.scheduledAt.slice(0, 16).replace("T", " ") : ""),
    escape(String(Math.round((task.timeSpentSeconds ?? 0) / 60))),
    escape(task.project ?? ""),
  ].join(","));
  return [header, ...rows].join("\n");
}

export function buildHabitsCsv(habits: ExportHabit[]): string {
  const header = ["العادة", "السلسلة (يوم)", "التكرار"].map(escape).join(",");
  const rows = habits.map((habit) => [escape(habit.title), escape(String(habit.streak)), escape(habit.frequency ?? "")].join(","));
  return [header, ...rows].join("\n");
}
