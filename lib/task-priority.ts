import { D } from "@/lib/design-tokens";
/**
 * Four-level task priority.
 *
 * The app used to store only "high" | "medium". Older records still carry those
 * values, so every read goes through normalizeTaskPriority(). Anything the
 * backend validates (behavioral state, coach payloads) keeps the legacy shape
 * through legacyServerPriority(), because the server schema still accepts only
 * two levels.
 */

export const TASK_PRIORITIES = ["urgent", "high", "medium", "low"] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_META: Record<TaskPriority, { labelAr: string; labelEn: string; color: string; weight: number }> = {
  urgent: { labelAr: "عاجل", labelEn: "Urgent", color: D.danger, weight: 4 },
  high: { labelAr: "مهم", labelEn: "High", color: D.gold, weight: 3 },
  medium: { labelAr: "متوسط", labelEn: "Medium", color: D.accent, weight: 2 },
  low: { labelAr: "عادي", labelEn: "Low", color: "#8FA6BF", weight: 1 },
};

export function normalizeTaskPriority(value: unknown): TaskPriority {
  return typeof value === "string" && (TASK_PRIORITIES as readonly string[]).includes(value) ? (value as TaskPriority) : "medium";
}

export function taskPriorityWeight(value: unknown): number {
  return TASK_PRIORITY_META[normalizeTaskPriority(value)].weight;
}

/** Urgent and high both count as "important" for XP, energy feedback, and widgets. */
export function isHighPriority(value: unknown): boolean {
  const priority = normalizeTaskPriority(value);
  return priority === "urgent" || priority === "high";
}

/** The two levels the server schema still validates. */
export function legacyServerPriority(value: unknown): "high" | "medium" {
  return isHighPriority(value) ? "high" : "medium";
}

type SortableTask = { priority?: unknown; done?: boolean; scheduledAt?: string };

/** Urgent first, then by due time; completed tasks always fall to the bottom. */
export function sortTasksByPriority<T extends SortableTask>(tasks: T[]): T[] {
  return [...tasks].sort((left, right) => {
    const doneDelta = Number(Boolean(left.done)) - Number(Boolean(right.done));
    if (doneDelta !== 0) return doneDelta;
    const priorityDelta = taskPriorityWeight(right.priority) - taskPriorityWeight(left.priority);
    if (priorityDelta !== 0) return priorityDelta;
    const leftAt = left.scheduledAt ? Date.parse(left.scheduledAt) : Number.POSITIVE_INFINITY;
    const rightAt = right.scheduledAt ? Date.parse(right.scheduledAt) : Number.POSITIVE_INFINITY;
    return leftAt - rightAt;
  });
}
