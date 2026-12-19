/**
 * الجزء النقي من تذكير المية: حساب الساعات بس، من غير أي كود native،
 * عشان يتختبر لوحده من غير ما يشيل expo-notifications.
 */
export type WaterReminderSettings = {
  enabled: boolean;
  everyHours: number;
  startHour: number;
  endHour: number;
};

export const DEFAULT_WATER_REMINDER: WaterReminderSettings = { enabled: false, everyHours: 2, startHour: 9, endHour: 22 };

/** الساعات اللي هيتبعت فيها تذكير، من البداية للنهاية. */
export function reminderHours(settings: WaterReminderSettings): number[] {
  const every = Math.max(1, Math.min(8, Math.floor(settings.everyHours || 2)));
  const start = Math.max(0, Math.min(23, Math.floor(settings.startHour ?? 9)));
  const end = Math.max(start, Math.min(23, Math.floor(settings.endHour ?? 22)));
  const hours: number[] = [];
  for (let hour = start; hour <= end; hour += every) hours.push(hour);
  return hours;
}
