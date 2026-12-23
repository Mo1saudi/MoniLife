import AsyncStorage from "@react-native-async-storage/async-storage";

import { arabicMinutes } from "@/lib/arabic-durations";
import { cancelScheduledOmniNotification, scheduleHighPriorityNotification } from "@/lib/omni-notifications";
import { findPrayerPlace, resolveDevicePlace } from "@/lib/prayer-location";
import { loadPrayerSettings, type PrayerSettings } from "@/lib/prayer-settings";
import { cityOffsetMinutes, computePrayerTimes, PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";
import { readAdhanStatus, scheduleAdhanAlarms, type AdhanStatus } from "@/modules/prayer-widget";

/**
 * The adhan itself at prayer time, with the app closed. The plan is computed here from the user's own
 * place and method, handed to the native exact alarms, and rebuilt whenever the app opens — plus by the
 * native side after a reboot or a clock change.
 */
const PRAYERS: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export type AdhanPlan = Array<{ key: PrayerKey; at: number }>;

export function buildAdhanPlan(settings: PrayerSettings, place: { latitude: number; longitude: number }, now: Date = new Date()): AdhanPlan {
  const plan: AdhanPlan = [];
  for (const dayOffset of [0, 1]) {
    const date = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const times = computePrayerTimes({
      date,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZoneOffsetMinutes: cityOffsetMinutes(settings.placeId, date),
      methodId: settings.methodId,
      asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1,
    });
    for (const key of PRAYERS) {
      const at = times.times[key];
      if (at && at.getTime() > now.getTime() + 30_000) plan.push({ key, at: at.getTime() });
    }
  }
  return plan;
}

/** True when the user asked for a sound and the device can actually fire it. */
export function adhanCanSound(settings: PrayerSettings | null): boolean {
  return Boolean(settings && settings.adhanSound !== "silent");
}

const PRE_ALERT_KEY = "omni-life:adhan-pre:v1";

/** تنبيه قبل الأذان بـ«التنبيه قبل الأذان» دقيقة — إشعار حقيقي، مش مجرد رقم محفوظ في الإعدادات. */
async function schedulePreAdhanReminders(plan: AdhanPlan, minutesBefore: number, isArabic: boolean) {
  let previous: string[] = [];
  try { previous = JSON.parse((await AsyncStorage.getItem(PRE_ALERT_KEY)) ?? "[]") as string[]; } catch { previous = []; }
  const scheduled: string[] = [];
  if (minutesBefore > 0) {
    for (const entry of plan) {
      const at = new Date(entry.at - minutesBefore * 60_000);
      if (at.getTime() <= Date.now() + 5_000) continue;
      const label = isArabic ? PRAYER_LABELS[entry.key].ar : PRAYER_LABELS[entry.key].en;
      try {
        const identifier = await scheduleHighPriorityNotification(
          {
            title: isArabic ? `اقتربت صلاة ${label}` : `${label} is close`,
            body: isArabic ? `فاضل ${arabicMinutes(minutesBefore)} للأذان — جهّز نفسك.` : `${minutesBefore} minutes to the adhan — get ready.`,
            target: { kind: "dashboard", id: "prayer" },
          },
          at,
          `adhan-pre-${entry.key}-${entry.at}`,
        );
        if (identifier) scheduled.push(identifier);
      } catch { /* one missed pre-alert must not stop the rest */ }
    }
  }
  for (const identifier of previous) if (!scheduled.includes(identifier)) void cancelScheduledOmniNotification(identifier);
  await AsyncStorage.setItem(PRE_ALERT_KEY, JSON.stringify(scheduled));
  return scheduled.length;
}

export async function scheduleAdhanFromSettings(scope: string, now: Date = new Date(), isArabic = true): Promise<{ scheduled: boolean; count: number; status: AdhanStatus | null }> {
  const settings = await loadPrayerSettings(scope);
  if (!adhanCanSound(settings)) {
    const status = await readAdhanStatus();
    return { scheduled: false, count: 0, status };
  }
  const city = findPrayerPlace(settings.placeId);
  const place = settings.preferGps ? await resolveDevicePlace(city) : city ? { latitude: city.latitude, longitude: city.longitude } : null;
  if (!place) {
    const status = await readAdhanStatus();
    return { scheduled: false, count: 0, status };
  }
  const plan = buildAdhanPlan(settings, place, now).filter((entry) => !settings.mutedPrayers.includes(entry.key));
  const ok = await scheduleAdhanAlarms(plan, settings.adhanId, settings.adhanSound === "short" ? "short" : "full");
  await schedulePreAdhanReminders(plan, settings.reminderMinutesBefore, isArabic).catch(() => 0);
  const status = await readAdhanStatus();
  return { scheduled: ok, count: plan.length, status };
}

export async function getAdhanStatus(): Promise<AdhanStatus | null> {
  return readAdhanStatus();
}

export function adhanStatusLine(status: AdhanStatus | null, isArabic: boolean): string {
  if (!status) return isArabic ? "الأذان الصوتي جاهز — المنبهات بتتظبط مع المواقيت." : "Adhan audio is ready; alarms arm with the prayer times.";
  const when = status.lastScheduledAt ? status.lastScheduledAt.replace("T", " ") : (isArabic ? "لسه" : "never");
  return isArabic
    ? `المنبهات المجدولة: ${status.scheduled} · آخر تحديث: ${when}`
    : `Scheduled alarms: ${status.scheduled} · last update: ${when}`;
}

