import { useEffect, useMemo, useState } from "react";

import { findPrayerPlace, resolveDevicePlace, type ResolvedPlace } from "@/lib/prayer-location";
import { loadPrayerLog } from "@/lib/prayer-log";
import type { PrayerKey } from "@/lib/prayer-times";
import { loadPrayerSettings, type PrayerSettings } from "@/lib/prayer-settings";
import { computePrayerTimes, hijriDate, nextPrayer } from "@/lib/prayer-times";

/** Prayer settings, place, times and the day's log for one account, refreshed every half minute. */
export function usePrayerClock(scope: string, enabled = true) {
  const [settings, setSettings] = useState<PrayerSettings | null>(null);
  const [place, setPlace] = useState<ResolvedPlace | null>(null);
  const [logged, setLogged] = useState<PrayerKey[]>([]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void loadPrayerSettings(scope).then(async (loaded) => {
      if (!alive) return;
      setSettings(loaded);
      const city = findPrayerPlace(loaded.placeId);
      const fallback = findPrayerPlace("cairo");
      // Show the saved city (or Cairo) at once, so the card is never left empty while the GPS fix
      // is still coming, then swap in the device's own place when the location actually resolves.
      const immediate = (city ? { latitude: city.latitude, longitude: city.longitude, labelAr: city.ar, labelEn: city.en, source: "city" as const } : null)
        ?? (fallback ? { latitude: fallback.latitude, longitude: fallback.longitude, labelAr: fallback.ar, labelEn: fallback.en, source: "city" as const } : null);
      if (!alive) return;
      setPlace(immediate);
      if (!loaded.preferGps) return;
      const device = await resolveDevicePlace(city).catch(() => null);
      if (!alive || !device) return;
      setPlace(device);
    });
    return () => { alive = false; };
  }, [scope, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void loadPrayerLog(scope, now).then((value) => { if (alive) setLogged(value); });
    return () => { alive = false; };
  }, [scope, enabled, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps

  const times = useMemo(() => {
    if (!place || !settings || !enabled) return null;
    return computePrayerTimes({ date: now, latitude: place.latitude, longitude: place.longitude, timeZoneOffsetMinutes: -now.getTimezoneOffset(), methodId: settings.methodId, asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1 }).times;
  }, [place, settings, now, enabled]);

  // فجر بكرة: عشان الكارت يفضل شغال بعد العشاء بدل ما «الصلاة الجاية» تبقى شرطة.
  const tomorrowFajr = useMemo(() => {
    if (!place || !settings) return null;
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return computePrayerTimes({ date: tomorrow, latitude: place.latitude, longitude: place.longitude, timeZoneOffsetMinutes: -now.getTimezoneOffset(), methodId: settings.methodId, asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1 }).times.fajr;
  }, [place, settings, now]);

  const hijri = useMemo(() => hijriDate(now, settings?.hijriAdjustmentDays ?? 0), [now, settings?.hijriAdjustmentDays]);

  return { settings, place, times, hijri, logged, now, upcoming: times ? nextPrayer(times, now, tomorrowFajr) : null, setLogged };
}
