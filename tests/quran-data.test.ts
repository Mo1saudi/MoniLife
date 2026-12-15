import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ayahsFromSurahFile } from "../lib/quran-surah-file";

const SURAH_DIR = join(process.cwd(), "assets", "quran", "surahs");
const INDEX = JSON.parse(readFileSync(join(process.cwd(), "assets", "quran", "index.json"), "utf8")) as Array<{ id: number; ayahCount: number }>;

const readSurah = (id: number) => JSON.parse(readFileSync(join(SURAH_DIR, `${String(id).padStart(3, "0")}.json`), "utf8"));

describe("quran surah files", () => {
  it("opens a real surah file into its ayah array", () => {
    const ayahs = ayahsFromSurahFile(readSurah(1));
    expect(Array.isArray(ayahs)).toBe(true);
    expect(ayahs.length).toBe(7);
    expect(ayahs[0].t).toContain("بِسۡمِ");
  });

  it("every surah opens with its full ayah count", () => {
    for (const surah of INDEX) {
      const ayahs = ayahsFromSurahFile(readSurah(surah.id));
      expect(Array.isArray(ayahs), `surah ${surah.id}`).toBe(true);
      expect(ayahs.length, `surah ${surah.id}`).toBe(surah.ayahCount);
      expect(typeof ayahs[0]?.t, `surah ${surah.id}`).toBe("string");
    }
  });

  it("returns an empty list instead of throwing for a malformed file", () => {
    expect(ayahsFromSurahFile({ id: 1 })).toEqual([]);
    expect(ayahsFromSurahFile(null)).toEqual([]);
  });
});
