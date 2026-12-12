import { taskPriorityWeight } from "./task-priority";

export type TaskWidgetSource = { id: string; title: string; done?: boolean; scheduledAt?: string; createdAt?: string; priority?: string };
export type TaskWidgetSnapshot = { id: string; title: string; day: string; done: boolean };

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Share only what can be rendered in the widget; store a few extra days so midnight rolls over without opening the app. */
export function buildTaskWidgetSnapshot(tasks: TaskWidgetSource[], now = new Date()): TaskWidgetSnapshot[] {
  const days = new Map<string, TaskWidgetSource[]>();
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(now);
    date.setDate(now.getDate() + offset);
    days.set(dayKey(date), []);
  }
  for (const task of tasks) {
    if (!task.title.trim()) continue;
    const date = task.scheduledAt ?? task.createdAt;
    const day = date ? dayKey(new Date(date)) : dayKey(now);
    days.get(day)?.push(task);
  }
  return [...days].flatMap(([day, rows]) => rows.sort((a, b) => taskPriorityWeight(b.priority) - taskPriorityWeight(a.priority) || Number(Boolean(a.done)) - Number(Boolean(b.done)))
    .slice(0, 6)
    .map((task) => ({ id: task.id, title: task.title.trim().slice(0, 120), day, done: Boolean(task.done) })));
}
