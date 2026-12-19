import { it, expect } from "vitest";
import { HABIT_NOTE_MAX, addHabitNote, normalizeHabitNote, notesForHabit } from "@/lib/habit-notes";

const now = new Date(2026, 11, 20, 9, 0, 0);

it("keeps a short note with the habit and the day", () => {
  const notes = addHabitNote([], { habitId: "h1", day: "2026-12-20", text: " مشيت  ٢٠ دقيقة ", now });
  expect(notes[0].text).toBe("مشيت ٢٠ دقيقة");
  expect(notes[0].habitId).toBe("h1");
  expect(notes[0].day).toBe("2026-12-20");
});

it("an empty note is ignored", () => {
  expect(addHabitNote([], { habitId: "h1", day: "2026-12-20", text: "   ", now })).toHaveLength(0);
});

it("notes are capped and filtered per habit", () => {
  expect(normalizeHabitNote("ا".repeat(HABIT_NOTE_MAX + 20))).toHaveLength(HABIT_NOTE_MAX);
  const notes = addHabitNote(addHabitNote([], { habitId: "h1", day: "2026-12-19", text: "أول", now }), { habitId: "h2", day: "2026-12-20", text: "تاني", now });
  expect(notesForHabit(notes, "h1").map((note) => note.text)).toEqual(["أول"]);
});
