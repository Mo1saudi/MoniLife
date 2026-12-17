/**
 * ثوابت صفحات مصحف المدينة ومسار الصورة. من غير أي كود تشغيل، عشان الاختبارات تقدر
 * تقراه من غير ملفات الجهاز.
 */
export const MUSHAF_PAGE_COUNT = 604;

const BASE = "https://cdn.jsdelivr.net/gh/ismaeltag-ui/mushaf-tajweed-webp@main/images";

/** ~٢٢٠ كيلوبايت متوسط للصفحة، الرقم للتقدير اللي بيتعرض للمستخدم. */
export const AVERAGE_PAGE_BYTES = 220 * 1024;

export function mushafPageUrl(page: number) {
  const safe = Math.min(MUSHAF_PAGE_COUNT, Math.max(1, Math.round(page)));
  return `${BASE}/${String(safe).padStart(3, "0")}.webp`;
}
