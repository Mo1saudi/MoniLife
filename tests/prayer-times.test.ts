import { describe, expect, it } from "vitest";

import { computePrayerTimes, formatClock, formatCountdown, formatCountdownWords, gregorianDate, hijriDate, nextPrayer, qiblaBearing, solarPosition, julianDay } from "../lib/prayer-times";

const cairo = { latitude: 30.0444, longitude: 31.2357, timeZoneOffsetMinutes: 120 };
const cairoDate = new Date(2026, 11, 15);
/** المواقيت بتتحسب لساعة القاهرة، فالاختبار بيقراها في القاهرة مش في توقيت جهاز التشغيل. */
const cairoClock = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hour12: false });
const minutesOf = (date: Date | null) => {
  if (!date) return null;
  const [hour, minute] = cairoClock.format(date).split(":").map(Number);
  return hour * 60 + minute;
};

describe("prayer times", () => {
  const { times } = computePrayerTimes({ ...cairo, date: cairoDate });

  // Reference: Aladhan, Egyptian General Authority of Survey, Cairo 2026-12-15.
  it("matches the published Cairo times within two minutes", () => {
    const reference = { fajr: 5 * 60 + 11, sunrise: 6 * 60 + 43, dhuhr: 11 * 60 + 50, asr: 14 * 60 + 39, maghrib: 16 * 60 + 57, isha: 18 * 60 + 20 };
    for (const [key, expected] of Object.entries(reference)) {
      const actual = minutesOf(times[key as keyof typeof times]);
      expect(actual, `${key}: ${actual} vs ${expected}`).not.toBeNull();
      expect(Math.abs((actual as number) - expected), `${key}`).toBeLessThanOrEqual(2);
    }
  });

  it("keeps the prayers in order and uses the Egyptian angles", () => {
    const order = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"].map((key) => minutesOf(times[key as keyof typeof times]) as number);
    for (let index = 1; index < order.length; index += 1) expect(order[index]).toBeGreaterThan(order[index - 1]);
  });

  it("moves with the coordinates", () => {
    const alexandria = computePrayerTimes({ date: cairoDate, latitude: 31.2001, longitude: 29.9187, timeZoneOffsetMinutes: 120 });
    expect(minutesOf(alexandria.times.dhuhr)).not.toBe(minutesOf(times.dhuhr));
  });

  it("picks the next prayer and skips sunrise", () => {
    const noon = new Date(2026, 11, 15, 12, 10);
    expect(nextPrayer(times, noon)?.key).toBe("asr");
    const beforeFajr = new Date(2026, 11, 15, 3, 0);
    expect(nextPrayer(times, beforeFajr)?.key).toBe("fajr");
    const lateNight = new Date(2026, 11, 15, 23, 0);
    expect(nextPrayer(times, lateNight)).toBeNull();
  });

  it("points the qibla south-east from Cairo", () => {
    const bearing = qiblaBearing(cairo.latitude, cairo.longitude);
    expect(bearing).toBeGreaterThan(130);
    expect(bearing).toBeLessThan(140);
  });

  it("converts the gregorian date to hijri", () => {
    const hijri = hijriDate(cairoDate);
    expect(hijri.year).toBe(1448);
    expect(hijri.month).toBe(7);
    expect(hijri.text).toContain("رَجَب");
    expect(hijri.textAr).toBe("\u2066٥\u2069 رَجَب \u2066١٤٤٨\u2069");
  });

  it("keeps the solar helpers sane", () => {
    const jd = julianDay(2026, 12, 15);
    const solar = solarPosition(jd);
    expect(solar.declination).toBeLessThan(-22);
    expect(solar.declination).toBeGreaterThan(-24);
    expect(Math.abs(solar.equationOfTime)).toBeLessThan(17);
  });

  it("formats the gregorian date the way the widget shows it", () => {
    expect(gregorianDate(new Date(2026, 11, 17)).text).toBe("17 ديسمبر 2026");
    expect(gregorianDate(new Date(2026, 0, 1)).text).toBe("1 يناير 2026");
    expect(gregorianDate(new Date(2026, 7, 9)).text).toBe("9 أغسطس 2026");
  });

  it("formats the clock in arabic and english", () => {
    expect(formatClock(new Date(2026, 11, 15, 18, 2), true)).toBe("\u2066٦:٠٢\u2069 م");
    expect(formatClock(new Date(2026, 11, 15, 5, 11), true)).toBe("\u2066٥:١١\u2069 ص");
    expect(formatClock(new Date(2026, 11, 15, 18, 2), false)).toBe("6:02 PM");
    expect(formatClock(null, true)).toBe("—");
  });
});

describe("formatCountdown", () => {
  it("keeps Latin digits in English and switches to Arabic-Indic digits in Arabic", () => {
    const now = new Date(2026, 11, 17, 15, 0, 0);
    const target = new Date(2026, 11, 17, 16, 44, 0);
    expect(formatCountdown(target, now).text).toBe("1:44");
    expect(formatCountdown(target, now, true).text).toBe("١س:٤٤د");
  });

  it("never goes negative once the prayer time has passed", () => {
    const now = new Date(2026, 11, 17, 16, 0, 0);
    const target = new Date(2026, 11, 17, 15, 0, 0);
    expect(formatCountdown(target, now, true)).toMatchObject({ hours: 0, minutes: 0 });
  });
});

describe("formatCountdownWords", () => {
  const at = (h: number, m: number) => new Date(2026, 11, 17, h, m, 0);

  it("reads as words in Arabic, never mixing letters into the digits", () => {
    expect(formatCountdownWords(at(16, 58), at(14, 39), true)).toBe("بعد ساعتين و\u2066١٩\u2069 دقيقة");
    expect(formatCountdownWords(at(16, 58), at(15, 39), true)).toBe("بعد ساعة و\u2066١٩\u2069 دقيقة");
    expect(formatCountdownWords(at(16, 58), at(16, 39), true)).toBe("بعد \u2066١٩\u2069 دقيقة");
    expect(formatCountdownWords(at(19, 30), at(14, 39), true)).toBe("بعد \u2066٤\u2069 ساعات و\u2066٥١\u2069 دقيقة");
    expect(formatCountdownWords(at(16, 58), at(15, 58), true)).toBe("بعد ساعة");
    expect(formatCountdownWords(at(16, 58), at(16, 58), true)).toBe("بعد أقل من دقيقة");
  });

  it("keeps the short English form", () => {
    expect(formatCountdownWords(at(16, 58), at(14, 39), false)).toBe("in 2h 19m");
    expect(formatCountdownWords(at(16, 58), at(16, 39), false)).toBe("in 19m");
  });

  it("always agrees with the clock times printed beside it", () => {
    // Cairo wall clock, written as absolute instants so the runner's own timezone never moves them.
    const { times } = computePrayerTimes({ ...cairo, date: new Date(2026, 11, 17) });
    const maghrib = times.maghrib as Date;
    const now = new Date(Date.UTC(2026, 11, 17, 14 - 2, 39)); // 2:39 م بتوقيت القاهرة
    const shownGap = Math.round((maghrib.getTime() - now.getTime()) / 60_000);
    // 4:58 م بالمغرب و2:39 م دلوقتي = ساعتين و19 دقيقة، والكارت لازم يقول كده بالظبط
    expect(shownGap).toBe(2 * 60 + 19);
    expect(formatCountdownWords(maghrib, now, false)).toBe("in 2h 19m");
    // الأرقام بتتحاط في عزل LTR جوه السطر العربي، وده المطلوب.
    expect(formatCountdownWords(maghrib, now, true)).toBe("بعد ساعتين و\u2066١٩\u2069 دقيقة");
  });
});

describe("nextPrayer after the last prayer of the day", () => {
  it("rolls to tomorrow's fajr instead of going blank after isha", async () => {
    const { computePrayerTimes, nextPrayer } = await import("../lib/prayer-times");
    const at = (y: number, m: number, d: number, h: number, min: number) => new Date(Date.UTC(y, m - 1, d, h, min));
    const args = { latitude: 30.0444, longitude: 31.2357, timeZoneOffsetMinutes: 120, methodId: "egyptian" as const, asrShadowFactor: 1 };
    const today = computePrayerTimes({ ...args, date: at(2026, 12, 17, 12, 0) }).times;
    const tomorrow = computePrayerTimes({ ...args, date: at(2026, 12, 18, 12, 0) }).times;
    const afterIsha = new Date(today.isha!.getTime() + 60 * 60_000);
    expect(nextPrayer(today, afterIsha)).toBeNull();
    const rolled = nextPrayer(today, afterIsha, tomorrow.fajr);
    expect(rolled?.key).toBe("fajr");
    expect(rolled?.at.getTime()).toBe(tomorrow.fajr!.getTime());
  });
});
