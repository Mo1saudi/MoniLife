/**
 * اقتراح وقت لمهمة من غير موعد: بيدوّر على أقرب ساعة فاضية في يوم المستخدم، بعيد عن
 * المهام اللي عليها مواعيد، وجوه ساعات النهار المعقولة (8 الصبح — 9 بالليل).
 *
 * القاعدة: الاقتراح اقتراح. المستخدم بيشوفه ويقدر يغيّره؛ مفيش أي موعد بيتحجز من غير ضغطة منه.
 */
export type BusySlot = { at: string; minutes?: number };

const DAY_START_HOUR = 8;
const DAY_END_HOUR = 21;
const DEFAULT_SLOT_MINUTES = 60;
const GUARD_MINUTES = 20;

export function suggestTaskTime(now: Date, busy: BusySlot[] = []): Date {
  const taken = busy
    .map((slot) => {
      const at = new Date(slot.at);
      if (Number.isNaN(at.getTime())) return null;
      return { start: at.getTime(), end: at.getTime() + (slot.minutes ?? DEFAULT_SLOT_MINUTES) * 60_000 };
    })
    .filter((slot): slot is { start: number; end: number } => Boolean(slot));

  const candidate = new Date(now);
  candidate.setSeconds(0, 0);
  candidate.setMinutes(candidate.getMinutes() < 30 ? 30 : 0);
  if (candidate.getMinutes() === 0) candidate.setHours(candidate.getHours() + 1);
  if (candidate.getTime() <= now.getTime()) candidate.setHours(candidate.getHours() + 1);

  const dayStart = new Date(now);
  dayStart.setHours(DAY_START_HOUR, 0, 0, 0);
  if (candidate.getTime() < dayStart.getTime()) {
    candidate.setTime(dayStart.getTime());
  }

  const dayEnd = new Date(now);
  dayEnd.setHours(DAY_END_HOUR, 0, 0, 0);

  for (let step = 0; step < 24; step += 1) {
    const slotStart = candidate.getTime();
    const slotEnd = slotStart + DEFAULT_SLOT_MINUTES * 60_000;
    const clashes = taken.some((busySlot) => slotStart < busySlot.end + GUARD_MINUTES * 60_000 && slotEnd > busySlot.start - GUARD_MINUTES * 60_000);
    if (!clashes && slotStart <= dayEnd.getTime()) return new Date(slotStart);
    candidate.setHours(candidate.getHours() + 1);
    if (candidate.getTime() > dayEnd.getTime()) {
      // اليوم خلص: بكرة الصبح بدري بدل ما نقترح وقت عدّى.
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(DAY_START_HOUR, 0, 0, 0);
      return tomorrow;
    }
  }

  const fallback = new Date(now);
  fallback.setHours(fallback.getHours() + 1, 0, 0, 0);
  return fallback;
}

export function formatSuggestedTime(at: Date, isArabic: boolean): string {
  return at.toLocaleTimeString(isArabic ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" });
}
