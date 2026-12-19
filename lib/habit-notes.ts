/**
 * ملاحظة قصيرة مع تسجيل العادة: «صليت في المسجد»، «مشيت ٢٠ دقيقة».
 * منطق نقي — بيتختبر لوحده.
 */

export const HABIT_NOTE_MAX = 80;

export type HabitNote = { id: string; habitId: string; day: string; text: string; at: string };

export function normalizeHabitNote(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, HABIT_NOTE_MAX);
}

export function addHabitNote(notes: HabitNote[], input: { habitId: string; day: string; text: string; now?: Date }): HabitNote[] {
  const text = normalizeHabitNote(input.text);
  if (!text) return notes;
  const now = input.now ?? new Date();
  const note: HabitNote = { id: `note-${now.getTime()}-${notes.length}`, habitId: input.habitId, day: input.day, text, at: now.toISOString() };
  return [note, ...notes].slice(0, 300);
}

export function notesForHabit(notes: HabitNote[], habitId: string, limit = 5): HabitNote[] {
  return notes.filter((note) => note.habitId === habitId).slice(0, limit);
}
