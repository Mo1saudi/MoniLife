/**
 * Prayer times computed on the device from the user's coordinates.
 *
 * No prayer API is called, so the coordinates never leave the phone and the times still work
 * offline. The solar position follows the NOAA equations (accurate to about a minute at Egyptian
 * latitudes) and the default method is the Egyptian General Authority of Survey (Fajr 19.5,
 * Isha 17.5) that the country's mosques use.
 */
export type PrayerKey = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";

export type PrayerMethod = { id: string; ar: string; en: string; fajrAngle: number; ishaAngle: number };

export const PRAYER_METHODS: ReadonlyArray<PrayerMethod> = [
  { id: "egypt", ar: "الهيئة المصرية العامة للمساحة", en: "Egyptian General Authority of Survey", fajrAngle: 19.5, ishaAngle: 17.5 },
  { id: "mwl", ar: "رابطة العالم الإسلامي", en: "Muslim World League", fajrAngle: 18, ishaAngle: 17 },
  { id: "umm_al_qura", ar: "أم القرى", en: "Umm al-Qura", fajrAngle: 18.5, ishaAngle: 18.5 },
  { id: "karachi", ar: "جامعة العلوم الإسلامية بكراتشي", en: "University of Islamic Sciences, Karachi", fajrAngle: 18, ishaAngle: 18 },
];

export const DEFAULT_PRAYER_METHOD_ID = "egypt";
export const PRAYER_LABELS: Record<PrayerKey, { ar: string; en: string }> = {
  fajr: { ar: "الفجر", en: "Fajr" },
  sunrise: { ar: "الشروق", en: "Sunrise" },
  dhuhr: { ar: "الظهر", en: "Dhuhr" },
  asr: { ar: "العصر", en: "Asr" },
  maghrib: { ar: "المغرب", en: "Maghrib" },
  isha: { ar: "العشاء", en: "Isha" },
};

const DEG = Math.PI / 180;

function toRadians(value: number) {
  return value * DEG;
}

function toDegrees(value: number) {
  return value / DEG;
}

function normalizeDegrees(value: number) {
  const wrapped = value % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/** Julian day for a UTC calendar date at 00:00. */
export function julianDay(year: number, month: number, day: number) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

type Solar = { declination: number; equationOfTime: number };

/** Solar declination (degrees) and equation of time (minutes) at a Julian day. */
export function solarPosition(jd: number): Solar {
  const n = jd - 2451545.0;
  const meanLongitude = normalizeDegrees(280.46 + 0.9856474 * n);
  const meanAnomaly = normalizeDegrees(357.528 + 0.9856003 * n);
  const eclipticLongitude = meanLongitude + 1.915 * Math.sin(toRadians(meanAnomaly)) + 0.02 * Math.sin(toRadians(2 * meanAnomaly));
  const obliquity = 23.439 - 0.0000004 * n;
  const declination = toDegrees(Math.asin(Math.sin(toRadians(obliquity)) * Math.sin(toRadians(eclipticLongitude))));
  const rightAscension = toDegrees(Math.atan2(Math.cos(toRadians(obliquity)) * Math.sin(toRadians(eclipticLongitude)), Math.cos(toRadians(eclipticLongitude))));
  let equationOfTime = meanLongitude - rightAscension;
  while (equationOfTime > 180) equationOfTime -= 360;
  while (equationOfTime < -180) equationOfTime += 360;
  return { declination, equationOfTime: equationOfTime * 4 };
}

function hourAngleForAltitude(altitude: number, latitude: number, declination: number) {
  const cosH = (Math.sin(toRadians(altitude)) - Math.sin(toRadians(latitude)) * Math.sin(toRadians(declination))) / (Math.cos(toRadians(latitude)) * Math.cos(toRadians(declination)));
  if (cosH > 1 || cosH < -1) return null;
  return toDegrees(Math.acos(cosH)) / 15;
}

export type PrayerTimesInput = {
  date: Date;
  latitude: number;
  longitude: number;
  /** Offset of the local clock from UTC in minutes, e.g. 120 for Cairo in winter. */
  timeZoneOffsetMinutes: number;
  methodId?: string;
  /** Shafi (shadow factor 1) by default; Hanafi uses 2. */
  asrShadowFactor?: number;
};

export type PrayerTimes = { times: Record<PrayerKey, Date | null>; method: PrayerMethod };

export function computePrayerTimes({ date, latitude, longitude, timeZoneOffsetMinutes, methodId = DEFAULT_PRAYER_METHOD_ID, asrShadowFactor = 1 }: PrayerTimesInput): PrayerTimes {
  const method = PRAYER_METHODS.find((item) => item.id === methodId) ?? PRAYER_METHODS[0];
  // The calendar day is read in the city's own clock, never the phone's: a phone in Tokyo must
  // still get Cairo's day, and only the city's offset decides where that day starts.
  const cityDay = new Date(date.getTime() + timeZoneOffsetMinutes * 60_000);
  const year = cityDay.getUTCFullYear();
  const month = cityDay.getUTCMonth();
  const day = cityDay.getUTCDate();
  const jd = julianDay(year, month + 1, day);
  const { declination, equationOfTime } = solarPosition(jd + 0.5 - timeZoneOffsetMinutes / 1440);
  const noonUtc = 12 + timeZoneOffsetMinutes / 60 - longitude / 15 - equationOfTime / 60;
  const toDate = (hours: number) => {
    const base = Date.UTC(year, month, day, 0, 0, 0);
    const minutes = Math.round(hours * 60);
    return new Date(base + minutes * 60_000 - timeZoneOffsetMinutes * 60_000);
  };
  const asrAltitude = toDegrees(Math.atan(1 / (asrShadowFactor + Math.tan(toRadians(Math.abs(latitude - declination))))));

  const fajrAngle = hourAngleForAltitude(-method.fajrAngle, latitude, declination);
  const sunriseAngle = hourAngleForAltitude(-0.833, latitude, declination);
  const asrAngle = hourAngleForAltitude(asrAltitude, latitude, declination);
  const sunsetAngle = sunriseAngle;
  const ishaAngle = hourAngleForAltitude(-method.ishaAngle, latitude, declination);

  const times: Record<PrayerKey, Date | null> = {
    fajr: fajrAngle === null ? null : toDate(noonUtc - fajrAngle),
    sunrise: sunriseAngle === null ? null : toDate(noonUtc - sunriseAngle),
    dhuhr: toDate(noonUtc + 1 / 60),
    asr: asrAngle === null ? null : toDate(noonUtc + asrAngle),
    maghrib: sunsetAngle === null ? null : toDate(noonUtc + sunsetAngle),
    isha: ishaAngle === null ? null : toDate(noonUtc + ishaAngle),
  };
  return { times, method };
}

const ORDER: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

/** The next prayer after `now`, rolling to tomorrow's Fajr when the day's prayers are done. */
export function nextPrayer(times: Record<PrayerKey, Date | null>, now: Date, tomorrowFajr?: Date | null): { key: PrayerKey; at: Date } | null {
  for (const key of ORDER) {
    const at = times[key];
    if (key === "sunrise") continue;
    if (at && at.getTime() > now.getTime()) return { key, at };
  }
  // بعد العشاء مفيش صلاة النهاردة، فالكارت لازم يعدّ لفجر بكرة بدل ما يفضل بشرطة.
  return tomorrowFajr ? { key: "fajr", at: tomorrowFajr } : null;
}

/** Countdown text; the digits follow the interface language so they match the prayer times beside them. */
export function formatCountdown(target: Date, now: Date, isArabic = false) {
  const totalMinutes = Math.max(0, Math.round((target.getTime() - now.getTime()) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const latinMinutes = String(minutes).padStart(2, "0");
  const h = isArabic ? arabicDigits(hours) : String(hours);
  const m = isArabic ? arabicDigits(latinMinutes) : latinMinutes;
  return { hours, minutes, text: isArabic ? `${h}س:${m}د` : `${h}:${m}` };
}

function minutesWord(minutes: number) {
  if (minutes === 1) return "دقيقة";
  if (minutes === 2) return "دقيقتين";
  if (minutes <= 10) return `${ltrNumber(arabicDigits(minutes))} دقائق`;
  return `${ltrNumber(arabicDigits(minutes))} دقيقة`;
}

function hoursWord(hours: number) {
  if (hours === 1) return "ساعة";
  if (hours === 2) return "ساعتين";
  if (hours <= 10) return `${ltrNumber(arabicDigits(hours))} ساعات`;
  return `${ltrNumber(arabicDigits(hours))} ساعة`;
}

/**
 * The countdown as words: «بعد ساعة و١٩ دقيقة». Letters and digits mixed in one run («١س:١٩د»)
 * interleave under bidi and read as noise, which is why the card never uses that form.
 */
export function formatCountdownWords(target: Date, now: Date, isArabic = false, withPrefix = true) {
  const totalMinutes = Math.max(0, Math.round((target.getTime() - now.getTime()) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (!isArabic) {
    const body = totalMinutes === 0 ? "under a minute" : hours === 0 ? `${minutes}m` : minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
    return withPrefix ? `in ${body}` : body;
  }
  // A conjunction between two isolated numbers reads as «25و» at small sizes, so a countdown with
  // both hours and minutes is written as a clock: «بعد 7:25 ساعة» leaves nothing to misread.
  const clockBody = `${ltrNumber(`${hours}:${String(minutes).padStart(2, "0")}`)} ساعة`;
  const body = totalMinutes === 0 ? "أقل من دقيقة" : hours === 0 ? minutesWord(minutes) : minutes === 0 ? hoursWord(hours) : clockBody;
  return withPrefix ? `بعد ${body}` : body;
}

/**
 * The offset the prayer clock is read in. Mohamed's rule (Dec 17, 2026): the times follow the
 * city he chose, not the phone's timezone, so travelling never shifts Cairo's times by the
 * difference. Every place the app offers is Egyptian, so the city offset is Egypt's, with its
 * daylight-saving rule: UTC+2, and UTC+3 from the last Friday of April to the last Thursday of
 * October.
 */
export function egyptOffsetMinutes(date: Date): number {
  const year = date.getUTCFullYear();
  const lastFriday = (month: number) => {
    const last = new Date(Date.UTC(year, month + 1, 0));
    const back = (last.getUTCDay() - 5 + 7) % 7;
    return last.getUTCDate() - back;
  };
  // DST starts 00:00 Cairo on the last Friday of April (UTC+2 before the change).
  const start = Date.UTC(year, 3, lastFriday(3)) - 120 * 60_000;
  // DST ends 24:00 Cairo on the last Thursday of October, which is 00:00 Friday (UTC+3 before it).
  const end = Date.UTC(year, 9, lastFriday(9)) - 180 * 60_000;
  const at = date.getTime();
  return at >= start && at < end ? 180 : 120;
}

/** City offset when a city is selected; the device offset only when the app has no city at all. */
export function cityOffsetMinutes(placeId: string | null | undefined, date: Date): number {
  return placeId ? egyptOffsetMinutes(date) : -date.getTimezoneOffset();
}

/** Great-circle bearing from a point to the Kaaba, in degrees clockwise from true north. */
export function qiblaBearing(latitude: number, longitude: number) {
  const kaabaLat = 21.4225;
  const kaabaLon = 39.8262;
  const deltaLon = toRadians(kaabaLon - longitude);
  const y = Math.sin(deltaLon);
  const x = Math.cos(toRadians(latitude)) * Math.tan(toRadians(kaabaLat)) - Math.sin(toRadians(latitude)) * Math.cos(deltaLon);
  return normalizeDegrees(toDegrees(Math.atan2(y, x)));
}

const GREGORIAN_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/**
 * التاريخ الميلادي بالشكل اللي محمد طلبه: «17 ديسمبر 2026» — اليوم والسنة بأرقام إنجليزي
 * والشهر بالعربي، جنب الهجري مش بدله.
 */
export function gregorianDate(date: Date) {
  const day = date.getDate();
  const monthName = GREGORIAN_MONTHS[date.getMonth()] ?? "";
  const year = date.getFullYear();
  return { day, monthName, year, text: `${day} ${monthName} ${year}` };
}

const HIJRI_MONTHS = ["مُحَرَّم", "صَفَر", "رَبيع الأوَّل", "رَبيع الآخِر", "جُمادى الأولى", "جُمادى الآخرة", "رَجَب", "شَعْبان", "رَمَضـــان", "شَوَّال", "ذُو القَعْدة", "ذُو الحِجَّة"];

/** Tabular (Kuwaiti algorithm) Hijri date; it can differ by a day from local moon sighting. */
export function hijriDate(date: Date, adjustmentDays = 0) {
  const jd = Math.floor(julianDay(date.getFullYear(), date.getMonth() + 1, date.getDate()) + adjustmentDays) + 1;
  const l0 = jd - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  const monthName = HIJRI_MONTHS[month - 1] ?? "";
  return { day, month, year, monthName, text: `${day} ${monthName} ${year}`, textAr: `${ltrNumber(arabicDigits(day))} ${monthName} ${ltrNumber(arabicDigits(year))}` };
}

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

/**
 * Numbers are Latin in every screen, Arabic copy or not (Mohamed, Dec 17, 2026: «خلي الأرقام
 * إنجليزي»). The helper keeps its name so the call sites read the same, and returns the value
 * untouched: the only digits the app draws are 0-9.
 */
export function arabicDigits(value: string | number) {
  return String(value);
}

/** Digits isolated left-to-right, so a number inside an Arabic sentence keeps its order. */
export function ltrNumber(value: string | number) {
  return `\u2066${value}\u2069`;
}

/** The same clock with Latin digits and the Arabic meridiem, which is what the widget shows. */
export function formatClockLatin(date: Date | null) {
  if (!date) return "—";
  const hours24 = date.getHours();
  const hours = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes} ${hours24 < 12 ? "ص" : "م"}`;
}

export function formatClock(date: Date | null, isArabic: boolean) {
  if (!date) return isArabic ? "—" : "—";
  const hours24 = date.getHours();
  const hours = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");
  if (!isArabic) return `${hours}:${minutes} ${hours24 < 12 ? "AM" : "PM"}`;
  return `${ltrNumber(`${arabicDigits(hours)}:${arabicDigits(minutes)}`)} ${hours24 < 12 ? "ص" : "م"}`;
}
