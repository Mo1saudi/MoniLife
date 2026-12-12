/**
 * Turns one Arabic sentence into several task drafts.
 *
 * "اشتري لبن واتصل بأحمد وادفع الكهربا بكرة" becomes three drafts, the last one
 * due tomorrow. Everything runs locally: no network, no model, deterministic
 * output, so the review sheet can show exactly what will be saved.
 */
import { normalizeTaskPriority, type TaskPriority } from "@/lib/task-priority";

export type BulkCaptureDraft = {
  title: string;
  /** ISO string when the sentence named a time, otherwise null. */
  dueAt: string | null;
  priority: TaskPriority;
};

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function normalizeDigits(text: string) {
  return text.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

const WEEKDAYS: Array<{ names: string[]; day: number }> = [
  { names: ["الأحد", "الاحد"], day: 0 },
  { names: ["الإثنين", "الاثنين", "الاتنين", "الإتنين"], day: 1 },
  { names: ["الثلاثاء", "التلاتاء", "التلات"], day: 2 },
  { names: ["الأربعاء", "الاربعاء", "الأربع"], day: 3 },
  { names: ["الخميس"], day: 4 },
  { names: ["الجمعة", "الجمعه"], day: 5 },
  { names: ["السبت"], day: 6 },
];

const HOUR_MODIFIERS: Array<{ pattern: RegExp; hour: number }> = [
  { pattern: /(?:الصبح|صباحا|صباحًا|الفجر)/, hour: 9 },
  { pattern: /(?:الضهر|الظهر|الضهرية)/, hour: 13 },
  { pattern: /(?:بعد الضهر|العصر|بعد الظهر)/, hour: 16 },
  { pattern: /(?:بالليل|باليل|مساء|مساءً|المسا)/, hour: 20 },
];

const PRIORITY_WORDS: Array<{ pattern: RegExp; priority: TaskPriority }> = [
  { pattern: /(?:عاجل|عاجلة|مستعجل|مستعجلة|ضروري|ضرورية|حالا|حالًا|فورا|فورًا)/, priority: "urgent" },
  { pattern: /(?:مهم|مهمة|مهمه|أولوية|اولوية)/, priority: "high" },
  { pattern: /(?:عادي|عادية|بسيط|بسيطة|وقت فراغ|لما أفضى)/, priority: "low" },
];

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function atHour(date: Date, hour: number, minute = 0) {
  const next = new Date(date);
  next.setHours(hour, minute, 0, 0);
  return next;
}

function nextWeekday(now: Date, weekday: number, hour: number) {
  const base = startOfDay(now);
  const delta = (weekday - base.getDay() + 7) % 7 || 7;
  base.setDate(base.getDate() + delta);
  return atHour(base, hour);
}

function lastDayOfMonth(now: Date, hour: number) {
  return atHour(new Date(now.getFullYear(), now.getMonth() + 1, 0), hour);
}

type TimeExtraction = { dueAt: Date | null; rest: string };

/** Pulls one time expression out of a fragment and returns the remaining words. */
export function extractDueDate(fragment: string, now: Date = new Date()): TimeExtraction {
  let rest = ` ${normalizeDigits(fragment)} `;
  let dueAt: Date | null = null;
  const consume = (pattern: RegExp) => {
    const match = rest.match(pattern);
    if (match) rest = rest.replace(pattern, " ");
    return match;
  };

  const relativeMinutes = consume(/(?:بعد|خلال)\s+(\d{1,3})\s*(?:دقيقة|دقايق|دقائق|دقيقه)/);
  const dualMinutes = consume(/(?:بعد|خلال)\s*(?:دقيقتين|دقيقتان)/);
  const relativeHours = consume(/(?:بعد|خلال)\s+(\d{1,2})\s*(?:ساعة|ساعات|ساعه)/);
  const dualHours = consume(/(?:بعد|خلال)\s*(?:ساعتين|ساعتان)/);
  const relativeDays = consume(/(?:بعد|خلال)\s+(\d{1,2})\s*(?:يوم|أيام|ايام)/);
  const dualDays = consume(/(?:بعد|خلال)\s*(?:يومين|يومان)/);
  const halfHour = consume(/(?:بعد|خلال)\s+(?:نص\s*ساعة|نص\s*ساعه)/);
  const clock = consume(/(?:الساعة|الساعه|الساعة|الساعه)\s*(\d{1,2})(?::(\d{2}))?\s*(ص|صباحا|صباحًا|م|مساء|مساءً|بالليل|العصر)?/);
  const weekdayMatch = WEEKDAYS.map((entry) => ({ entry, match: consume(new RegExp(`(?:يوم\\s*)?(?:${entry.names.join("|")})`)) })).find((item) => item.match);
  const tomorrow = consume(/(?:بكرة|بكره|غدا|غدًا|غداً)/);
  const today = consume(/(?:النهاردة|النهارده|اليوم)/);
  const nextWeek = consume(/(?:الأسبوع الجاي|الاسبوع الجاي|الأسبوع القادم|الاسبوع القادم|الأسبوع الجى)/);
  const monthEnd = consume(/(?:آخر الشهر|اخر الشهر|نهاية الشهر|نهايه الشهر)/);

  let hour: number | null = null;
  let minute = 0;
  if (clock) {
    hour = Number(clock[1]);
    minute = clock[2] ? Number(clock[2]) : 0;
    const meridiem = clock[3] ?? "";
    if (/^(?:م|مساء|مساءً|بالليل|العصر)$/.test(meridiem) && hour < 12) hour += 12;
    if (/^(?:ص|صباحا|صباحًا)$/.test(meridiem) && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) { hour = null; minute = 0; }
  }
  for (const modifier of HOUR_MODIFIERS) {
    if (modifier.pattern.test(rest)) {
      if (hour === null) hour = modifier.hour;
      rest = rest.replace(modifier.pattern, " ");
      break;
    }
  }

  const resolvedHour = hour ?? 9;

  if (relativeMinutes) dueAt = new Date(now.getTime() + Number(relativeMinutes[1]) * 60_000);
  else if (dualMinutes) dueAt = new Date(now.getTime() + 2 * 60_000);
  else if (relativeHours) dueAt = new Date(now.getTime() + Number(relativeHours[1]) * 3_600_000);
  else if (dualHours) dueAt = new Date(now.getTime() + 2 * 3_600_000);
  else if (halfHour) dueAt = new Date(now.getTime() + 30 * 60_000);
  else if (relativeDays) dueAt = new Date(now.getTime() + Number(relativeDays[1]) * 86_400_000);
  else if (dualDays) dueAt = new Date(now.getTime() + 2 * 86_400_000);
  else if (weekdayMatch) dueAt = nextWeekday(now, weekdayMatch.entry.day, resolvedHour);
  else if (tomorrow) {
    const base = startOfDay(now);
    base.setDate(base.getDate() + 1);
    dueAt = atHour(base, resolvedHour, minute);
  } else if (nextWeek) {
    const base = startOfDay(now);
    base.setDate(base.getDate() + 7);
    dueAt = atHour(base, resolvedHour, minute);
  } else if (monthEnd) dueAt = lastDayOfMonth(now, resolvedHour);
  else if (today || hour !== null) {
    const candidate = atHour(startOfDay(now), resolvedHour, minute);
    dueAt = candidate.getTime() > now.getTime() ? candidate : new Date(candidate.getTime() + 86_400_000);
  }

  return { dueAt, rest: rest.replace(/\s+/g, " ").trim() };
}

const SEPARATORS = /\s*(?:،|,|;|؛|\n|\s\+\s|\sثم\s|\sوبعدين\s|\sبعدين\s|\sكمان\s)\s*/;

function cleanTitle(value: string) {
  return value
    .replace(/\s+/g, " ")
    .replace(/^(?:و|ثم|كمان)\s+/, "")
    .replace(/^(?:و)(?=[\u0621-\u064A])/, "")
    .replace(/^[\s.\-–:]+|[\s.\-–:]+$/g, "")
    .trim();
}

/**
 * Splits on commas, newlines, "ثم", "بعدين", and the Arabic conjunction "و".
 * A short fragment that starts with "ال" ("الكهربا والغاز") is glued back to the
 * previous one, because that "و" joined two nouns rather than two actions.
 */
function splitFragments(input: string) {
  const rough = input.split(SEPARATORS).flatMap((part) => part.split(/\s+و(?=[\u0621-\u064A])/));
  const merged: string[] = [];
  for (const part of rough) {
    const candidate = part.trim();
    if (!candidate) continue;
    const isNounTail = merged.length > 0 && /^ال[\u0621-\u064A]+$/.test(candidate) && candidate.split(/\s+/).length <= 2;
    if (isNounTail) merged[merged.length - 1] = `${merged[merged.length - 1]} و${candidate}`;
    else merged.push(candidate);
  }
  return merged;
}

export function parseBulkCapture(input: string, now: Date = new Date()): BulkCaptureDraft[] {
  const text = input.trim();
  if (!text) return [];
  const drafts: BulkCaptureDraft[] = [];
  for (const fragment of splitFragments(text)) {
    let priority: TaskPriority = "medium";
    let working = ` ${normalizeDigits(fragment)} `;
    for (const entry of PRIORITY_WORDS) {
      if (entry.pattern.test(working)) {
        priority = entry.priority;
        working = working.replace(new RegExp(entry.pattern.source, "g"), " ");
        break;
      }
    }
    const { dueAt, rest } = extractDueDate(working, now);
    const title = cleanTitle(rest);
    if (title.length < 2) continue;
    drafts.push({ title, dueAt: dueAt ? dueAt.toISOString() : null, priority: normalizeTaskPriority(priority) });
  }
  return drafts;
}
