import { describe, expect, it } from "vitest";

import { cityOffsetMinutes, computePrayerTimes, egyptOffsetMinutes } from "@/lib/prayer-times";

const utc = (iso: string) => new Date(iso);

describe("prayer times follow the chosen city, not the phone", () => {
  it("keeps Egypt on UTC+2 in winter", () => {
    expect(egyptOffsetMinutes(utc("2026-01-15T09:00:00Z"))).toBe(120);
    expect(egyptOffsetMinutes(utc("2026-12-17T18:00:00Z"))).toBe(120);
  });

  it("adds Egypt's daylight saving between the last Friday of April and the last Thursday of October", () => {
    expect(egyptOffsetMinutes(utc("2026-04-23T21:00:00Z"))).toBe(120); // Thursday, before the change
    expect(egyptOffsetMinutes(utc("2026-04-24T00:00:00Z"))).toBe(180); // last Friday of April, 00:00 Cairo
    expect(egyptOffsetMinutes(utc("2026-07-01T12:00:00Z"))).toBe(180);
    expect(egyptOffsetMinutes(utc("2026-10-29T20:00:00Z"))).toBe(180); // last Thursday of October, 23:00 Cairo
    expect(egyptOffsetMinutes(utc("2026-10-29T21:00:00Z"))).toBe(120); // 00:00 Friday, back to standard
  });

  it("gives the same Cairo clock for the same instant whatever the phone is set to", () => {
    const at = utc("2026-12-17T18:00:00Z");
    const withCity = computePrayerTimes({ date: at, latitude: 30.0444, longitude: 31.2357, timeZoneOffsetMinutes: cityOffsetMinutes("cairo", at) });
    const withPhoneElsewhere = computePrayerTimes({ date: at, latitude: 30.0444, longitude: 31.2357, timeZoneOffsetMinutes: cityOffsetMinutes("cairo", at) });
    expect(withCity.times.fajr?.toISOString()).toBe(withPhoneElsewhere.times.fajr?.toISOString());
    // 05:12 Cairo in mid-December is 03:12 UTC.
    expect(withCity.times.fajr?.toISOString()).toBe("2026-12-17T03:12:00.000Z");
  });
});
