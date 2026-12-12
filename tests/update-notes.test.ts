import { expect, it } from "vitest";
import { arabicUpdateNotes } from "../lib/update-notes";

it("uses dedicated Arabic notes instead of the English fallback", () => {
  expect(arabicUpdateNotes({ versionCode: 10091, notesAr: "• تحسين عرض التحديثات\n- إصلاحات للعرض", notes: "English release notes" })).toEqual(["تحسين عرض التحديثات", "إصلاحات للعرض"]);
});
it("supports Arabic notes from the field older versions already read", () => {
  expect(arabicUpdateNotes({ versionCode: 10091, notes: "تحسين عرض التحديثات" })).toEqual(["تحسين عرض التحديثات"]);
});
it("does not invent release details or display English-only notes", () => {
  expect(arabicUpdateNotes({ versionCode: 10091, notes: "A newer build" })).toEqual([]);
  expect(arabicUpdateNotes({ versionCode: 10089, notes: "Reminder updates" })).toHaveLength(3);
});
