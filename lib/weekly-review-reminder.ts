import AsyncStorage from "@react-native-async-storage/async-storage";

import { cancelScheduledOmniNotification, requestOmniNotificationPermissions, scheduleHabitReminderNotification } from "@/lib/omni-notifications";

/**
 * تذكير المراجعة الأسبوعية: إشعار واحد كل يوم أحد بالليل بيفتح المراجعة جوه التطبيق.
 */
const STORAGE_KEY = "omni-life:weekly-review-reminder:v1";
export const WEEKLY_REVIEW_DAY = 0; // الأحد
export const WEEKLY_REVIEW_MINUTES = 20 * 60;

export function nextWeeklyReviewTime(now = new Date(), minutes = WEEKLY_REVIEW_MINUTES): Date {
  const at = new Date(now);
  at.setSeconds(0, 0);
  at.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  const daysAhead = (WEEKLY_REVIEW_DAY - at.getDay() + 7) % 7;
  at.setDate(at.getDate() + daysAhead);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 7);
  return at;
}

export async function scheduleWeeklyReviewReminder(isArabic: boolean, now = new Date()): Promise<string | null> {
  const permission = await requestOmniNotificationPermissions();
  if (permission !== "granted") return null;
  const previous = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (previous) await cancelScheduledOmniNotification(previous).catch(() => undefined);
  const id = await scheduleHabitReminderNotification(
    {
      title: isArabic ? "وقت المراجعة الأسبوعية" : "Your weekly review",
      body: isArabic ? "دقيقتين تشوف فيها اللي مشي واللي محتاج تعديل — من غير لوم." : "Two minutes to see what moved and what needs adjusting — no judgment.",
      target: { kind: "dashboard", id: "weekly-review" },
    },
    nextWeeklyReviewTime(now),
    "weekly",
  ).catch(() => null);
  if (id) await AsyncStorage.setItem(STORAGE_KEY, id).catch(() => undefined);
  else await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  return id ?? null;
}

export async function cancelWeeklyReviewReminder(): Promise<void> {
  const previous = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (previous) await cancelScheduledOmniNotification(previous).catch(() => undefined);
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
}
