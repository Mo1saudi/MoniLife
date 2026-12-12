/**
 * Turns an Egyptian-Arabic spoken phrase into a cash expense.
 * Used by the dashboard mic button: "دفعت ١٥٠ جنيه بنزين" becomes 150 EGP / transport.
 */
export type VoiceExpenseDraft = { amount: number; category: string };

const CATEGORY_KEYWORDS: Array<{ category: { ar: string; en: string }; words: string[] }> = [
  { category: { ar: "مواصلات", en: "Transport" }, words: ["بنزين", "وقود", "تاكسي", "أوبر", "اوبر", "مترو", "أتوبيس", "اتوبيس", "سولار", "كاريو"] },
  { category: { ar: "طعام", en: "Food" }, words: ["أكل", "اكل", "مطعم", "غدا", "غداء", "عشا", "عشاء", "فطار", "فطور", "ساندوتش", "شاورما", "كافيه", "قهوة", "قهوه"] },
  { category: { ar: "بقالة", en: "Groceries" }, words: ["سوبرماركت", "بقالة", "بقاله", "خضار", "فاكهة", "لحمة", "فراخ", "بضاعة"] },
  { category: { ar: "صحة", en: "Health" }, words: ["دوا", "دواء", "صيدلية", "دكتور", "عيادة", "تحليل", "أشعة"] },
  { category: { ar: "فواتير", en: "Bills" }, words: ["فاتورة", "كهربا", "كهرباء", "غاز", "نت", "إنترنت", "انترنت", "موبايل", "رصيد", "شحن"] },
  { category: { ar: "ملابس", en: "Clothes" }, words: ["هدوم", "ملابس", "جزمة", "حزام", "قميص"] },
  { category: { ar: "ترفيه", en: "Entertainment" }, words: ["سينما", "لعبة", "اشتراك", "نتفليكس", "خروجة"] },
];

const SPENDING_HINTS = ["دفعت", "صرفت", "اشتريت", "شراء", "مصروف", "حسبت", "خدت", "اتكلف", "اتكلفت", "بـ", "ب "];

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function toLatinDigits(text: string) {
  return text.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

function findAmount(text: string): number | null {
  const normalized = toLatinDigits(text).replace(/,/g, ".");
  const currencyMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|جنيها|جنية|ج\.?\s*م|egp|pounds?|pound)/i);
  if (currencyMatch) return Number(currencyMatch[1]);
  const bare = normalized.match(/\b(\d{2,7}(?:\.\d+)?)\b/);
  if (bare && SPENDING_HINTS.some((hint) => normalized.includes(hint))) return Number(bare[1]);
  return null;
}

export function parseVoiceExpense(transcript: string, isArabic = true): VoiceExpenseDraft | null {
  const text = transcript.trim().toLowerCase();
  if (!text) return null;
  const amount = findAmount(text);
  if (!amount || !Number.isFinite(amount) || amount <= 0) return null;
  const looksLikeSpending = SPENDING_HINTS.some((hint) => text.includes(hint)) || /جنيه|ج\.?\s*م|egp/i.test(text);
  if (!looksLikeSpending) return null;
  const matched = CATEGORY_KEYWORDS.find((entry) => entry.words.some((word) => text.includes(word)));
  return { amount, category: matched ? (isArabic ? matched.category.ar : matched.category.en) : isArabic ? "مصروف يومي" : "Daily expense" };
}
