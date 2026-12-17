import type { AdhanRights, AdhanSoundEntry, AdhanVariant } from "@/lib/adhan-types";

export type { AdhanRights, AdhanSoundEntry, AdhanVariant };

/**
 * مكتبة الأذان — كل الأصوات مضمّنة جوّه التطبيق (assets/audio/adhan).
 *
 * مفيش أي تنزيل ولا اعتماد على سيرفر: الاختيار بيشتغل أوفلاين من أول لحظة.
 * كل صوت اتطبّع على -16 LUFS واتحوّل AAC 128k ستيريو، واتقصّ على ٣ دقايق كحد أقصى
 * (الأذان نفسه، من غير الدعاء اللي بعده)، والنسخة المختصرة أول ٣٥ ثانية بنفس التطبيع.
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
  /** الرابط بيفتح الملف نفسه مش مجموعة، والعنوان ده اللي بيتكتب في الكارت. */
  sourceUrl: string;
  sourceLabel: string;
};

export const ADHAN_CATALOG: ReadonlyArray<CatalogEntry> = [
  {
    id: "haram-fajr",
    name: "أذان الحرم المكي — الفجر",
    full: require("@/assets/audio/adhan/haram-fajr.m4a"),
    short: require("@/assets/audio/adhan/haram-fajr-short.m4a"),
    sizeBytes: 2879929,
    shortSizeBytes: 268148,
    rights: "user-approved",
    author: "الحرم المكي، مكة",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/AdzanDariMasjidAlHaramMakkah/Adzan%20Subuh%20%28Fajr%29%20Dari%20Masjid%20Al-Haram%2C%20Makkah.mp3",
    sourceLabel: "أرشيف — أذان الفجر من الحرم المكي",
  },
  {
    id: "haram",
    name: "أذان الحرم المكي — غير الفجر",
    full: require("@/assets/audio/adhan/haram.m4a"),
    short: require("@/assets/audio/adhan/haram-short.m4a"),
    sizeBytes: 2923940,
    shortSizeBytes: 289212,
    rights: "user-approved",
    author: "الحرم المكي، مكة",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/AzanAlHaram/AzanAlHaram.mp3",
    sourceLabel: "أرشيف — أذان الحرم المكي",
  },
  {
    id: "madinah",
    name: "أذان المسجد النبوي",
    full: require("@/assets/audio/adhan/madinah.m4a"),
    short: require("@/assets/audio/adhan/madinah-short.m4a"),
    sizeBytes: 2931875,
    shortSizeBytes: 289686,
    rights: "user-approved",
    author: "المسجد النبوي، المدينة",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/adhan_202303/alharam-almudnaa.mp3",
    sourceLabel: "أرشيف — أذان المسجد النبوي",
  },
  {
    id: "alafasy",
    name: "أذان مشاري العفاسي",
    full: require("@/assets/audio/adhan/alafasy.m4a"),
    short: require("@/assets/audio/adhan/alafasy-short.m4a"),
    sizeBytes: 2642346,
    shortSizeBytes: 288633,
    rights: "user-approved",
    author: "مشاري راشد العفاسي",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/adhan_202303/musharaa-bin%20rashid-aleafasaa.mp3",
    sourceLabel: "أرشيف — تلاوة أذان مشاري العفاسي",
  },
  {
    id: "hejaz-fajr",
    name: "أذان الحجاز — الفجر",
    full: require("@/assets/audio/adhan/hejaz-fajr.m4a"),
    short: require("@/assets/audio/adhan/hejaz-fajr-short.m4a"),
    sizeBytes: 2937948,
    shortSizeBytes: 288967,
    rights: "user-approved",
    author: "تسجيل حجازي 2010",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/Adhans/Al-fajerHejaz2010.mp3",
    sourceLabel: "أرشيف — أذان فجر حجازي 2010",
  },
  {
    id: "tablawi",
    name: "أذان الشيخ محمد الطبلاوي",
    full: require("@/assets/audio/adhan/tablawi.m4a"),
    short: require("@/assets/audio/adhan/tablawi-short.m4a"),
    sizeBytes: 2916849,
    shortSizeBytes: 288683,
    rights: "user-approved",
    author: "الشيخ محمد الطبلاوي",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/adhan_202303/mahmud-muhamad-altablawi.mp3",
    sourceLabel: "أرشيف — أذان الشيخ محمد الطبلاوي",
  },
  {
    id: "aljazair",
    name: "أذان الجزائر — الفجر",
    full: require("@/assets/audio/adhan/aljazair.m4a"),
    short: require("@/assets/audio/adhan/aljazair-short.m4a"),
    sizeBytes: 2901086,
    shortSizeBytes: 273806,
    rights: "user-approved",
    author: "رياض الجزائري",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/Adhans/Riad-Djazairi-fajr.mp3",
    sourceLabel: "أرشيف — أذان رياض الجزائري",
  },
  {
    id: "haddad",
    name: "أذان الشيخ أحمد الحداد",
    full: require("@/assets/audio/adhan/haddad.m4a"),
    short: require("@/assets/audio/adhan/haddad-short.m4a"),
    sizeBytes: 2511150,
    shortSizeBytes: 289523,
    rights: "user-approved",
    author: "الشيخ أحمد الحداد",
    license: "ترخيص غير واضح — بموافقة المطور",
    sourceUrl: "https://archive.org/details/adhan_202303/ahmad-alhadaad.mp3",
    sourceLabel: "أرشيف — أذان الشيخ أحمد الحداد",
  },
];

export const DEFAULT_ADHAN_ID = "haram-fajr";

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
