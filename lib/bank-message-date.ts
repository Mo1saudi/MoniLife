/**
 * When a bank message actually happened.
 *
 * Egyptian banks write the date into the message itself ("بتاريخ 15/12", "15-12-2026", "2026/11/03",
 * "١٥ ديسمبر"). A message can sit in the inbox for weeks, so the scan time is never the transaction
 * time: the text date wins, the arrival timestamp is the fallback, and the scan moment is never used.
 * Days are anchored at Cairo noon so a daylight-saving hour can never move a movement to another day.
 */
const TIME_ZONE = "Africa/Cairo";

const DIGIT_MAP: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

const MONTHS: Record<string, number> = {
  يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, إبريل: 4, مايو: 5, يونيو: 6, يوليو: 7,
  أغسطس: 8, اغسطس: 8, سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export type MessageDate = { year?: number; month: number; day: number };

function normalize(value: string): string {
  return value
    .replace(/[\u200e\u200f\u2066-\u2069]/g, " ")
    .replace(/[٠-٩۰-۹]/g, (digit) => DIGIT_MAP[digit] ?? digit)
    .replace(/٫/g, ".");
}

function valid(month: number, day: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

function fullYear(raw: string): number {
  const value = Number(raw);
  if (raw.length <= 2) return 2000 + value;
  return value;
}

/** Reads the date the bank printed in the message, in any of the forms Egyptian banks use. */
export function parseMessageDate(text: string): MessageDate | null {
  const normalized = normalize(text);

  // 2026/11/03, 2026-11-03, 2026.11.03
  const iso = normalized.match(/(?<!\d)(20\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})(?!\d)/);
  if (iso) {
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (valid(month, day)) return { year: Number(iso[1]), month, day };
  }

  // 15/12/2026, 15-12-26, 15.12, 15/12
  const short = normalized.match(/(?<!\d)(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?(?!\d)/);
  if (short) {
    const day = Number(short[1]);
    const month = Number(short[2]);
    if (valid(month, day)) return { day, month, year: short[3] ? fullYear(short[3]) : undefined };
  }

  // 15 ديسمبر 2026, 3 Nov 2026, 3 November
  const named = normalized.match(/(?<!\d)(\d{1,2})\s+([\p{L}]{3,10})\.?(?:\s+(\d{4}))?/u);
  if (named) {
    const key = named[2].toLowerCase().slice(0, 3);
    const month = MONTHS[key] ?? MONTHS[named[2].toLowerCase()];
    const day = Number(named[1]);
    if (month && valid(month, day)) return { day, month, year: named[3] ? Number(named[3]) : undefined };
  }

  return null;
}

function cairoOffsetHours(utcMs: number): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(utcMs));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
    return Math.round((asUtc - utcMs) / 3_600_000);
  } catch {
    return 2; // Egypt's standard offset; a daylight-saving hour cannot move a noon anchor to another day.
  }
}

function cairoNoon(year: number, month: number, day: number): number {
  const guess = Date.UTC(year, month - 1, day, 12);
  return guess - cairoOffsetHours(guess) * 3_600_000;
}

function cairoDateParts(utcMs: number): { year: number; month: number; day: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(utcMs));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
    return { year: get("year"), month: get("month"), day: get("day") };
  } catch {
    const shifted = new Date(utcMs + 2 * 3_600_000);
    return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
  }
}

function toMillis(value: number | string | undefined): number | null {
  if (value === undefined || value === null || value === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(numeric) && numeric > 0) return numeric < 1e11 ? numeric * 1000 : numeric;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * The moment to record for a message: the date inside it when it has one, otherwise the moment it
 * arrived on the phone. Never the scan time, so an old message lands in its own month.
 */
export function resolveOccurredAt(text: string, arrivedAt?: number | string): string {
  const arrival = toMillis(arrivedAt) ?? Date.now();
  const parsed = parseMessageDate(text);
  if (!parsed) return new Date(arrival).toISOString();
  const arrivalDate = cairoDateParts(arrival);
  let year = parsed.year ?? arrivalDate.year;
  let candidate = cairoNoon(year, parsed.month, parsed.day);
  // "28/12" read in January is December of the previous year, not a date eleven months ahead.
  if (!parsed.year && candidate - arrival > 36 * 3_600_000) {
    year -= 1;
    candidate = cairoNoon(year, parsed.month, parsed.day);
  }
  const day = cairoDateParts(candidate);
  // The message names today's date: keep the arrival's exact clock so the SMS and the bank notification
  // of one movement stay minutes apart and merge, instead of a noon anchor hours away from both.
  if (day.year === arrivalDate.year && day.month === arrivalDate.month && day.day === arrivalDate.day) return new Date(arrival).toISOString();
  return new Date(candidate).toISOString();
}
