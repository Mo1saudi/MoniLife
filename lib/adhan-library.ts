import { BUNDLED_ADHAN_FILES } from "@/lib/adhan-bundled";
import type { AdhanRights, AdhanSoundEntry, AdhanVariant } from "@/lib/adhan-types";

export type { AdhanRights, AdhanSoundEntry, AdhanVariant };

/**
 * مكتبة الأذان — صوت واحد مضمّن (haram) والباقي بيتنزّل عند الطلب ويستقر على الجهاز.
 *
 * الملفات المنزّلة بتتخزّن في filesDir/adhan بنفس اسم الملف، وطبقة الأندرويد الـnative
 * بتقرا منها الأول قبل المضمّن، فالأذان بيشتغل والتطبيق مقفول ومن غير إنترنت.
 * كل صوت اتطبّع على -16 LUFS واتحوّل AAC 128k ستيريو، واتقصّ على ٣ دقايق كحد أقصى
 * (الأذان نفسه، من غير الدعاء اللي بعده)، والنسخة المختصرة أول ٣٥ ثانية بنفس التطبيع.
 */

type CatalogEntry = {
  id: string;
  name: string;
  /** الصوت الافتراضي المضمّن جوه التطبيق — بيشتغل من غير إنترنت ومن غير تنزيل. */
  bundled: boolean;
  full?: number;
  short?: number;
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
    bundled: false,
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
    bundled: true,
    full: BUNDLED_ADHAN_FILES.full,
    short: BUNDLED_ADHAN_FILES.short,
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
    bundled: false,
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
    bundled: false,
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
    bundled: false,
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
    bundled: false,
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
    bundled: false,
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
    bundled: false,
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
/** الملف المضمّن للصوت ده (لو مضمّن)، وإلا المضمّن الافتراضي. */
export function adhanAsset(id: string | null | undefined, variant: AdhanVariant): number {
  return adhanPlaybackSource(id, variant) as number;
}

export function formatSize(bytes: number) {
  if (!bytes) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

/** الصوت الافتراضي المضمّن: بيشتغل من غير إنترنت، وبيقوم مقام أي صوت لسه ما اتنزّلش. */
export const BUNDLED_ADHAN_ID = "haram";

/** مكان ملفات المكتبة اللي بتتنزّل عند الطلب (إصدار adhan-audio-v1 على ريبو التحديثات). */
export const ADHAN_AUDIO_BASE_URL = "https://github.com/Mo1saudi/omni-life-updates/releases/download/adhan-audio-v1";

export function adhanFileName(id: string, variant: AdhanVariant) {
  return `${id}${variant === "short" ? "-short" : ""}.m4a`;
}

export function adhanRemoteUrl(id: string, variant: AdhanVariant) {
  return `${ADHAN_AUDIO_BASE_URL}/${adhanFileName(id, variant)}`;
}

/** الصوت ده مضمّن ولا محتاج تنزيل. */
export function isBundledAdhan(id: string | null | undefined) {
  return adhanEntry(id).bundled;
}

/**
 * المصدر اللي بيتشغّل فعليًا: الملف المنزّل لو موجود، وإلا الملف المضمّن،
 * ولو الاتنين مش متاحين بيرجع للمضمّن الافتراضي عشان الصوت ما يبقاش ساكت.
 */
/**
 * في المعاينة: الصوت ده محتاج يتنزّل الأول؟
 * الصوت المضمّن بيتشغّل على طول؛ أي صوت تاني من غير ملف على الجهاز لازم ينزل،
 * وإلا المعاينة هتطلع بصوت الحرم المضمّن وتبقى كل الأسماء نفس الأذان.
 */
export function adhanNeedsDownload(id: string | null | undefined, localUri: string | null | undefined) {
  return !localUri && !isBundledAdhan(id);
}

export function adhanPlaybackSource(id: string | null | undefined, variant: AdhanVariant, localUri?: string | null) {
  if (localUri) return { uri: localUri };
  const entry = adhanEntry(id);
  const bundled = variant === "short" ? entry.short : entry.full;
  if (typeof bundled === "number") return bundled;
  const fallback = adhanEntry(BUNDLED_ADHAN_ID);
  return variant === "short" ? fallback.short ?? fallback.full! : fallback.full!;
}
