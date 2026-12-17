import PAGES from "@/assets/quran/pages.json";

/**
 * خريطة الصفحات: رقم الصفحة → الآيات اللي عليها [سورة، آية].
 * بتستخدمها شاشة المصحف عشان تفتح تفسير أي صفحة من غير ما تحتاج تحدد آية على الصورة.
 */
type PageMap = Record<string, number[][]>;

const MAP = PAGES as PageMap;

export type AyahRef = { surah: number; ayah: number };

export function ayahsOnPage(page: number): AyahRef[] {
  const raw = MAP[String(Math.min(604, Math.max(1, Math.round(page))))] ?? [];
  return raw.map((pair) => ({ surah: pair[0], ayah: pair[1] }));
}
