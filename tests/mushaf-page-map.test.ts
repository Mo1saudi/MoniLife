import { describe, expect, it } from "vitest";

import { ayahsOnPage } from "@/lib/mushaf-page-map";

describe("mushaf page map", () => {
  it("starts on al-Fatiha and ends on the last three surahs", () => {
    expect(ayahsOnPage(1)).toEqual([
      { surah: 1, ayah: 1 },
      { surah: 1, ayah: 2 },
      { surah: 1, ayah: 3 },
      { surah: 1, ayah: 4 },
      { surah: 1, ayah: 5 },
      { surah: 1, ayah: 6 },
      { surah: 1, ayah: 7 },
    ]);
    const last = ayahsOnPage(604);
    expect(last[0]).toEqual({ surah: 112, ayah: 1 });
    expect(last.some((ref) => ref.surah === 114)).toBe(true);
  });

  it("clamps out-of-range pages", () => {
    expect(ayahsOnPage(0)[0]).toEqual({ surah: 1, ayah: 1 });
    expect(ayahsOnPage(9999)[0]).toEqual({ surah: 112, ayah: 1 });
  });
});
