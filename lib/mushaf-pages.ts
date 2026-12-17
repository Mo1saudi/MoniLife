import * as FileSystem from "expo-file-system/legacy";

/**
 * صفحات مصحف المدينة كصور، بتتحمّل عند أول قراءة وبتتخزن على الجهاز.
 *
 * الصور مش مضمّنة في الـAPK (٦٠٤ صفحة بحجم ~١٣٠ ميجا)، فالتحميل بيحصل صفحة صفحة:
 * الصفحة اللي بيفتحها + شوية صفحات حوالينها، والباقي لما يحتاجه. اللي اتخزن بيفضل
 * شغال أوفلاين، والتحميل بيكمّل من حيث وقف لأنه بيتأكد من وجود كل ملف قبل ما ينزّله.
 */
import { MUSHAF_PAGE_COUNT, mushafPageUrl } from "@/lib/mushaf-pages-meta";

export { AVERAGE_PAGE_BYTES, MUSHAF_PAGE_COUNT, mushafPageUrl } from "@/lib/mushaf-pages-meta";

const ROOT = `${FileSystem.documentDirectory ?? ""}mushaf-pages/`;
function pagePath(page: number) {
  return `${ROOT}${String(page).padStart(3, "0")}.webp`;
}

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(ROOT);
  if (!info.exists) await FileSystem.makeDirectoryAsync(ROOT, { intermediates: true });
}

/** المسار المحلي لو الصفحة متخزنة، من غير أي شبكة. */
export async function cachedPageUri(page: number): Promise<string | null> {
  try {
    const info = await FileSystem.getInfoAsync(pagePath(page));
    return info.exists ? info.uri : null;
  } catch {
    return null;
  }
}

/**
 * يرجّع مسار الصفحة، وينزّلها لو مش موجودة. التحميل بيتكتب في ملف مؤقت الأول ثم
 * بيتنقل، فلو النت قطع في النص مفيش صفحة ناقصة بتتحسب كأنها كاملة.
 */
export async function ensurePage(page: number, attempts = 3): Promise<string> {
  const target = pagePath(page);
  const cached = await cachedPageUri(page);
  if (cached) return cached;
  await ensureDir();
  const temp = `${target}.part`;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await FileSystem.deleteAsync(temp, { idempotent: true });
      const result = await FileSystem.downloadAsync(mushafPageUrl(page), temp);
      if (result.status !== 200) throw new Error(`page ${page}: HTTP ${result.status}`);
      const info = await FileSystem.getInfoAsync(temp);
      if (!info.exists || (info.size ?? 0) < 5_000) throw new Error(`page ${page}: empty download`);
      await FileSystem.moveAsync({ from: temp, to: target });
      return target;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  await FileSystem.deleteAsync(temp, { idempotent: true }).catch(() => undefined);
  throw lastError instanceof Error ? lastError : new Error(`page ${page} failed`);
}

/** يجهّز الصفحات حوالين اللي بيقرأه بهدوء، وأي فشل هنا مش مهم. */
export async function prefetchAround(page: number, radius = 2) {
  const targets: number[] = [];
  for (let offset = 1; offset <= radius; offset += 1) {
    if (page + offset <= MUSHAF_PAGE_COUNT) targets.push(page + offset);
    if (page - offset >= 1) targets.push(page - offset);
  }
  for (const target of targets) {
    try {
      await ensurePage(target, 1);
    } catch {
      return;
    }
  }
}

export async function cachedPageCount(): Promise<number> {
  try {
    const files = await FileSystem.readDirectoryAsync(ROOT);
    return files.filter((name) => name.endsWith(".webp")).length;
  } catch {
    return 0;
  }
}

/** ينزّل المصحف كله. بيرجع عدد الصفحات اللي اتخزنت، وبيوقف بأمان لو المستخدم طلب. */
export async function downloadAllPages(
  onProgress: (done: number, total: number) => void,
  shouldStop: () => boolean,
): Promise<number> {
  await ensureDir();
  let done = 0;
  for (let page = 1; page <= MUSHAF_PAGE_COUNT; page += 1) {
    if (shouldStop()) break;
    try {
      await ensurePage(page, 2);
    } catch {
      // صفحة فشلت مش بتوقف الباقي؛ المستخدم يقدر يعيد المحاولة.
    }
    done += 1;
    onProgress(done, MUSHAF_PAGE_COUNT);
  }
  return cachedPageCount();
}

/** يمسح الصور المتخزنة كلها. */
export async function clearCachedPages() {
  await FileSystem.deleteAsync(ROOT, { idempotent: true }).catch(() => undefined);
}
