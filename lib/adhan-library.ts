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
  {
    id: "haram-fajr",
    name: "أذان الحرم المكي — الفجر",
    full: require("@/assets/audio/adhan/haram-fajr.m4a"),
    short: require("@/assets/audio/adhan/haram-fajr-short.m4a"),
    sizeBytes: 1987582,
    shortSizeBytes: 289329,
    rights: "user-approved",
    author: "Haram Makkah (archive.org)",
    license: "غير مرخّص — المصدر مذكور",
    sourceUrl: "https://archive.org/details/AdhanAlharamAlmakki",
  },
  {
    id: "haram-maghrib",
    name: "أذان الحرم المكي — المغرب",
    full: require("@/assets/audio/adhan/haram-maghrib.m4a"),
    short: require("@/assets/audio/adhan/haram-maghrib-short.m4a"),
    sizeBytes: 1577600,
    shortSizeBytes: 288942,
    rights: "user-approved",
    author: "Haram Makkah (archive.org)",
    license: "غير مرخّص — المصدر مذكور",
    sourceUrl: "https://archive.org/details/AlharamAlmakki_20150622_1657",
  },
  {
    id: "madinah-fajr",
    name: "أذان المسجد النبوي — الفجر",
    full: require("@/assets/audio/adhan/madinah-fajr.m4a"),
    short: require("@/assets/audio/adhan/madinah-fajr-short.m4a"),
    sizeBytes: 2474238,
    shortSizeBytes: 290934,
    rights: "user-approved",
    author: "Madeenah Fajr (archive.org)",
    license: "غير مرخّص — المصدر مذكور",
    sourceUrl: "https://archive.org/details/November52013MadeenahFajr",
  },
  {
    id: "hassan2",
    name: "أذان مسجد الحسن الثاني",
    full: require("@/assets/audio/adhan/hassan2.m4a"),
    short: require("@/assets/audio/adhan/hassan2-short.m4a"),
    sizeBytes: 1445665,
    shortSizeBytes: 288969,
    rights: "licensed",
    author: "Wikimedia Commons",
    license: "CC BY-SA",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Llamada_a_oraci%C3%B3n_Mezquita_Hassan_II.wav",
  },
  {
    id: "sabah",
    name: "أذان الشيخ صباح فخري",
    full: require("@/assets/audio/adhan/sabah.m4a"),
    short: require("@/assets/audio/adhan/sabah-short.m4a"),
    sizeBytes: 1304226,
    shortSizeBytes: 290643,
    rights: "licensed",
    author: "Wikimedia Commons",
    license: "CC BY-SA",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Call_to_prayer_by_Sabah_Fakhry.mp3",
  },
  {
    id: "azan",
    name: "أذان — تسجيل ٤",
    full: require("@/assets/audio/adhan/azan.m4a"),
    short: require("@/assets/audio/adhan/azan-short.m4a"),
    sizeBytes: 1517985,
    shortSizeBytes: 290787,
    rights: "licensed",
    author: "Wikimedia Commons",
    license: "CC BY-SA",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Azan.ogg",
  },
  {
    id: "adhanwiki",
    name: "أذان — تسجيل ٥",
    full: require("@/assets/audio/adhan/adhanwiki.m4a"),
    short: require("@/assets/audio/adhan/adhanwiki-short.m4a"),
    sizeBytes: 223307,
    shortSizeBytes: 223307,
    rights: "licensed",
    author: "Wikimedia Commons",
    license: "CC BY-SA",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Adhan_wiki.oga",
  },
  {
    id: "islamic-call",
    name: "أذان — تسجيل ٦",
    full: require("@/assets/audio/adhan/islamic-call.m4a"),
    short: require("@/assets/audio/adhan/islamic-call-short.m4a"),
    sizeBytes: 1750359,
    shortSizeBytes: 290210,
    rights: "licensed",
    author: "Wikimedia Commons",
    license: "CC BY-SA",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Islamic_call_to_worship.oga",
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
