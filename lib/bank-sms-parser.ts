import { canonicalTransactionKey, cleanMerchantName, detectMoneyFlow, extractAccountRef, extractBalance, isPromotionalMessage, normalizeDigits, type MoneyFlow } from "./bank-transaction-normalizer";
import { matchBankTemplate } from "./bank-sms-templates";
import { resolveOccurredAt } from "./bank-message-date";

export type BankSmsCategory = "food" | "transport" | "utilities" | "shopping" | "health" | "education" | "entertainment" | "cash" | "transfer" | "income" | "other";
export type BankSmsTransaction = {
  fingerprint: string;
  amount: number;
  direction: "expense" | "income";
  merchant: string;
  category: BankSmsCategory;
  occurredAt: string;
  source: "sms";
  bank: string | null;
  accountLast4: string | null;
  accountKind: "card" | "account" | "wallet" | null;
  balance: number | null;
  flow: MoneyFlow;
};
type DeviceSms = { _id?: number | string; address?: string; date?: number | string; body?: string };

const EXPENSE_MARKERS = /\b(purchase|withdrawal|withdraw|debit|paid|payment|charged|cash out|transfer out|sent)\b|مشتريات|شراء|سحب|خصم|مدفوع|دفع|دفعت|تم الدفع|تم تحويل|تحويل صادر|حوالة صادرة/i;
const INCOME_MARKERS = /\b(credit|deposit|received|salary|cash in)\b|إيداع|تحويل وارد|تم إضافة|راتب|استلام|استلمت|وارد/i;

function parseAmount(body: string): number | null {
  // The balance clause is stripped first: "الرصيد 12,430.55" must never become the transaction value.
  const normalized = normalizeDigits(body).replace(/(?:available balance|balance|الرصيد(?: المتاح)?|رصيد(?:ك)?(?: المتاح)?)\D{0,14}[0-9][0-9,\s]*(?:\.[0-9]{1,2})?/gi, " ");
  const figure = "(\\d{1,3}(?:[,\\s]\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)";
  const patterns = [
    new RegExp("(?:amount|amounting to|مبلغ|بقيمة|قيمة|بمبلغ)\\D{0,16}" + figure, "i"),
    new RegExp(figure + "\\s*(?:EGP|E£|LE\\b|جنيه|ج\\.?\\s*م\\.?|جم\\b)", "i"),
    new RegExp("(?:EGP|E£|LE\\b|جنيه|ج\\.?\\s*م\\.?|جم\\b)\\s*" + figure, "i"),
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    const raw = match ? match[1].replace(/[,\s]/g, "") : "";
    const amount = raw ? Number(raw) : Number.NaN;
    if (Number.isFinite(amount) && amount > 0 && amount < 10_000_000) return Math.round(amount * 100) / 100;
  }
  return null;
}

function cleanMerchant(value: string | undefined) { return (value ?? "").replace(/\s+/g, " ").replace(/[.,;:]+$/, "").trim().slice(0, 80); }
function parseMerchant(body: string) { const patterns = [/(?:at|merchant|لدى|تاجر)\s*[:\-]?\s*([^\n.،؛]{2,80})/i, /(?:from|من)\s*[:\-]?\s*([^\n.،؛]{2,80})/i, /(?:purchase|مشتريات|شراء)\s+(?:at|من|لدى)?\s*([^\n.،؛]{2,80})/i]; for (const pattern of patterns) { const merchant = cleanMerchant(body.match(pattern)?.[1]); if (merchant) return merchant; } return "عملية بنكية"; }
function fingerprint(input: string) { let hash = 2166136261; for (let index = 0; index < input.length; index += 1) hash = Math.imul(hash ^ input.charCodeAt(index), 16777619); return `sms-${(hash >>> 0).toString(36)}`; }

const CATEGORY_KEYWORDS: [BankSmsCategory, RegExp][] = [
  ["cash", /\batm\b|cash withdrawal|سحب|ماكينة/i],
  ["transfer", /instapay|fawry|\btransfer\b|تحويل|فوري/i],
  ["utilities", /vodafone|orange|etisalat|\bwe\b|electricity|water|internet|utility|فاتورة|كهرباء|مياه|انترنت|اتصالات/i],
  ["food", /carrefour|market|mart|supermarket|restaurant|cafe|coffee|talabat|بقالة|سوبر|ماركت|مطعم|كافيه|قهوة|طلبات/i],
  ["transport", /uber|careem|indrive|fuel|gas station|transport|مواصلات|اوبر|كريم|بنزين/i],
  ["health", /pharmacy|clinic|hospital|صيدلية|عيادة|مستشفى/i],
  ["education", /school|university|course|udemy|coursera|education|مدرسة|جامعة|كورس|تعليم/i],
  ["entertainment", /netflix|spotify|cinema|steam|playstation|سينما|ترفيه/i],
  ["shopping", /amazon|noon|jumia|zara|\bh&m\b|store|shopping|امازون|نون|جوميا|متجر|تسوق/i],
];

export function classifyBankSmsTransaction(merchant: string, body: string, direction: "expense" | "income"): BankSmsCategory {
  if (direction === "income") return "income";
  const searchable = `${merchant} ${body}`;
  return CATEGORY_KEYWORDS.find(([, matcher]) => matcher.test(searchable))?.[0] ?? "other";
}

const BANK_CATEGORY_LABELS: Record<BankSmsCategory, [string, string]> = { food: ["طعام ومشروبات", "Food & drinks"], transport: ["مواصلات", "Transport"], utilities: ["فواتير وخدمات", "Bills & utilities"], shopping: ["تسوق", "Shopping"], health: ["صحة", "Health"], education: ["تعليم", "Education"], entertainment: ["ترفيه", "Entertainment"], cash: ["سحب نقدي", "Cash withdrawal"], transfer: ["تحويلات", "Transfers"], income: ["دخل", "Income"], other: ["أخرى", "Other"] };

/**
 * اسم التصنيف المعروض. أي تصنيف مش موجود في الخريطة (سجل قديم، تصنيف فاضي، قيمة غريبة)
 * بيرجع «غير مصنّف» بدل ما يرجع undefined ويكسر الشاشة اللي بتعرضه.
 */
export function getBankSmsCategoryLabel(category: BankSmsCategory | string | null | undefined, isArabic: boolean): string {
  const entry = category ? BANK_CATEGORY_LABELS[category as BankSmsCategory] : undefined;
  if (!entry) return isArabic ? "غير مصنّف" : "Uncategorised";
  return entry[isArabic ? 0 : 1];
}

/** Parses one message in memory. It returns structured financial fields only and never retains the original body. */
export function parseBankSms(message: DeviceSms): BankSmsTransaction | null {
  const body = message.body?.trim();
  if (!body) return null;
  // Mohamed's rule (Dec 17, 2026): only banks and wallets are money. A message from any other
  // sender is never a transaction, even when it names an amount or says «خصم» or «تم الدفع»,
  // so the sender id (or a bank's own wording) has to match a template before anything is read.
  const template = matchBankTemplate({ sender: message.address, body });
  if (!template) return null;
  // An offer that names a percentage is not a movement: recording it would invent a transaction.
  if (isPromotionalMessage(body)) return null;
  const amount = parseAmount(body);
  if (amount === null) return null;
  const direction = INCOME_MARKERS.test(body) && !EXPENSE_MARKERS.test(body) ? "income" : EXPENSE_MARKERS.test(body) ? "expense" : null;
  if (!direction) return null;
  // The date the bank printed in the message wins; the arrival time is the fallback. Never the scan time.
  const occurredAt = resolveOccurredAt(body, message.date);
  const merchant = cleanMerchantName(parseMerchant(body)) || parseMerchant(body);
  const account = extractAccountRef(body);
  const balance = extractBalance(body);
  const flow = detectMoneyFlow(body);
  // اسم الدخل مش اسم محل: الرسالة بتقول «من تحويل وارد» أو «راتب»، واللي كان بيطلع اسم
  // مقطوع من نص الرسالة («تعي بـ 1234 من تحويل وارد») مكانه سطر مفهوم.
  const incomeName = direction === "income" ? (/(?:راتب|salary|payroll)/i.test(body) ? "راتب" : "تحويل وارد") : merchant;
  const displayMerchant = direction === "income"
    ? incomeName
    : flow === "own-transfer" ? "تحويل بين حساباتك" : flow === "fee" && !/[\p{L}]{2,}/u.test(merchant) ? "رسوم بنكية" : merchant;
  return {
    fingerprint: canonicalTransactionKey({ amount, last4: account.last4, merchant: displayMerchant, direction }),
    amount,
    direction,
    merchant: displayMerchant,
    category: flow === "own-transfer" ? "transfer" : classifyBankSmsTransaction(displayMerchant, body, direction),
    occurredAt,
    source: "sms",
    bank: template.id,
    accountLast4: account.last4,
    accountKind: account.kind,
    balance,
    flow,
  };
}
