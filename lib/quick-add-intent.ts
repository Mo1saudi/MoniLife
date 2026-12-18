import type { MetricKey } from "@/lib/health-metrics";

/**
 * قراية سطر واحد في «الإضافة السريعة» بالكلام المصري.
 *
 * "١٠٠ بنزين" مصروف، و"مشيت ٥ كم" مسافة، و"دوا الضغط ٩" دوا بموعد. كل ده بيتقرا محليًا
 * وبشكل ثابت (مفيش شبكة ولا موديل)، والقرار بيرجع للشاشة عشان تعرضه على المستخدم قبل أي حفظ.
 */
export type QuickIntent =
  | { kind: "task"; title: string }
  | { kind: "expense"; amountEgp: number; label: string; category: string }
  | { kind: "metric"; metric: MetricKey; value: number; label: string }
  | { kind: "medication"; name: string; times: string[] };

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function normalize(text: string) {
  return text
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

const EXPENSE_CATEGORIES: Array<{ pattern: RegExp; category: string }> = [
  { pattern: /(بنزين|وقود|سولار|تعبيها|تعبيئة)/, category: "بنزين" },
  { pattern: /(اكل|غدا|غداء|فطار|فطور|عشا|عشاء|ساندوتش|مطعم)/, category: "أكل" },
  { pattern: /(مواصلات|تاكسي|اوبر|أوبر|مترو|اتوبيس|أتوبيس|توك توك|بنزينه مواصلات)/, category: "مواصلات" },
  { pattern: /(قهوه|كافيه|كافي|نسكافيه)/, category: "قهوة" },
  { pattern: /(دوا|دواء|صيدليه|صيدلية|علاج)/, category: "صحة" },
  { pattern: /(فاتوره|فاتورة|كهربا|غاز|نت|انترنت|انترنت|نت الموبايل)/, category: "فواتير" },
  { pattern: /(هديه|هدية|لبس|هدوم|جزمة)/, category: "هدايا ومشتريات" },
];

/** كلمة «دفعت/صرفت/اشتريت» بتخلي الرقم مصروف مهما كانت الكلمة اللي بعده. */
const EXPENSE_VERBS = /(دفعت|صرفت|اشتريت|حاسبت|جبت|شحنت|سددت)/;

const METRIC_WORDS: Array<{ pattern: RegExp; metric: MetricKey; factor: number; label: string }> = [
  { pattern: /(?:مشيت|جريت|مشي|جري|مشيت مسافه|قطعت)\s*(\d+(?:[.,]\d+)?)\s*(?:كم|كيلو|كيلومتر)/, metric: "distance", factor: 1, label: "مسافة" },
  { pattern: /(\d+(?:[.,]\d+)?)\s*(?:خطوه|خطوة|خطوات)/, metric: "steps", factor: 1, label: "خطوات" },
  { pattern: /(?:شربت|شرب|شربت ميه|ميه)\s*(\d+(?:[.,]\d+)?)\s*(?:لتر|لتره)/, metric: "water", factor: 1, label: "مية" },
  { pattern: /(?:شربت|شرب)\s*(\d+(?:[.,]\d+)?)\s*(?:كوبايه|كوب|كوباية|كبايه)/, metric: "water", factor: 0.25, label: "مية" },
  { pattern: /(?:وزني|وزن)\s*(\d+(?:[.,]\d+)?)/, metric: "weight", factor: 1, label: "وزن" },
  { pattern: /(?:اكسجين|أكسجين)\s*(\d+(?:[.,]\d+)?)/, metric: "oxygen", factor: 1, label: "أكسجين" },
  { pattern: /(?:نمت|نمنا)\s*(\d+(?:[.,]\d+)?)\s*(?:ساعه|ساعة|ساعات)/, metric: "sleep", factor: 60, label: "نوم" },
  { pattern: /(?:حرقت|سعرات)\s*(\d+(?:[.,]\d+)?)/, metric: "calories", factor: 1, label: "سعرات" },
];

const MEDICATION_WORDS = /(?:دوا|دواء|حبه|حبة|اقراص|أقراص|كبسوله|كبسولة)/;

function toNumber(text: string) {
  const value = Number.parseFloat(text.replace(",", "."));
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function parseMedicationTimes(text: string) {
  const times: string[] = [];
  const explicit = text.match(/(\d{1,2})(?::(\d{2}))?/g) ?? [];
  for (const chunk of explicit) {
    const [hourText, minuteText] = chunk.split(":");
    let hour = Number.parseInt(hourText, 10);
    const minute = minuteText ? Number.parseInt(minuteText, 10) : 0;
    if (!Number.isFinite(hour) || hour > 24 || minute > 59) continue;
    if (/(بالليل|باليل|مسا|مساء)/.test(text) && hour <= 12) hour += 12;
    if (hour > 23) continue;
    times.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
  }
  return times;
}

/**
 * بيرجع النية اللي فهمها من السطر. أي حاجة مش مفهومة بترجع مهمة زي الأول — يعني الكلام العادي
 * مابيتغيرش سلوكه، والسطر اللي فيه رقم ومصروف هو اللي بيتحوّل.
 */
export function parseQuickAdd(raw: string): QuickIntent {
  const text = normalize(raw);
  const title = raw.trim();
  if (!text) return { kind: "task", title };

  if (MEDICATION_WORDS.test(text)) {
    const times = parseMedicationTimes(text);
    const name = text.replace(MEDICATION_WORDS, " ").replace(/\d{1,2}(?::\d{2})?/g, " ").replace(/\s+/g, " ").trim();
    if (name) return { kind: "medication", name, times };
  }

  for (const entry of METRIC_WORDS) {
    const match = text.match(entry.pattern);
    if (!match) continue;
    const value = toNumber(match[1]);
    if (value === null || value <= 0) continue;
    return { kind: "metric", metric: entry.metric, value: Math.round(value * entry.factor * 100) / 100, label: entry.label };
  }

  const amountMatch = text.match(/(\d+(?:[.,]\d+)?)/);
  const amount = amountMatch ? toNumber(amountMatch[1]) : null;
  const looksLikeMoney = amount !== null && amount > 0 && (EXPENSE_VERBS.test(text) || EXPENSE_CATEGORIES.some((entry) => entry.pattern.test(text)) || /(جنيه|ج\.م|egp)/i.test(text));
  if (looksLikeMoney) {
    const category = EXPENSE_CATEGORIES.find((entry) => entry.pattern.test(text))?.category ?? "مصروف يومي";
    // العنوان بناخده من النص الأصلي عشان الحروف تفضل زي ما كتبها («أكل» مش «اكل»).
    const label = raw
      .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
      .replace(/(\d+(?:[.,]\d+)?)/, " ")
      .replace(EXPENSE_VERBS, " ")
      .replace(/(جنيه|ج\.م|egp)/gi, " ")
      .replace(/\s+/g, " ")
      .trim() || category;
    return { kind: "expense", amountEgp: amount as number, label, category };
  }

  return { kind: "task", title };
}

/** نص قصير بيتعرض للمستخدم قبل الحفظ، عشان يشوف التطبيق فهم إيه. */
export function describeQuickIntent(intent: QuickIntent, isArabic = true): string {
  switch (intent.kind) {
    case "expense":
      return isArabic ? `مصروف ${intent.amountEgp} ج.م — ${intent.category}` : `Expense ${intent.amountEgp} EGP — ${intent.category}`;
    case "metric":
      return isArabic ? `${intent.label}: ${intent.value}` : `${intent.label}: ${intent.value}`;
    case "medication":
      return isArabic ? `دوا: ${intent.name}${intent.times.length ? ` — ${intent.times.join("، ")}` : ""}` : `Medication: ${intent.name}`;
    default:
      return intent.title;
  }
}
