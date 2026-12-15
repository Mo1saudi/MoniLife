import type { QuranAyah } from "@/lib/quran-types";

/** ملف السورة في assets/quran/surahs شكله {id, name, ayahs:[{n,t}]} — الآيات جوّه حقل ayahs مش الملف نفسه. */
export type QuranSurahFile = { id: number; name: string; ayahs: QuranAyah[] };

export function ayahsFromSurahFile(file: unknown): QuranAyah[] {
  const ayahs = (file as QuranSurahFile | null | undefined)?.ayahs;
  return Array.isArray(ayahs) ? ayahs : [];
}
