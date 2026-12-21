import AsyncStorage from "@react-native-async-storage/async-storage";

import { cancelScheduledOmniNotification, requestOmniNotificationPermissions, scheduleHabitReminderNotification } from "@/lib/omni-notifications";

/**
 * ملخص الصبح: إشعار واحد بدل سلسلة إشعارات متفرقة للمهام والعادات والصلاة.
 * بيتعاد جدولته كل مرة التطبيق يفتح، وبيفضل شغال حتى لو التطبيق مقفول.
 */
const STORAGE_KEY = "omni-life:morning-briefing:v1";
export const DEFAULT_MORNING_BRIEFING_MINUTES = 8 * 60;

export type MorningBriefingInput = {
  isArabic: boolean;
  openTasks: number;
  habitsDone: number;
  habitsTotal: number;
  nextPrayer: string | null;
  minutes?: number;
};

export function buildMorningBriefingCopy(input: MorningBriefingInput): { title: string; body: string } {
  const { isArabic, openTasks, habitsDone, habitsTotal, nextPrayer } = input;
  const parts: string[] = [];
  if (isArabic) {
    if (openTasks > 0) parts.push(`${openTasks} مهام مفتوحة`);
    if (habitsTotal > 0) parts.push(`عادات ${habitsDone} من ${habitsTotal}`);
    if (nextPrayer) parts.push(`أقرب صلاة ${nextPrayer}`);
    return {
      title: parts.length ? `صباحك أهدى: ${parts[0]}` : "صباحك أهدى — يوم جديد",
      body: parts.length ? `${parts.join(" · ")}. ابدأ بأصغر خطوة.` : "مفيش حاجة مستعجلة النهاردة. اختار خطوة واحدة صغيرة وابدأ.",
    };
  }
  if (openTasks > 0) parts.push(`${openTasks} open tasks`);
  if (habitsTotal > 0) parts.push(`${habitsDone} of ${habitsTotal} habits`);
  if (nextPrayer) parts.push(`next prayer ${nextPrayer}`);
  return {
    title: parts.length ? `Good morning: ${parts[0]}` : "Good morning — a new day",
    body: parts.length ? `${parts.join(" · ")}. Start with the smallest step.` : "Nothing urgent today. Pick one small step and begin.",
  };
}

export function nextBriefingTime(minutes: number, now = new Date()): Date {
  const at = new Date(now);
  at.setSeconds(0, 0);
  at.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at;
}

export async function scheduleMorningBriefing(input: MorningBriefingInput, now = new Date()): Promise<string | null> {
  const permission = await requestOmniNotificationPermissions();
  if (permission !== "granted") return null;
  const previous = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (previous) await cancelScheduledOmniNotification(previous).catch(() => undefined);
  const copy = buildMorningBriefingCopy(input);
  const id = await scheduleHabitReminderNotification(
    { title: copy.title, body: copy.body, target: { kind: "dashboard", id: "morning-briefing" } },
    nextBriefingTime(input.minutes ?? DEFAULT_MORNING_BRIEFING_MINUTES, now),
    "daily",
  ).catch(() => null);
  if (id) await AsyncStorage.setItem(STORAGE_KEY, id).catch(() => undefined);
  else await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  return id ?? null;
}

export async function cancelMorningBriefing(): Promise<void> {
  const previous = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (previous) await cancelScheduledOmniNotification(previous).catch(() => undefined);
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
}
