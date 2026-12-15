import type { PrayerWidgetContent } from "@/modules/prayer-widget/src/PrayerWidget.types";
import { formatClock, nextPrayer, PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";

/** The six rows the widget shows, in reading order. */
export const WIDGET_PRAYER_KEYS: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

export type ContentInput = {
  times: Record<PrayerKey, Date | null> | null;
  now: Date;
  hijri?: { textAr?: string } | null;
  cityLabel: string;
  weather?: string;
  /** Tomorrow's fajr, so the widget keeps counting after isha instead of going blank. */
  tomorrowFajr?: Date | null;
};

/** The exact strings the widget paints. Kept in one place so the preview and the widget agree. */
export function buildPrayerWidgetContent({ times, now, hijri, cityLabel, weather, tomorrowFajr }: ContentInput): PrayerWidgetContent {
  // بعد العشاء مفيش صلاة النهاردة، فالويدجت بيعرض فجر بكرة بدل ما يفضل شرطات.
  const upcoming = (times ? nextPrayer(times, now) : null) ?? (tomorrowFajr ? { key: "fajr" as PrayerKey, at: tomorrowFajr } : null);
  const remainingMinutes = upcoming ? Math.max(0, Math.round((upcoming.at.getTime() - now.getTime()) / 60_000)) : null;
  const countdown = remainingMinutes === null
    ? "--:--"
    : `${Math.floor(remainingMinutes / 60)}:${String(remainingMinutes % 60).padStart(2, "0")}`;
  return {
    city: cityLabel,
    hijri: hijri?.textAr ?? "",
    weather: weather ?? "",
    nextName: upcoming ? PRAYER_LABELS[upcoming.key].ar : "—",
    nextTime: upcoming ? formatClock(upcoming.at, true) : "",
    countdown,
    countdownLabel: upcoming ? `باقي على ${PRAYER_LABELS[upcoming.key].ar}` : "",
    prayers: WIDGET_PRAYER_KEYS.map((prayer) => ({
      name: PRAYER_LABELS[prayer].ar,
      time: formatClock(times?.[prayer] ?? null, true),
      next: upcoming?.key === prayer,
    })),
    schedule: buildSchedule(times, tomorrowFajr),
    updatedAt: Date.now(),
  };
}

/** كل المواقيت كلحظات مطلقة، ومعاها فجر بكرة — الويدجت بيحسب منها «الصلاة الجاية» والعدّاد بنفسه. */
function buildSchedule(times: Record<PrayerKey, Date | null> | null, tomorrowFajr?: Date | null) {
  const entries: { key: string; name: string; at: number }[] = [];
  for (const key of WIDGET_PRAYER_KEYS) {
    const at = times?.[key];
    if (at) entries.push({ key, name: PRAYER_LABELS[key].ar, at: at.getTime() });
  }
  if (tomorrowFajr) entries.push({ key: "fajr", name: PRAYER_LABELS.fajr.ar, at: tomorrowFajr.getTime() });
  return entries.sort((left, right) => left.at - right.at);
}

