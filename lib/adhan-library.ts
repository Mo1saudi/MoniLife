import type { AdhanRights, AdhanSoundEntry, AdhanVariant } from "@/lib/adhan-types";

export type { AdhanRights, AdhanSoundEntry, AdhanVariant };

/**
 * مكتبة الأذان — كل الأصوات مضمّنة جوّه التطبيق (assets/audio/adhan).
 *
 * مفيش أي تنزيل ولا اعتماد على سيرفر: الاختيار بيشتغل أوفلاين من أول لحظة.
 * الملفات AAC مونو 64k، والنسخة المختصرة مقطوعة من نفس التسجيل عند أول وقفة
 * طبيعية بعد «الله أكبر الله أكبر».
 */

type CatalogEntry = {
  id: string;
  name: string;
  full: number;
  short: number;
  sizeBytes: number;
  shortSizeBytes: number;
  rights: AdhanRights;
  author: string;
  license: string;
  sourceUrl: string;
};

export const ADHAN_CATALOG: ReadonlyArray<CatalogEntry> = [
  {
    id: "makkah",
    name: "تسجيل من الحرم المكي",
    full: require("@/assets/audio/adhan/makkah.m4a"),
    short: require("@/assets/audio/adhan/makkah-short.m4a"),
    sizeBytes: 1623341,
    shortSizeBytes: 249339,
    rights: "licensed",
    author: "Seyfula Islam",
    license: "CC BY 3.0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Adhan,_Great_Mosque_of_Mecca_-_Jan_21,_2013.webm",
  },
  {
    id: "madinah",
    name: "تسجيل من المسجد النبوي",
    full: require("@/assets/audio/adhan/adhan-by3-madinah.m4a"),
    short: require("@/assets/audio/adhan/adhan-by3-madinah-short.m4a"),
    sizeBytes: 1535583,
    shortSizeBytes: 168465,
    rights: "licensed",
    author: "ejaz215",
    license: "CC BY 3.0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg",
  },
  {
    id: "adhan-1",
    name: "أذان — تسجيل ١",
    full: require("@/assets/audio/adhan/adhan-cc0-1.m4a"),
    short: require("@/assets/audio/adhan/adhan-cc0-1-short.m4a"),
    sizeBytes: 347283,
    shortSizeBytes: 104926,
    rights: "licensed",
    author: "",
    license: "CC0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg",
  },
  {
    id: "adhan-2",
    name: "أذان — تسجيل ٢",
    full: require("@/assets/audio/adhan/adhan-cc0-2.m4a"),
    short: require("@/assets/audio/adhan/adhan-cc0-2-short.m4a"),
    sizeBytes: 1267426,
    shortSizeBytes: 149126,
    rights: "licensed",
    author: "Aaqib Azeez",
    license: "CC0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3",
  },
  {
    id: "adhan-3",
    name: "أذان — تسجيل ٣",
    full: require("@/assets/audio/adhan/adhan-cc0-3.m4a"),
    short: require("@/assets/audio/adhan/adhan-cc0-3-short.m4a"),
    sizeBytes: 711679,
    shortSizeBytes: 95455,
    rights: "licensed",
    author: "",
    license: "CC0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Adhan.ogg",
  },
];

export const DEFAULT_ADHAN_ID = "makkah";

export function adhanEntry(id: string | null | undefined): CatalogEntry {
  return ADHAN_CATALOG.find((item) => item.id === id) ?? ADHAN_CATALOG[0];
}

/** الملف الصوتي المطلوب تشغيله، كامل أو مختصر. */
export function adhanAsset(id: string | null | undefined, variant: AdhanVariant): number {
  const entry = adhanEntry(id);
  return variant === "short" ? entry.short : entry.full;
}

export function formatSize(bytes: number) {
  if (!bytes) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}
