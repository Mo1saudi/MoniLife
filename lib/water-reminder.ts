import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { cancelAndroidPersistentReminder, scheduleAndroidPersistentReminder } from "@/lib/android-background-reliability";
import { buildOmniNotificationRoute } from "@/lib/notification-routing";
import { getSoundChannel } from "@/lib/notification-sound-service";
import { DEFAULT_WATER_REMINDER, reminderHours, type WaterReminderSettings } from "@/lib/water-reminder-schedule";

export { DEFAULT_WATER_REMINDER, reminderHours };
export type { WaterReminderSettings };

/**
 * تذكير شرب المية: كل كام ساعة من الصبح لبالليل. الإشعارات بتتجدول على الجهاز نفسه،
 * ومفيش أي سيرفر ولا حساب بيتبعتله حاجة.
 */
const STORAGE_KEY = (scope: string) => `omni-life:water-reminder:v1:${scope}`;
const ID_PREFIX = "omni-water-reminder-";
const ROUTE = buildOmniNotificationRoute({ kind: "health", id: "water" });


export function reminderIds(scope: string): string[] {
  return Array.from({ length: 24 }, (_, hour) => `${ID_PREFIX}${scope}-${hour}`);
}

export async function loadWaterReminder(scope: string): Promise<WaterReminderSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY(scope));
    if (!raw) return { ...DEFAULT_WATER_REMINDER };
    const parsed = JSON.parse(raw) as Partial<WaterReminderSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      everyHours: Math.max(1, Math.min(8, Number(parsed.everyHours) || DEFAULT_WATER_REMINDER.everyHours)),
      startHour: Math.max(0, Math.min(23, Number(parsed.startHour ?? DEFAULT_WATER_REMINDER.startHour))),
      endHour: Math.max(0, Math.min(23, Number(parsed.endHour ?? DEFAULT_WATER_REMINDER.endHour))),
    };
  } catch {
    return { ...DEFAULT_WATER_REMINDER };
  }
}

export async function saveWaterReminder(scope: string, settings: WaterReminderSettings): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY(scope), JSON.stringify(settings)).catch(() => undefined);
}

export async function cancelWaterReminders(scope: string): Promise<void> {
  for (const id of reminderIds(scope)) {
    await cancelAndroidPersistentReminder(id).catch(() => undefined);
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  }
}

export async function scheduleWaterReminders(scope: string, settings: WaterReminderSettings): Promise<number> {
  await cancelWaterReminders(scope);
  if (!settings.enabled) return 0;

  const permission = await Notifications.getPermissionsAsync().catch(() => null);
  if (permission && !permission.granted) {
    const asked = await Notifications.requestPermissionsAsync().catch(() => null);
    if (!asked?.granted) return 0;
  }

  let scheduled = 0;
  for (const hour of reminderHours(settings)) {
    const at = new Date();
    at.setHours(hour, 0, 0, 0);
    const id = `${ID_PREFIX}${scope}-${hour}`;
    const title = "وقت المية";
    const body = "كوباية مية عشان توصل لهدفك النهاردة";
    if (Platform.OS === "android") {
      const persistent = await scheduleAndroidPersistentReminder({
        id,
        title,
        body,
        at,
        route: ROUTE,
        channelId: getSoundChannel("habits", at, 0),
        repeat: "daily",
      }).catch(() => null);
      if (persistent) {
        scheduled += 1;
        continue;
      }
    }
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, sound: "default" },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0 },
    }).catch(() => undefined);
    scheduled += 1;
  }
  return scheduled;
}
