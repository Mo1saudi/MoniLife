/**
 * Shared normalisation for bank messages and bank notifications.
 *
 * One transaction can reach the app twice (an SMS and the bank's own notification), so both paths
 * produce the same canonical key and the UI records it once. The same pass cleans the merchant,
 * reads the card or wallet the money moved on, reads the balance, and separates the flows that are
 * not ordinary spending: transfers between the user's own accounts, refunds, fees and marketing.
 */
export type MoneyFlow = "purchase" | "own-transfer" | "refund" | "fee" | "atm" | "promo";

export type AccountRef = { last4: string | null; kind: "card" | "account" | "wallet" | null };

const DIGIT_MAP: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

export function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩۰-۹]/g, (digit) => DIGIT_MAP[digit] ?? digit)
    .replace(/٫/g, ".")
    .replace(/٬/g, "");
}

/** Card / account / wallet the transaction happened on, read from the masked digits banks print. */
export function extractAccountRef(text: string): AccountRef {
  const normalized = normalizeDigits(text);
  const patterns: Array<[RegExp, AccountRef["kind"]]> = [
    [/(?:card|بطاق(?:ة|تك)|كارت)\D{0,20}(\d{4})\b/i, "card"],
    [/(?:ending|ending with|تنتهي|ينتهي|آخر|اخر)\s*(?:بـ|ب|:)?\s*(\d{4})\b/i, "card"],
    [/(?:account|حساب)\D{0,20}(\d{4})\b/i, "account"],
    [/(?:wallet|محفظة)\D{0,20}(\d{4})\b/i, "wallet"],
    [/\*{2,}\s*(\d{4})\b/, "card"],
  ];
  for (const [pattern, kind] of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) return { last4: match[1], kind };
  }
  return { last4: null, kind: null };
}

/** The balance line, kept apart from the amount so it never becomes the transaction value. */
export function extractBalance(text: string): number | null {
  const normalized = normalizeDigits(text);
  const match = normalized.match(/(?:available balance|balance|رصيد(?:ك)?(?:\s*المتاح)?|الرصيد(?:\s*المتاح)?)\D{0,14}(\d{1,3}(?:[,\s]\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i);
  if (!match?.[1]) return null;
  const value = Number(match[1].replace(/[,\s]/g, ""));
  return Number.isFinite(value) && value >= 0 && value < 100_000_000 ? Math.round(value * 100) / 100 : null;
}

const PROMO = /(?:\d{1,2}\s*%|عرض|خصم\s*\d|لفترة محدودة|استمتع|احصل على|win|offer|discount|cashback offer|تخفيضات)/i;
const REAL_MOVEMENT = /(?:تم خصم|تم سحب|تم إيداع|تم تحويل|تم تنفيذ|تم إضافة|تم استلام|خصم من|مدين|دائن|purchase|withdrawal|deposit|debited|credited|paid|received|transfer(?:red)?)/i;

/** A marketing message names a percentage or an offer and never says the account was debited. */
export function isPromotionalMessage(text: string): boolean {
  return PROMO.test(text) && !REAL_MOVEMENT.test(text);
}

/** Transfers between the user's own accounts, refunds, fees and ATM cash are not plain spending. */
export function detectMoneyFlow(text: string): MoneyFlow {
  if (/(?:بين حساباتك|من حسابك إلى حسابك|لحسابك|between your accounts|own account|internal transfer)/i.test(text)) return "own-transfer";
  if (/(?:مرتجع|استرداد|إلغاء عملية|refund|reversal|reversed|returned)/i.test(text)) return "refund";
  if (/(?:رسوم|عمولة|مصاريف إدارية|\bfee\b|commission|charges)/i.test(text)) return "fee";
  if (/(?:\bATM\b|ماكينة|صراف|cash withdrawal|سحب نقدي)/i.test(text)) return "atm";
  return "purchase";
}

const NOISE = /\b(?:بتاريخ|يوم|الساعة|رقم العملية|رقم المرجع|المرجع|مرجع|عملية|رقم الكارت|كارت|بطاقة|حساب|رصيد|المتاح|ref|reference|auth|approval|transaction|card|account|balance|available|date|time|on|at)\b/gi;

/** Merchant cleanup: banks append the date, the reference and the balance to the merchant name. */
export function cleanMerchantName(raw: string | undefined): string {
  let text = (raw ?? "")
    .replace(/[\u200e\u200f\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  const cut = text.search(/\s(?:بتاريخ|يوم|الساعة|رقم|المرجع|مرجع|رصيد|المتاح|تاريخ|dated|date|ref|balance|available|auth)|\s\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\s\d{1,2}:\d{2}/i);
  if (cut > 1) text = text.slice(0, cut);
  text = text
    .replace(NOISE, " ")
    .replace(/[*•·|]+/g, " ")
    .replace(/[\s,;:،؛.\-–—]+$/g, "")
    .replace(/^[\s,;:،؛.\-–—]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!/[\p{L}]{2,}/u.test(text)) return "";
  if (/^\d+([.,]\d+)?$/.test(text)) return "";
  if (/^[\x20-\x7E]+$/.test(text)) {
    text = text
      .toLowerCase()
      .split(" ")
      .map((word) => (word.length > 2 ? word[0].toUpperCase() + word.slice(1) : word.toUpperCase()))
      .join(" ");
  }
  return text.slice(0, 48).trim();
}

/**
 * The key both the SMS and the notification paths produce for the same movement. The timestamp is
 * bucketed to ten minutes because the two sources rarely share the exact second.
 */
export function canonicalTransactionKey(input: { amount: number | null; last4?: string | null; merchant?: string; direction?: string | null }): string {
  const amount = input.amount === null ? "na" : Math.round(input.amount * 100);
  const merchant = (input.merchant ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 24);
  const tail = (input.last4 ?? "").slice(-4);
  return `txn-${amount}-${tail}-${merchant}-${input.direction ?? "na"}`;
}

/**
 * Two entries describe the same movement when they share the canonical key and sit close in time.
 * The SMS and the bank notification rarely share the exact second, so the window is generous.
 */
export function isSameTransaction(a: { fingerprint: string; occurredAt: string | number }, b: { fingerprint: string; occurredAt: string | number }, windowMinutes = 20): boolean {
  if (a.fingerprint !== b.fingerprint) return false;
  const left = typeof a.occurredAt === "number" ? a.occurredAt : Date.parse(a.occurredAt);
  const right = typeof b.occurredAt === "number" ? b.occurredAt : Date.parse(b.occurredAt);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return true;
  return Math.abs(left - right) <= windowMinutes * 60_000;
}
