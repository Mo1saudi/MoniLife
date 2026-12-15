export const TASK_REMINDER_OPTIONS = [
  { id: "at_time", minutesBefore: 0, labelAr: "في وقت المهمة", labelEn: "At task time" },
  { id: "5m", minutesBefore: 5, labelAr: "قبل 5 دقايق", labelEn: "5 minutes before" },
  { id: "15m", minutesBefore: 15, labelAr: "قبل 15 دقيقة", labelEn: "15 minutes before" },
  { id: "30m", minutesBefore: 30, labelAr: "قبل نص ساعة", labelEn: "30 minutes before" },
  { id: "1h", minutesBefore: 60, labelAr: "قبل ساعة", labelEn: "1 hour before" },
  { id: "2h", minutesBefore: 120, labelAr: "قبل ساعتين", labelEn: "2 hours before" },
  { id: "3h", minutesBefore: 180, labelAr: "قبل 3 ساعات", labelEn: "3 hours before" },
  { id: "6h", minutesBefore: 360, labelAr: "قبل 6 ساعات", labelEn: "6 hours before" },
  { id: "12h", minutesBefore: 720, labelAr: "قبل 12 ساعة", labelEn: "12 hours before" },
  { id: "24h", minutesBefore: 1440, labelAr: "قبل 24 ساعة", labelEn: "24 hours before" },
  { id: "3d", minutesBefore: 4320, labelAr: "قبل 3 أيام", labelEn: "3 days before" },
  { id: "1w", minutesBefore: 10080, labelAr: "قبل أسبوع", labelEn: "1 week before" },
] as const;

export type TaskReminderOffset = (typeof TASK_REMINDER_OPTIONS)[number]["id"];
export type HabitFrequency = "daily" | "weekly" | "monthly" | "yearly";

/** Free: 3 reminders per task. Pro: 7. Elite (lifetime): every available offset. */
export const FREE_TASK_REMINDER_LIMIT = 3;
export const PRO_TASK_REMINDER_LIMIT = 7;

export type ReminderTier = "free" | "pro" | "elite";

export function reminderLimitForTier(tier: ReminderTier) {
  if (tier === "elite") return Infinity;
  return tier === "pro" ? PRO_TASK_REMINDER_LIMIT : FREE_TASK_REMINDER_LIMIT;
}

export function taskReminderLimit(tier: boolean | ReminderTier) {
  if (typeof tier === "boolean") return tier ? PRO_TASK_REMINDER_LIMIT : FREE_TASK_REMINDER_LIMIT;
  return reminderLimitForTier(tier);
}

export function normalizeTaskReminderOffsets(offsets: TaskReminderOffset[], tier: boolean | ReminderTier) {
  const known = TASK_REMINDER_OPTIONS.map((option) => option.id);
  const unique = Array.from(new Set(offsets)).filter((offset): offset is TaskReminderOffset => known.includes(offset));
  return unique.slice(0, taskReminderLimit(tier));
}

export function taskReminderDate(dueAt: Date, offset: TaskReminderOffset) {
  const option = TASK_REMINDER_OPTIONS.find((candidate) => candidate.id === offset);
  return new Date(dueAt.getTime() - (option?.minutesBefore ?? 0) * 60_000);
}

export function habitDailyTarget(reminderTimes: string[], isPremium: boolean) {
  return isPremium ? Math.max(1, reminderTimes.length) : 1;
}

/** اليوم بصيغة yyyy-mm-dd بالساعة المحلية — العدّاد بيتصفّر لوحده لما اليوم يتغيّر. */
export function habitDayStamp(date: Date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function habitDayKey(habitId: string, date: Date = new Date()) {
  return `${habitId}:${habitDayStamp(date)}`;
}
