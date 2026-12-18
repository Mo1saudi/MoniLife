import { describe, expect, it } from "vitest";

import { buildPrayerWidgetContent, orderPrayerRows, WIDGET_DISPLAY_KEYS, WIDGET_PRAYER_KEYS } from "../lib/prayer-widget-content";
import { computePrayerTimes, nextPrayer } from "../lib/prayer-times";

const cairo = { latitude: 30.0444, longitude: 31.2357, timeZoneOffsetMinutes: 120 };

/** The widget is built for Cairo wall-clock time, so the test pins "now" in Cairo (UTC+2) not in the runner's zone. */
function contentAt(hour: number, minute = 0) {
  const now = new Date(Date.UTC(2026, 11, 15, hour - 2, minute));
  const today = computePrayerTimes({ ...cairo, date: now });
  const tomorrow = computePrayerTimes({ ...cairo, date: new Date(2026, 11, 16) });
  return buildPrayerWidgetContent({
    times: today.times,
    now,
    hijri: { textAr: "٥ رجب ١٤٤٨" },
    gregorian: "17 ديسمبر 2026",
    cityLabel: "القاهرة",
    tomorrowFajr: tomorrow.times.fajr,
  });
}

describe("prayer widget content", () => {
  it("carries the gregorian date next to the hijri one", () => {
    const content = contentAt(9);
    expect(content.gregorian).toBe("17 ديسمبر 2026");
    expect(content.hijri).toBe("٥ رجب ١٤٤٨");
  });

  it("carries the real times, not blanks", () => {
    const content = contentAt(9);
    expect(content.city).toBe("القاهرة");
    // The widget draws all six rows by default, sunrise included; the schedule still holds five.
    expect(content.prayers).toHaveLength(WIDGET_DISPLAY_KEYS.length);
    for (const prayer of content.prayers) {
      expect(prayer.name).not.toBe("");
      expect(prayer.time).not.toBe("—");
      expect(prayer.time).toMatch(/[0-9٠-٩]/);
    }
    expect(content.nextName).not.toBe("—");
    expect(content.countdown).toMatch(/^[0-9]+:[0-9]{2}$/);
  });

  it("names the next prayer for the moment it was built", () => {
    expect(contentAt(9).nextName).toBe("الظهر");
    expect(contentAt(13).nextName).toBe("العصر");
    expect(contentAt(15).nextName).toBe("المغرب");
    expect(contentAt(19).nextName).toBe("الفجر");
  });

  it("ships a schedule the widget can count down from on its own", () => {
    const content = contentAt(19);
    expect(content.schedule && content.schedule.length).toBe(WIDGET_DISPLAY_KEYS.length + 1);
    const times = (content.schedule ?? []).map((entry) => entry.at);
    expect(times).toEqual([...times].sort((left, right) => left - right));
    const fajrEntries = (content.schedule ?? []).filter((entry) => entry.key === "fajr");
    expect(fajrEntries).toHaveLength(2);
    expect(fajrEntries[1].at).toBeGreaterThan(fajrEntries[0].at);
  });

  it("still counts down after isha by pointing at tomorrow's fajr", () => {
    const content = contentAt(23, 30);
    const now = new Date(Date.UTC(2026, 11, 15, 23 - 2, 30)).getTime();
    const upcoming = (content.schedule ?? []).find((entry) => entry.at > now);
    expect(upcoming?.name).toBe("الفجر");
  });
});

describe("the countdown follows the rows the widget draws", () => {
  // 5:12 Cairo: fajr (5:11) has just gone, sunrise (6:43) is next in the row.
  it("counts down to sunrise after fajr, not to dhuhr", () => {
    const content = contentAt(5, 40);
    expect(content.nextName).toBe("الشروق");
    expect(content.prayers.find((item) => item.next)?.name).toBe("الشروق");
  });

  it("still reports the next prayer for notifications, sunrise excluded", () => {
    const now = new Date(Date.UTC(2026, 11, 15, 5 - 2, 40));
    const today = computePrayerTimes({ ...cairo, date: now });
    expect(nextPrayer(today.times, now)?.key).toBe("dhuhr");
  });

  it("keeps every instant absolute, so a device in another zone reads the same countdown", () => {
    const now = new Date(Date.UTC(2026, 11, 15, 5 - 2, 40));
    const content = contentAt(5, 40);
    const next = (content.schedule ?? []).find((entry) => entry.at > now.getTime());
    expect(next?.name).toBe("الشروق");
    const remaining = Math.round(((next?.at ?? 0) - now.getTime()) / 60000);
    expect(remaining).toBeGreaterThan(55);
    expect(remaining).toBeLessThan(70);
  });
});

describe("prayer widget row order", () => {
  const ARABIC_ORDER = ["الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء"];

  it("keeps the five prayers in their fixed order even when the stored order is scrambled", () => {
    const scrambled = ["isha", "maghrib", "asr", "dhuhr", "sunrise", "fajr"] as never[];
    expect(orderPrayerRows(scrambled)).toEqual(WIDGET_DISPLAY_KEYS);
  });

  it("hides what is switched off without ever reordering the rest", () => {
    expect(orderPrayerRows(["isha", "fajr", "dhuhr"] as never[])).toEqual(["fajr", "dhuhr", "isha"]);
  });

  it("falls back to the full order when the stored list is empty", () => {
    expect(orderPrayerRows([] as never[])).toEqual(WIDGET_DISPLAY_KEYS);
  });

  it("draws the rows in reading order and highlights exactly the next one", () => {
    const now = new Date(Date.UTC(2026, 11, 15, 9 - 2, 0));
    const today = computePrayerTimes({ ...cairo, date: now });
    const content = buildPrayerWidgetContent({
      times: today.times,
      now,
      cityLabel: "القاهرة",
      order: ["isha", "maghrib", "asr", "dhuhr", "sunrise", "fajr"] as never[],
    });
    expect(content.prayers.map((row) => row.name)).toEqual(ARABIC_ORDER);
    const highlighted = content.prayers.filter((row) => row.next);
    expect(highlighted).toHaveLength(1);
    // 9am in Cairo: fajr and sunrise are behind us, so dhuhr is the next row on the list.
    expect(highlighted[0].name).toBe("الظهر");
    expect(content.nextName).toBe("الظهر");
  });
});
