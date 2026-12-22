/**
 * كارت «جلسة تعافي فوري»: بيفتح لما تكون فيه مهمة أو عادة فاتت.
 * المشكلة اللي كان فيها: أي ضغطة على «إعادة ضبط بمرونة» أو «سأعود إليها لاحقًا»
 * كانت بتقفل الكارت لحظة، وبعدها نفس المهمة لسه «فايتة»، فالشرط بيرجع يفتحه على طول.
 * الحل: بنسجّل إن العنصر ده اتعالج (بأي من الزرارين)، والكارت ميرجعش لنفس العنصر
 * غير لو اتأجل بعد كده واتقطع تاني.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "omni-life:recovery-handled:v1";

export type RecoveryHandledMap = Record<string, string>;

export async function loadRecoveryHandled(): Promise<RecoveryHandledMap> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: RecoveryHandledMap = {};
    for (const [id, at] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof at === "string" && !Number.isNaN(new Date(at).getTime())) out[id] = at;
    }
    return out;
  } catch {
    return {};
  }
}

export async function saveRecoveryHandled(map: RecoveryHandledMap): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // لو التخزين فشل، الكارت هيتصرف كأنه لسه ما اتعالجش — مش هنكسر الشاشة عشان كده.
  }
}

/**
 * هل نتجاهل العنصر ده؟
 * بنتجاهله لو اتعالج بعد آخر مرة اتجدول فيها (يعني مفيش جدولة جديدة بعده).
 * لو المستخدم جدوله من جديد بعد المعالجة، يبقى ده «قطع جديد» والكارت يرجع.
 */
export function isRecoveryHandled(map: RecoveryHandledMap, id: string, scheduledAt?: string): boolean {
  const handledAt = map[id];
  if (!handledAt) return false;
  const handled = new Date(handledAt).getTime();
  if (Number.isNaN(handled)) return false;
  if (!scheduledAt) return true;
  const scheduled = new Date(scheduledAt).getTime();
  if (Number.isNaN(scheduled)) return true;
  return handled >= scheduled;
}
