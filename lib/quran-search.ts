import type { QuranAyah } from "@/lib/quran-types";
import { QURAN_INDEX, surahAyahs } from "@/lib/quran-data";

/**
 * بحث في نص المصحف: بنشيل التشكيل والهمزات والألفات المختلفة قبل المقارنة، عشان
 * «الصلوة» تلاقي «الصلاة» و«ايمان» تلاقي «إِيمَٰن». البحث محلي بالكامل — مفيش أي إرسال.
 */
const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u08D3-\u08E1\u0640]/g;

export function normalizeArabic(text: string): string {
  return text
    // الألف الخنجرية (ٰ) حرف علة مش تشكيل: «عَٰلَمِين» لازم تبقى «عالمين» مش «علمين».
    .replace(/\u0670/g, "\u0627")
    .replace(DIACRITICS, "")
    .replace(/[\u0622\u0623\u0625\u0671\u0672\u0673]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0624/g, "\u0648")
    .replace(/\u0626/g, "\u064A")
    .replace(/\s+/g, " ")
    .trim();
}

export type QuranMatch = {
  surahId: number;
  surahName: string;
  ayahNumber: number;
  text: string;
};

export type QuranSearchResult = {
  query: string;
  matches: QuranMatch[];
  truncated: boolean;
};

export function searchQuran(query: string, limit = 30): QuranSearchResult {
  const needle = normalizeArabic(query);
  if (needle.length < 2) return { query, matches: [], truncated: false };

  const matches: QuranMatch[] = [];
  for (const meta of QURAN_INDEX) {
    const ayahs: QuranAyah[] = surahAyahs(meta.id);
    for (const ayah of ayahs) {
      if (!normalizeArabic(ayah.t).includes(needle)) continue;
      matches.push({ surahId: meta.id, surahName: meta.name, ayahNumber: Number(ayah.n) || 0, text: ayah.t });
      if (matches.length >= limit) return { query, matches, truncated: true };
    }
  }
  return { query, matches, truncated: false };
}
