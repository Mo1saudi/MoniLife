import { classifyBankSmsTransaction, getBankSmsCategoryLabel, type BankSmsCategory } from "./bank-sms-parser";
import { resolveOccurredAt } from "./bank-message-date";
import { canonicalTransactionKey, cleanMerchantName, detectMoneyFlow, extractAccountRef, extractBalance, isPromotionalMessage, type MoneyFlow } from "./bank-transaction-normalizer";
import { isBankApp, matchBankTemplate } from "./bank-sms-templates";

/**
 * Turns one bank/wallet notification into a financial draft.
 *
 * The parser never guesses silently: when the amount or the direction is not clear it returns
 * `confidence: "needs_confirmation"` so the UI can ask the user instead of recording a wrong number.
 */
export type BankNotificationInput = { package?: string; app?: string; title?: string; body?: string; date?: number | string };

export type BankNotificationDraft = {
  fingerprint: string;
  amount: number | null;
  direction: "expense" | "income" | null;
  merchant: string;
  category: BankSmsCategory;
  occurredAt: string;
  source: "notification";
  confidence: "confident" | "needs_confirmation";
  appLabel: string;
  rawText: string;
  bank: string | null;
  accountLast4: string | null;
  accountKind: "card" | "account" | "wallet" | null;
  balance: number | null;
  flow: MoneyFlow;
};

const EXPENSE_MARKERS = /(?:خصم|مدين|مشتريات|شراء|سحب|دفع|مدفوع|مسحوب|تم تحويل|تحويل صادر|حوالة صادرة|purchase|withdrawal|withdraw|debit|paid|payment|cash out|pos|atm)/i;
const INCOME_MARKERS = /(?:إيداع|ايداع|دائن|تحويل وارد|حوالة واردة|راتب|استلام|استلمت|استلم|وصلني|تم إضافة|أضيف|credit|deposit|salary|received|cash in|incoming)/i;
const BANKISH = /(?:بنك|مصرف|محفظة|فيزا|كارت|حساب|رصيد|معاملة|عملية|مبلغ|جنيه|ج\.?\s*م|egp|le\b|bank|wallet|card|account|balance|transaction|amount)/i;

function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/٫/g, ".")
    .replace(/٬/g, "")
    .replace(/(\d)[,\u00A0\u202F](\d{3})(?!\d)/g, "$1$2")
    .replace(/(\d)[,\u00A0\u202F](\d{3})(?!\d)/g, "$1$2");
}

function toAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, ".");
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value >= 10_000_000) return null;
  return Math.round(value * 100) / 100;
}

/** Pulls the first plausible money figure out of free text, currency before or after. */
export function extractAmount(text: string): number | null {
  const normalized = normalizeDigits(text);
  const patterns: RegExp[] = [
    /(?:amount|total|value|مبلغ|بقيمة|بمبلغ|قيمة|بمقدار)\D{0,16}(\d+(?:[.,]\d{1,2})?)/i,
    /(\d+(?:[.,]\d{1,2})?)\s*(?:egp|e£|le\b|جنيه|جنيهاً|جنيها|ج\.?\s*م\.?|جم\b)/i,
    /(?:egp|e£|le\b|جنيه|ج\.?\s*م\.?|جم\b)\s*(\d+(?:[.,]\d{1,2})?)/i,
    /(\d+(?:[.,]\d{1,2})?)\s*(?:درهم|ريال|دولار|usd|sar|aed)/i,
    /(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?)/,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    const amount = match ? toAmount(match[1].replace(/(\d)[.,](\d{3})(?!\d)/g, "$1$2")) : null;
    if (amount !== null) return amount;
  }
  return null;
}

function detectDirection(text: string): "expense" | "income" | null {
  const expense = EXPENSE_MARKERS.test(text);
  const income = INCOME_MARKERS.test(text);
  if (expense && !income) return "expense";
  if (income && !expense) return "income";
  return null;
}

function cleanMerchant(value: string | undefined): string {
  let text = (value ?? "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:·•\-–—]+/, "")
    .replace(/[.,;:،؛]+$/, "")
    .trim();
  // Cut at the first structural word so "Carrefour on 12/12" becomes "Carrefour".
  const stop = text.search(/\s(?:on|in|dated|date|for|ref|card|account|available|balance|بتاريخ|يوم|الساعة|رقم|حساب|كارت|رصيد|متاح)\b/i);
  if (stop > 1) text = text.slice(0, stop).trim();
  text = text.replace(/[.,;:،؛\-–—]+$/, "").trim();
  if (text.length < 2 || text.length > 48) return "";
  // A merchant is a name, not a sentence that still carries the amount or a generic word.
  if (/^(?:مبلغ|قيمة|حساب|رصيد|بطاقة|كارت|card|account|balance|amount|your)/i.test(text)) return "";
  if (/\d/.test(text) && /(?:جنيه|ج\.?\s*م|egp|le\b)/i.test(text)) return "";
  if (/\d{2,}/.test(text) && !/[A-Za-z\u0621-\u064A]{3,}/.test(text)) return "";
  return text.slice(0, 80);
}

/** Merchant is optional; a missing one keeps the entry confident but labelled generically. */
export function extractMerchant(text: string): string {
  const patterns: RegExp[] = [
    /[—–-]\s*([^\n.|،؛]{2,60})\s*$/,
    /(?:at|merchant|store)\s*[:\-]?\s*([^\n.|،؛]{2,60})/i,
    /(?:لدى|عند|تاجر|متجر)\s*[:\-]?\s*([^\n.|،؛]{2,60})/,
    /(?:from|to)\s+([^\n.|،؛]{2,60})/i,
    /(?:من|في|إلى)\s+([^\n.|،؛]{2,60})/,
    /(?:purchase|payment|خصم|مشتريات|شراء|دفع)\s+(?:at|من|لدى|في)?\s*([^\n.|،؛]{2,60})/i,
  ];
  for (const pattern of patterns) {
    const merchant = cleanMerchant(text.match(pattern)?.[1]);
    if (merchant) return merchant;
  }
  return "عملية بنكية";
}

function hashFingerprint(input: string): string {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) hash = Math.imul(hash ^ input.charCodeAt(index), 16777619);
  return `ntf-${(hash >>> 0).toString(36)}`;
}

/** True when the text looks like a money movement rather than a marketing push. */
export function looksLikeBankNotification(text: string): boolean {
  if (!text.trim()) return false;
  const hasAmount = extractAmount(text) !== null;
  const hasDirection = EXPENSE_MARKERS.test(text) || INCOME_MARKERS.test(text);
  return hasAmount && (hasDirection || BANKISH.test(text));
}

/**
 * رسالة كود تحقق أو رمز دخول مش مصروف. بعض البنوك بتحط فيها مبلغ (حد السحب مثلًا)، فلو سبناها
 * بتتحول معاملة غلط. بنستبعدها قبل أي قراءة للمبلغ.
 */
const VERIFICATION_MARKERS = /(?:otp|one[- ]time|verification code|security code|رمز التحقق|كود التحقق|كود التفعيل|رمز الدخول|كلمة المرور لمرة واحدة|لا تشارك|لا تفصح|do not share|never share)/i;

export function isVerificationMessage(text: string): boolean {
  return VERIFICATION_MARKERS.test(text ?? "");
}

export function parseBankNotification(notification: BankNotificationInput): BankNotificationDraft | null {
  const title = (notification.title ?? "").trim();
  const body = (notification.body ?? "").trim();
  const combined = `${title} ${body}`.trim();
  if (!combined) return null;
  // Only a bank, wallet or payment app can report money (Mohamed, Dec 17, 2026). Any other app's
  // notification is dropped before the text is read at all.
  if (!isBankApp({ package: notification.package, label: notification.app })) return null;
  if (isVerificationMessage(combined)) return null;
  if (!looksLikeBankNotification(combined)) return null;
  if (isPromotionalMessage(combined)) return null;
  const amount = extractAmount(combined);
  const direction = detectDirection(combined);
  const merchant = cleanMerchantName(extractMerchant(combined)) || extractMerchant(combined);
  const confident = amount !== null && direction !== null;
  const occurredAt = resolveOccurredAt(combined, notification.date);
  const account = extractAccountRef(combined);
  const template = matchBankTemplate({ sender: notification.app ?? notification.package, body: combined });
  return {
    fingerprint: canonicalTransactionKey({ amount, last4: account.last4, merchant, direction }),
    amount,
    direction,
    merchant,
    category: direction ? classifyBankSmsTransaction(merchant, combined, direction) : "other",
    occurredAt,
    source: "notification",
    confidence: confident ? "confident" : "needs_confirmation",
    appLabel: (notification.app ?? notification.package ?? "").trim(),
    rawText: combined.slice(0, 240),
    bank: template?.id ?? null,
    accountLast4: account.last4,
    accountKind: account.kind,
    balance: extractBalance(combined),
    flow: detectMoneyFlow(combined),
  };
}

export function draftCategoryLabel(draft: BankNotificationDraft, isArabic: boolean): string {
  return getBankSmsCategoryLabel(draft.category, isArabic);
}
