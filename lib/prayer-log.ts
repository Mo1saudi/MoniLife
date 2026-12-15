import AsyncStorage from "@react-native-async-storage/async-storage";

import type { PrayerKey } from "@/lib/prayer-times";

const LOGGED: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

function dayKey(scope: string, date: Date) {
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return `omni-life:prayer-log:${scope.trim().toLowerCase()}:${stamp}`;
}

export function prayerLoggable(): PrayerKey[] {
  return LOGGED;
}

export async function loadPrayerLog(scope: string, date: Date): Promise<PrayerKey[]> {
  if (!scope.trim()) return [];
  try {
    const raw = await AsyncStorage.getItem(dayKey(scope, date));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed.filter((item) => LOGGED.includes(item as PrayerKey)) as PrayerKey[]) : [];
  } catch {
    return [];
  }
}

export async function togglePrayerLogged(scope: string, date: Date, prayer: PrayerKey) {
  if (!scope.trim()) return [];
  const current = await loadPrayerLog(scope, date);
  const next = current.includes(prayer) ? current.filter((item) => item !== prayer) : [...current, prayer];
  await AsyncStorage.setItem(dayKey(scope, date), JSON.stringify(next));
  return next;
}
