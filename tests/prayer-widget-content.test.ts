import { describe, expect, it } from "vitest";

import { buildPrayerWidgetContent, WIDGET_DISPLAY_KEYS, WIDGET_PRAYER_KEYS } from "../lib/prayer-widget-content";
import { computePrayerTimes } from "../lib/prayer-times";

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
    cityLabel: "القاهرة",
    tomorrowFajr: tomorrow.times.fajr,
  });
}

describe("prayer widget content", () => {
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
    expect(content.schedule && content.schedule.length).toBe(WIDGET_PRAYER_KEYS.length + 1);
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
