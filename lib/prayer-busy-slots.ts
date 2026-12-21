import { findPrayerPlace } from "./prayer-location";
import { loadPrayerSettings } from "./prayer-settings";
import { cityOffsetMinutes, computePrayerTimes } from "./prayer-times";

/**
 * مواقيت صلاة اليوم كأوقات مشغولة، عشان أي اقتراح موعد ميقعش على صلاة أو بعدها بشوية.
 * لو المكان مش معروف (المستخدم رافض الموقع ومختارش مدينة) بنرجّع قايمة فاضية بدل ما نخترع أوقات.
 */
export async function todayPrayerBusySlots(scope: string, now: Date, minutesAfter = 15): Promise<{ at: string; minutes: number }[]> {
  try {
    const settings = await loadPrayerSettings(scope);
    const place = findPrayerPlace(settings.placeId);
    if (!place) return [];
    const { times } = computePrayerTimes({
      date: now,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZoneOffsetMinutes: cityOffsetMinutes(settings.placeId, now),
      methodId: settings.methodId,
      asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1,
    });
    return Object.values(times)
      .filter((value): value is Date => value instanceof Date && !Number.isNaN(value.getTime()))
      .map((value) => ({ at: value.toISOString(), minutes: minutesAfter }));
  } catch {
    return [];
  }
}
