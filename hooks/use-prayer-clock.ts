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
      const resolved = loaded.preferGps ? await resolveDevicePlace(city) : (city ? { latitude: city.latitude, longitude: city.longitude, labelAr: city.ar, labelEn: city.en, source: "city" as const } : null);
      if (alive) setPlace(resolved);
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

  const hijri = useMemo(() => hijriDate(now, settings?.hijriAdjustmentDays ?? 0), [now, settings?.hijriAdjustmentDays]);

  return { settings, place, times, hijri, logged, now, upcoming: times ? nextPrayer(times, now) : null, setLogged };
}
