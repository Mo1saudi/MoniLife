/**
 * Local, offline answers about the user's own money.
 *
 * It reads only the finance entries already stored on the device, understands Arabic question
 * shapes (period, category, metric) and returns an answer plus a small chart series. Nothing is
 * sent anywhere and there is no model or key involved.
 */
export type QaEntry = {
  amount: number;
  category: string;
  kind?: string;
  recordedAt?: string;
  transactionDirection?: "expense" | "income";
};

export type QaRange = { from: Date; to: Date; label: string };
export type QaMetric = "sum" | "average" | "max" | "count" | "compare";
export type QaChart = { kind: "bars"; items: { label: string; value: number }[] } | { kind: "line"; points: { label: string; value: number }[] };

export type QaAnswer = {
  ok: boolean;
  headline: string;
  detail: string;
  metric: QaMetric;
  category: string | null;
  range: QaRange;
  total: number;
  count: number;
  chart: QaChart | null;
  previousTotal: number | null;
};

const CATEGORY_SYNONYMS: [string, RegExp][] = [
  ["طعام ومشروبات", /(?:اكل|طعام|مطعم|مطاعم|قهوه|كافيه|سوبر|بقاله|food|restaurant)/],
  ["مواصلات", /(?:مواصلات|بنزين|وقود|تاكسي|اوبر|كريم|transport|fuel|uber)/],
  ["فواتير وخدمات", /(?:فواتير|فاتوره|كهربا|كهرباء|مياه|نت|انترنت|اتصالات|باقات|utilities|bills|internet)/],
  ["تسوق", /(?:تسوق|مشتريات|ملابس|shopping|clothes)/],
  ["صحة", /(?:صحه|صيدليه|دكتور|عياده|مستشفى|health|pharmacy)/],
  ["تعليم", /(?:تعليم|كورس|دراسه|جامعه|مدرسه|education|course)/],
  ["ترفيه", /(?:ترفيه|سينما|العاب|اشتراك|entertainment|cinema|games)/],
  ["سحب نقدي", /(?:سحب|ماكينه|atm|cash)/],
  ["تحويلات", /(?:تحويلات|تحويل|انستاباي|transfer|instapay)/],
];

function normalize(value: string): string {
  return value
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** Egypt's week starts on Saturday, so "this week" runs Saturday through today. */
function startOfWeek(date: Date): Date {
  const copy = startOfDay(date);
  const shift = (copy.getDay() + 1) % 7;
  return addDays(copy, -shift);
}

export function parseRange(question: string, now: Date = new Date()): QaRange {
  const text = normalize(question);
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const standalone = (word: string) => new RegExp(`(?:^|[^\\u0621-\\u064A])${word}(?:$|[^\\u0621-\\u064A])`);
  if (standalone("النهارده").test(text) || standalone("اليوم").test(text) || standalone("today").test(text)) return { from: today, to: tomorrow, label: "النهاردة" };
  if (standalone("امبارح").test(text) || standalone("امس").test(text) || /yesterday/.test(text)) return { from: addDays(today, -1), to: today, label: "امبارح" };
  if (/(?:الاسبوع اللي فات|الاسبوع الماضي|last week)/.test(text)) {
    const start = addDays(startOfWeek(now), -7);
    return { from: start, to: addDays(start, 7), label: "الأسبوع اللي فات" };
  }
  if (/(?:الاسبوع|هذا الاسبوع|this week)/.test(text)) return { from: startOfWeek(now), to: tomorrow, label: "الأسبوع ده" };
  if (/(?:الشهر اللي فات|الشهر الماضي|last month)/.test(text)) {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: start, to: end, label: "الشهر اللي فات" };
  }
  if (/(?:السنه اللي فاتت|العام الماضي|last year)/.test(text)) {
    return { from: new Date(now.getFullYear() - 1, 0, 1), to: new Date(now.getFullYear(), 0, 1), label: "السنة اللي فاتت" };
  }
  if (/(?:السنه|العام|هذه السنه|this year)/.test(text)) return { from: new Date(now.getFullYear(), 0, 1), to: tomorrow, label: "السنة دي" };
  const lastDays = text.match(/(?:اخر|آخر)\s*(\d{1,3})\s*(?:يوم|days?)/);
  if (lastDays) {
    const days = Math.min(365, Math.max(1, Number(lastDays[1])));
    return { from: addDays(today, -(days - 1)), to: tomorrow, label: `آخر ${days.toLocaleString("ar-EG-u-nu-latn")} يوم` };
  }
  const monthNumber = text.match(/(?:شهر)\s*(\d{1,2})/);
  if (monthNumber) {
    const month = Number(monthNumber[1]);
    if (month >= 1 && month <= 12) {
      const year = month > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear();
      return { from: new Date(year, month - 1, 1), to: new Date(year, month, 1), label: `شهر ${month}` };
    }
  }
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: tomorrow, label: "الشهر ده" };
}

export function detectCategory(question: string): string | null {
  const text = normalize(question);
  return CATEGORY_SYNONYMS.find(([, matcher]) => matcher.test(text))?.[0] ?? null;
}

export function detectMetric(question: string): QaMetric {
  const text = normalize(question);
  if (/(?:قارن|مقارنه|الفرق|compare)/.test(text)) return "compare";
  if (/(?:متوسط|average|في اليوم|يوميا)/.test(text)) return "average";
  if (/(?:اعلى|اكبر|اغلى|max|highest)/.test(text)) return "max";
  if (/(?:عدد|كام عمليه|كم عمليه|how many)/.test(text)) return "count";
  return "sum";
}

function previousRange(range: QaRange): QaRange {
  const span = range.to.getTime() - range.from.getTime();
  return { from: new Date(range.from.getTime() - span), to: new Date(range.from.getTime()), label: "الفترة اللي فاتت" };
}

function entryDate(entry: QaEntry): Date | null {
  if (!entry.recordedAt) return null;
  const date = new Date(entry.recordedAt);
  return Number.isNaN(date.getTime()) ? null : date;
}

function inRange(entries: QaEntry[], range: QaRange, category: string | null): QaEntry[] {
  return entries.filter((entry) => {
    const date = entryDate(entry);
    if (!date || date < range.from || date >= range.to) return false;
    if (entry.kind && entry.kind !== "daily_expense" && entry.kind !== "installment") return false;
    if (entry.transactionDirection === "income") return false;
    if (category && entry.category !== category) return false;
    return Number.isFinite(entry.amount) && entry.amount > 0;
  });
}

function countLabel(count: number): string {
  const words = count === 1 ? "عملية واحدة" : count === 2 ? "عمليتين" : count >= 3 && count <= 10 ? `${count.toLocaleString("ar-EG-u-nu-latn")} عمليات` : `${count.toLocaleString("ar-EG-u-nu-latn")} عملية`;
  return words;
}

function money(amount: number): string {
  return `${amount.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 2 })} ج.م`;
}

function dayLabel(date: Date): string {
  return date.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short" });
}

export function answerFinanceQuestion(question: string, entries: QaEntry[], now: Date = new Date()): QaAnswer {
  let range = parseRange(question, now);
  const category = detectCategory(question);
  const metric = detectMetric(question);
  // "قارن مصروف الشهر ده بالشهر اللي فات" names the comparison period; the answer belongs to the current one.
  if (metric === "compare" && /(?:اللي فات|الماضي|اللي فاتت|last)/.test(normalize(question))) {
    const span = range.to.getTime() - range.from.getTime();
    const currentLabel = parseRange(question.replace(/(?:بال|ب|عن|مع)?\s*(?:ال)?(?:شهر|اسبوع|سنه|عام)?\s*(?:اللي فات|الماضي|اللي فاتت|last)\s*(?:شهر|اسبوع|سنه|عام)?/g, " "), now).label;
    range = { from: new Date(range.to.getTime()), to: new Date(range.to.getTime() + span), label: currentLabel };
  }
  const matches = inRange(entries, range, category);
  const total = Math.round(matches.reduce((sum, entry) => sum + entry.amount, 0) * 100) / 100;
  const count = matches.length;
  const scope = category ? ` على ${category}` : "";
  const empty: QaAnswer = {
    ok: false,
    headline: count === 0 ? `مفيش عمليات مسجلة${scope} في ${range.label}` : "",
    detail: count === 0 ? "سجّل مصروفاتك أو اربط إشعارات البنك، وأنا أحسبها لك في نفس اللحظة." : "",
    metric,
    category,
    range,
    total: 0,
    count: 0,
    chart: null,
    previousTotal: null,
  };
  if (count === 0) return empty;

  const days = Math.max(1, Math.ceil((range.to.getTime() - range.from.getTime()) / 86_400_000));
  const previous = inRange(entries, previousRange(range), category);
  const previousTotal = previous.length ? Math.round(previous.reduce((sum, entry) => sum + entry.amount, 0) * 100) / 100 : null;

  let headline = `صرفت ${money(total)}${scope} في ${range.label}`;
  let detail = `${countLabel(count)}، بمتوسط ${money(Math.round((total / days) * 100) / 100)} في اليوم.`;
  let chart: QaChart | null = null;

  if (metric === "count") {
    headline = `${countLabel(count)}${scope} في ${range.label}`;
    detail = `بإجمالي ${money(total)}.`;
  } else if (metric === "average") {
    headline = `متوسط مصروفك اليومي${scope} في ${range.label} هو ${money(Math.round((total / days) * 100) / 100)}`;
    detail = `الإجمالي ${money(total)} على ${days.toLocaleString("ar-EG-u-nu-latn")} يوم.`;
  } else if (metric === "max") {
    const top = matches.reduce((best, entry) => (entry.amount > best.amount ? entry : best), matches[0]);
    headline = `أعلى عملية${scope} في ${range.label} هي ${money(top.amount)}`;
    detail = `${top.category}${top.recordedAt ? ` في ${dayLabel(new Date(top.recordedAt))}` : ""}، وإجمالي الفترة ${money(total)}.`;
  } else if (metric === "compare") {
    if (previousTotal === null) {
      headline = `مفيش بيانات للفترة اللي فاتت للمقارنة`;
      detail = `إجمالي ${range.label} هو ${money(total)}.`;
    } else {
      const diff = Math.round((total - previousTotal) * 100) / 100;
      const direction = diff === 0 ? "نفس المستوى" : diff > 0 ? `أعلى بـ ${money(Math.abs(diff))}` : `أقل بـ ${money(Math.abs(diff))}`;
      headline = `${range.label}: ${money(total)} مقابل ${money(previousTotal)} — ${direction}`;
      detail = diff === 0 ? "المصروف ثابت بين الفترتين." : diff > 0 ? "المصروف زاد عن الفترة اللي فاتت." : "المصروف قل عن الفترة اللي فاتت.";
    }
  }

  if (category) {
    const byDay = new Map<string, number>();
    matches.forEach((entry) => {
      const date = entryDate(entry);
      if (!date) return;
      const key = date.toISOString().slice(0, 10);
      byDay.set(key, (byDay.get(key) ?? 0) + entry.amount);
    });
    const points = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => ({ label: dayLabel(new Date(`${key}T00:00:00`)), value: Math.round(value * 100) / 100 }));
    if (points.length > 1) chart = { kind: "line", points };
  }
  if (!chart) {
    const byCategory = new Map<string, number>();
    matches.forEach((entry) => byCategory.set(entry.category || "أخرى", (byCategory.get(entry.category || "أخرى") ?? 0) + entry.amount));
    const items = [...byCategory.entries()]
      .map(([label, value]) => ({ label, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
    if (items.length > 1) chart = { kind: "bars", items };
  }

  return { ok: true, headline, detail, metric, category, range, total, count, chart, previousTotal };
}

export const FINANCE_QA_SUGGESTIONS = [
  "صرفت كام على الأكل الشهر ده؟",
  "إجمالي مصروفي الأسبوع ده؟",
  "أعلى عملية الشهر اللي فات؟",
  "قارن مصروف الترفيه بالشهر اللي فات",
  "متوسط مصروفي اليومي آخر 30 يوم",
];
