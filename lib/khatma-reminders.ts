import AsyncStorage from "@react-native-async-storage/async-storage";

import { isoDate, type KhatmaPlan, type KhatmaProgress } from "@/lib/khatma-plan";
import { cancelScheduledOmniNotification, scheduleHighPriorityNotification } from "@/lib/omni-notifications";

const KEY = "omni-life:khatma:reminders:v1";
const DAY_MS = 86_400_000;
const HORIZON_DAYS = 14;

/** إشعار يومي بالورد: بنحجز 14 يوم قدام ونلغي اللي اتخطى. */
export async function scheduleKhatmaReminders(isArabic: boolean, plan: KhatmaPlan, progress: KhatmaProgress, hour = 20): Promise<string[]> {
  let previous: string[] = [];
  try {
    previous = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]") as string[];
  } catch {
    previous = [];
  }
  const scheduled: string[] = [];
  const now = Date.now();
  for (let offset = 0; offset < HORIZON_DAYS; offset += 1) {
    const day = new Date();
    day.setDate(day.getDate() + offset);
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0, 0);
    if (at.getTime() <= now + 60_000) continue;
    const pages = Math.min(plan.dailyPages, Math.max(0, progress.remainingPages));
    if (pages <= 0) break;
    try {
      const identifier = await scheduleHighPriorityNotification(
        {
          title: isArabic ? "ورد الختمة النهاردة" : "Today's khatma wird",
          body: isArabic ? `${pages} صفحة عليك النهاردة — كمل ختمتك.` : `${pages} pages today to keep your khatma going.`,
          target: { kind: "dashboard", id: "religion" },
        },
        at,
        `khatma-${isoDate(day)}`,
      );
      if (identifier) scheduled.push(identifier);
    } catch {
      // إشعار واحد فشل مش بيوقف الباقي.
    }
  }
  for (const identifier of previous) if (!scheduled.includes(identifier)) void cancelScheduledOmniNotification(identifier);
  await AsyncStorage.setItem(KEY, JSON.stringify(scheduled));
  return scheduled;
}

export async function cancelKhatmaReminders(): Promise<void> {
  let previous: string[] = [];
  try {
    previous = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]") as string[];
  } catch {
    previous = [];
  }
  for (const identifier of previous) void cancelScheduledOmniNotification(identifier);
  await AsyncStorage.setItem(KEY, JSON.stringify([]));
}

/** فاضي في الاختبارات وبيتجاهل الأيام اللي فاتت. */
export function khatmaReminderDays(count: number, from = new Date()) {
  return Array.from({ length: count }, (_, index) => isoDate(new Date(from.getTime() + index * DAY_MS)));
}
