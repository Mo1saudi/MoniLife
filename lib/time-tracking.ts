/**
 * تتبع الوقت على المهمة: تجميع الثواني وصياغتها.
 * منطق نقي — بيتختبر لوحده.
 */

export type TrackedTime = { seconds: number };

export function addTrackedSeconds(current: number | undefined, deltaSeconds: number): number {
  const base = Number.isFinite(current) ? Math.max(0, Math.round(current ?? 0)) : 0;
  const delta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.round(deltaSeconds)) : 0;
  return base + delta;
}

/** الثواني بصيغة mm:ss، أو h:mm:ss لو عدّت ساعة. أرقام لاتينية دايمًا. */
export function formatTrackedTime(seconds: number | undefined): string {
  const total = Math.max(0, Math.round(seconds ?? 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

/** الوقت اللي فات من بداية الجلسة — بيتحسب من الساعة المحلية. */
export function elapsedSeconds(startedAt: number, now: number = Date.now()): number {
  if (!Number.isFinite(startedAt)) return 0;
  return Math.max(0, Math.round((now - startedAt) / 1000));
}

/** إجمالي اليوم من المهام اللي عليها وقت مسجّل. */
export function totalTrackedSeconds(tasks: { timeSpentSeconds?: number }[]): number {
  return tasks.reduce((sum, task) => sum + Math.max(0, Math.round(task.timeSpentSeconds ?? 0)), 0);
}
