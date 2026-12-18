import type { PrayerWidgetContent } from "@/modules/prayer-widget/src/PrayerWidget.types";
import { formatClockLatin, nextPrayer, PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";

/**
 * The five prayers the widget counts down to. Sunrise is deliberately not here: it is a time, not a
 * prayer, so nextPrayer skips it and the schedule must not carry it either.
 */
export const WIDGET_PRAYER_KEYS: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

/** Every row the widget can draw, in reading order, sunrise included. */
export const WIDGET_DISPLAY_KEYS: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

/** The default order and visibility: all six, in reading order. */
export const DEFAULT_PRAYER_ORDER: PrayerKey[] = [...WIDGET_DISPLAY_KEYS];

/**
 * ترتيب الصفوف ثابت: الفجر ← الشروق ← الظهر ← العصر ← المغرب ← العشا.
 *
 * القايمة اللي جاية من الإعدادات بتتقرأ كـ«الصفوف الظاهرة» بس، مش ترتيب: أي ترتيب محفوظ قديم
 * (أو ترتيب جاي من الداتا) بيتظبط على الترتيب الثابت ده، فالويدجت عمره ما يعرض الصلوات مبعترة.
 */
export function orderPrayerRows(selected?: PrayerKey[] | null): PrayerKey[] {
  if (!selected || !selected.length) return [...DEFAULT_PRAYER_ORDER];
  const wanted = new Set(selected.filter((key) => WIDGET_DISPLAY_KEYS.includes(key)));
  if (!wanted.size) return [...DEFAULT_PRAYER_ORDER];
  return WIDGET_DISPLAY_KEYS.filter((key) => wanted.has(key));
}

/** أول صف من صفوف الويدجت وقته لسه جاي — الشروق داخل، عشان العدّاد يطابق الصف المعروض. */
function nextRow(rows: PrayerKey[], times: Record<PrayerKey, Date | null>, now: Date) {
  let best: { key: PrayerKey; at: Date } | null = null;
  for (const key of rows) {
    const at = times[key];
    if (!at || at.getTime() <= now.getTime()) continue;
    if (!best || at.getTime() < best.at.getTime()) best = { key, at };
  }
  return best;
}

export type ContentInput = {
  times: Record<PrayerKey, Date | null> | null;
  now: Date;
  hijri?: { text?: string; textAr?: string } | null;
  /** «17 ديسمبر 2026» — الميلادي جنب الهجري. */
  gregorian?: string;
  cityLabel: string;
  weather?: string;
  /** Tomorrow's fajr, so the widget keeps counting after isha instead of going blank. */
  tomorrowFajr?: Date | null;
  /** Which rows to draw and in what order; sunrise may be included here but never in the schedule. */
  order?: PrayerKey[];
};

/** The exact strings the widget paints. Kept in one place so the preview and the widget agree. */
export function buildPrayerWidgetContent({ times, now, hijri, gregorian, cityLabel, weather, tomorrowFajr, order }: ContentInput): PrayerWidgetContent {
  const rows = orderPrayerRows(order);
  // بعد العشاء مفيش صلاة النهاردة، فالويدجت بيعرض فجر بكرة بدل ما يفضل شرطات.
  // The countdown follows the same rows the widget draws, sunrise included, so the highlighted
  // cell and the «باقي على …» line can never point at different prayers.
  const rowUpcoming = times ? nextRow(rows, times, now) : null;
  const upcoming = rowUpcoming ?? (tomorrowFajr ? { key: "fajr" as PrayerKey, at: tomorrowFajr } : null);
  const remainingMinutes = upcoming ? Math.max(0, Math.round((upcoming.at.getTime() - now.getTime()) / 60_000)) : null;
  const countdown = remainingMinutes === null
    ? "--:--"
    : `${Math.floor(remainingMinutes / 60)}:${String(remainingMinutes % 60).padStart(2, "0")}`;
  return {
    now: formatClockLatin(now),
    city: cityLabel,
    hijri: hijri?.text ?? hijri?.textAr ?? "",
    gregorian: gregorian ?? "",
    weather: weather ?? "",
    nextName: upcoming ? PRAYER_LABELS[upcoming.key].ar : "—",
    nextTime: upcoming ? formatClockLatin(upcoming.at) : "",
    countdown,
    countdownLabel: upcoming ? `باقي على ${PRAYER_LABELS[upcoming.key].ar}` : "",
    prayers: rows.map((prayer) => ({
      name: PRAYER_LABELS[prayer].ar,
      time: formatClockLatin(times?.[prayer] ?? null),
      next: upcoming?.key === prayer,
    })),
    schedule: buildSchedule(times, tomorrowFajr, rows),
    updatedAt: Date.now(),
  };
}

/**
 * كل المواقيت كلحظات مطلقة، ومعاها فجر بكرة — الويدجت بيحسب منها «الجاي» والعدّاد بنفسه.
 * الشروق داخل هنا (مش في WIDGET_PRAYER_KEYS) لأن الصف بيعرضه، والعدّاد لازم يعدّ لللي قبله
 * بالظبط: بعد الفجر الجاي هو الشروق مش الظهر. الإشعارات وتسجيل الصلوات لسه على الصلوات الخمس.
 */
function buildSchedule(times: Record<PrayerKey, Date | null> | null, tomorrowFajr?: Date | null, rows: PrayerKey[] = DEFAULT_PRAYER_ORDER) {
  const entries: { key: string; name: string; at: number }[] = [];
  for (const key of rows) {
    const at = times?.[key];
    if (at) entries.push({ key, name: PRAYER_LABELS[key].ar, at: at.getTime() });
  }
  if (tomorrowFajr) entries.push({ key: "fajr", name: PRAYER_LABELS.fajr.ar, at: tomorrowFajr.getTime() });
  return entries.sort((left, right) => left.at - right.at);
}

