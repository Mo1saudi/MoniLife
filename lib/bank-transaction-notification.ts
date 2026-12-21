import { formatMoney } from "./money-format";

/**
 * إشعار بعد كل عملية بنكية: التطبيق بيقول «اتسجلت، واتصنفت كذا»، وفيه زرار واحد
 * «غيّر التصنيف» بيفتح شاشة العمليات المسجلة تلقائيًا عشان المستخدم يعدّل في ثانية.
 *
 * الإشعار محلي بالكامل (مفيش سيرفر)، والاسم والمبلغ بييجوا من الرسالة اللي على الجهاز.
 */
export const OMNI_BANK_CATEGORY = "omni-bank-transaction";
export const OMNI_BANK_RECATEGORIZE_ACTION = "OMNI_BANK_RECATEGORIZE";
export const OMNI_BANK_SOURCE = "bank-transaction";

export type CapturedTransactionNotice = {
  id: string;
  merchant: string;
  amount: number;
  categoryLabel: string;
  isArabic: boolean;
};

export function buildCapturedTransactionNotice(input: CapturedTransactionNotice): { title: string; body: string } {
  const { merchant, amount, categoryLabel, isArabic } = input;
  const money = formatMoney(amount, isArabic);
  const name = merchant.trim();
  if (isArabic) {
    return {
      title: name ? `اتسجلت عملية · ${name}` : "اتسجلت عملية",
      body: `${money} — اتصنفت «${categoryLabel}». لو مش مظبوط، اضغط «غيّر التصنيف».`,
    };
  }
  return {
    title: name ? `Transaction recorded · ${name}` : "Transaction recorded",
    body: `${money} — sorted as “${categoryLabel}”. Tap “Change category” if that is wrong.`,
  };
}

/** مش بنستورد react-native فوق عشان الملف يفضل قابل للاختبار من غير بيئة موبايل. */
async function supported(): Promise<boolean> {
  try {
    const { Platform } = await import("react-native");
    return Platform.OS === "android" || Platform.OS === "ios";
  } catch {
    return false;
  }
}

export async function registerBankTransactionCategory(isArabic: boolean): Promise<boolean> {
  if (!(await supported())) return false;
  try {
    const Notifications = await import("expo-notifications");
    await Notifications.setNotificationCategoryAsync(OMNI_BANK_CATEGORY, [
      {
        identifier: OMNI_BANK_RECATEGORIZE_ACTION,
        buttonTitle: isArabic ? "غيّر التصنيف" : "Change category",
        // بيفتح التطبيق على شاشة العمليات المسجلة تلقائيًا، مش بيعمل حاجة في الخلفية.
        options: { opensAppToForeground: true as const },
      },
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function notifyCapturedTransaction(input: CapturedTransactionNotice): Promise<boolean> {
  if (!(await supported())) return false;
  try {
    const Notifications = await import("expo-notifications");
    const { title, body } = buildCapturedTransactionNotice(input);
    await registerBankTransactionCategory(input.isArabic);
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        categoryIdentifier: OMNI_BANK_CATEGORY,
        data: { source: OMNI_BANK_SOURCE, target: { kind: "finance", id: input.id } },
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}

/** بيرجّع الـid لو المستخدم داس «غيّر التصنيف» أو فتح الإشعار نفسه. */
export function parseBankTransactionResponse(response: {
  actionIdentifier?: string;
  notification?: { request?: { content?: { data?: unknown } } };
}): string | null {
  const data = response.notification?.request?.content?.data as
    | { source?: string; target?: { kind?: string; id?: string } }
    | undefined;
  if (data?.source !== OMNI_BANK_SOURCE) return null;
  const id = data?.target?.id;
  if (typeof id !== "string" || !id.trim()) return null;
  const action = response.actionIdentifier;
  if (action === OMNI_BANK_RECATEGORIZE_ACTION || action === "expo.modules.notifications.actions.DEFAULT") return id;
  return null;
}
