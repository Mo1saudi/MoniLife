import AsyncStorage from "@react-native-async-storage/async-storage";

import { DEFAULT_PRAYER_METHOD_ID, type PrayerKey } from "@/lib/prayer-times";

/** الصلوات الخمس اللي ليها أذان — الشروق مش صلاة. */
export const ADHAN_PRAYERS: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export type AdhanSound = "full" | "short" | "silent";

/** شافعي = ظل ١، حنفي = ظل ٢ (يأثر على العصر فقط). */
export type Madhhab = "shafi" | "hanafi";

export const MADHHABS: ReadonlyArray<{ id: Madhhab; ar: string; en: string }> = [
  { id: "shafi", ar: "شافعي", en: "Shafi" },
  { id: "hanafi", ar: "حنفي", en: "Hanafi" },
];

export type PrayerSettings = {
  methodId: string;
  adhanSound: AdhanSound;
  reminderMinutesBefore: number;
  /** Manual city used when the location permission is refused. */
  placeId: string | null;
  preferGps: boolean;
  /** ±2 days, because the arithmetic calendar can differ from local moon sighting. */
  hijriAdjustmentDays: number;
  madhhab: Madhhab;
  /** الصوت المختار من مكتبة الأذان (مضمّن في التطبيق). */
  adhanId: string;
  /** صلوات مكتوم أذانها لوحدها، من غير ما تقفل الصوت كله. */
  mutedPrayers: PrayerKey[];
};

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  methodId: DEFAULT_PRAYER_METHOD_ID,
  adhanSound: "full",
  reminderMinutesBefore: 10,
  placeId: "cairo",
  preferGps: true,
  hijriAdjustmentDays: 0,
  madhhab: "shafi",
  /** الصوت المضمّن، عشان أول تشغيل من غير إنترنت يبقى فيه أذان مسموع. */
  adhanId: "haram",
  mutedPrayers: [],
};

export const ADHAN_SOUNDS: ReadonlyArray<{ id: AdhanSound; ar: string; en: string }> = [
  { id: "full", ar: "أذان كامل", en: "Full adhan" },
  { id: "short", ar: "أذان مختصر", en: "Short adhan" },
  { id: "silent", ar: "بدون صوت", en: "Silent" },
];

const PREFIX = "omni-life:prayer-settings:";

function key(scope: string) {
  return `${PREFIX}${scope.trim().toLowerCase()}`;
}

export function normalizePrayerSettings(raw: unknown): PrayerSettings {
  const value = (raw ?? {}) as Partial<PrayerSettings>;
  const reminder = Number(value.reminderMinutesBefore);
  return {
    methodId: typeof value.methodId === "string" && value.methodId ? value.methodId : DEFAULT_PRAYER_SETTINGS.methodId,
    adhanSound: value.adhanSound === "short" || value.adhanSound === "silent" || value.adhanSound === "full" ? value.adhanSound : DEFAULT_PRAYER_SETTINGS.adhanSound,
    reminderMinutesBefore: Number.isFinite(reminder) && reminder >= 0 && reminder <= 60 ? Math.round(reminder) : DEFAULT_PRAYER_SETTINGS.reminderMinutesBefore,
    placeId: typeof value.placeId === "string" && value.placeId ? value.placeId : DEFAULT_PRAYER_SETTINGS.placeId,
    preferGps: value.preferGps !== false,
    hijriAdjustmentDays: Number.isFinite(Number(value.hijriAdjustmentDays)) && Math.abs(Number(value.hijriAdjustmentDays)) <= 2 ? Math.round(Number(value.hijriAdjustmentDays)) : 0,
    madhhab: value.madhhab === "hanafi" ? "hanafi" : "shafi",
    adhanId: typeof value.adhanId === "string" && value.adhanId ? value.adhanId : DEFAULT_PRAYER_SETTINGS.adhanId,
    mutedPrayers: Array.isArray(value.mutedPrayers) ? ADHAN_PRAYERS.filter((key) => (value.mutedPrayers ?? []).includes(key)) : [],
  };
}

export async function loadPrayerSettings(scope: string): Promise<PrayerSettings> {
  if (!scope.trim()) return DEFAULT_PRAYER_SETTINGS;
  try {
    const raw = await AsyncStorage.getItem(key(scope));
    return normalizePrayerSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_PRAYER_SETTINGS;
  }
}

export async function savePrayerSettings(scope: string, settings: PrayerSettings) {
  if (!scope.trim()) return;
  await AsyncStorage.setItem(key(scope), JSON.stringify(normalizePrayerSettings(settings)));
}
