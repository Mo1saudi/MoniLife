import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * النسخة الاحتياطية التلقائية: نسخة كل أسبوع على حساب المستخدم على سيرفر التطبيق.
 *
 * التخزين هو نفسه اللي التطبيق شغال عليه أصلًا (حساب المستخدم على السيرفر) — مفيش خدمة جديدة
 * ولا كارت ولا اشتراك. الملف ده مسؤول عن «إمتى ناخد نسخة» بس، عشان يتختبر من غير شبكة.
 */
export const BACKUP_INTERVAL_DAYS = 7;

const LAST_BACKUP_KEY = (scope: string) => `omniLifeLastBackupAt:${scope}`;

/** نسخة جديدة لما يعدّي أسبوع، أو لما ميكونش فيه نسخة أصلًا. */
export function shouldRunWeeklyBackup(lastBackupAt: string | null, now = new Date(), intervalDays = BACKUP_INTERVAL_DAYS): boolean {
  if (!lastBackupAt) return true;
  const last = new Date(lastBackupAt).getTime();
  if (!Number.isFinite(last)) return true;
  return now.getTime() - last >= intervalDays * 86_400_000;
}

export async function readLastBackupAt(scope: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(LAST_BACKUP_KEY(scope));
  } catch {
    return null;
  }
}

export async function markBackupTaken(scope: string, at = new Date()): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_BACKUP_KEY(scope), at.toISOString());
  } catch {
    // التخزين المحلي رفض: النسخة نفسها اترفعت، والمحاولة الجاية هتشوف إن الأسبوع عدّى.
  }
}
