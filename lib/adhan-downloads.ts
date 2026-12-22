import * as FileSystem from "expo-file-system/legacy";

import { adhanFileName, adhanRemoteUrl, isBundledAdhan } from "@/lib/adhan-library";
import type { AdhanVariant } from "@/lib/adhan-types";

/**
 * أصوات الأذان مش جوه الـAPK (ما عدا الصوت الافتراضي). الملف بيتنزّل مرة واحدة،
 * بيتخزّن في مجلد التطبيق الداخلي، والأذان اللي بيطلع والتطبيق مقفول بيقراه من نفس المسار ده.
 */
export const ADHAN_DIR = `${FileSystem.documentDirectory ?? ""}adhan/`;

export function adhanLocalUri(id: string, variant: AdhanVariant) {
  return `${ADHAN_DIR}${adhanFileName(id, variant)}`;
}

export async function isAdhanDownloaded(id: string, variant: AdhanVariant) {
  if (isBundledAdhan(id)) return true;
  try {
    const info = await FileSystem.getInfoAsync(adhanLocalUri(id, variant));
    return Boolean(info.exists && !info.isDirectory && (info.size ?? 0) > 0);
  } catch {
    return false;
  }
}

export type AdhanDownload = { promise: Promise<boolean>; cancel: () => void };

/**
 * تنزيل صوت واحد مع نسبة تقدّم وإمكانية إلغاء. الملف بينزل على مسار مؤقت
 * وبيتنقل لمكانه بعد ما يكتمل، فملف ناقص مايتقراش أبدًا كأنه أذان كامل.
 */
export function downloadAdhan(id: string, variant: AdhanVariant, onProgress?: (ratio: number) => void): AdhanDownload {
  const target = adhanLocalUri(id, variant);
  const temp = `${target}.part`;
  let cancelled = false;
  let resumable: FileSystem.DownloadResumable | null = null;

  const promise = (async () => {
    try {
      await FileSystem.makeDirectoryAsync(ADHAN_DIR, { intermediates: true }).catch(() => undefined);
      resumable = FileSystem.createDownloadResumable(
        adhanRemoteUrl(id, variant),
        temp,
        {},
        (snapshot) => {
          const total = snapshot.totalBytesExpectedToWrite || 0;
          if (total > 0) onProgress?.(Math.min(1, snapshot.totalBytesWritten / total));
        },
      );
      const result = await resumable.downloadAsync();
      if (cancelled || !result?.uri) {
        await FileSystem.deleteAsync(temp, { idempotent: true }).catch(() => undefined);
        return false;
      }
      const info = await FileSystem.getInfoAsync(temp);
      if (!info.exists || (info.size ?? 0) <= 0) {
        await FileSystem.deleteAsync(temp, { idempotent: true }).catch(() => undefined);
        return false;
      }
      await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined);
      await FileSystem.moveAsync({ from: temp, to: target });
      onProgress?.(1);
      return true;
    } catch {
      await FileSystem.deleteAsync(temp, { idempotent: true }).catch(() => undefined);
      return false;
    }
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      try {
        void resumable?.pauseAsync();
      } catch {
        // مش شغال أصلًا
      }
    },
  };
}

export async function deleteAdhan(id: string, variant: AdhanVariant) {
  if (isBundledAdhan(id)) return;
  await FileSystem.deleteAsync(adhanLocalUri(id, variant), { idempotent: true }).catch(() => undefined);
}

/** مسار الملف المحلي لو موجود، وإلا null (ساعتها بيتشغّل الصوت المضمّن). */
export async function adhanLocalSource(id: string, variant: AdhanVariant) {
  return (await isAdhanDownloaded(id, variant)) && !isBundledAdhan(id) ? adhanLocalUri(id, variant) : null;
}
