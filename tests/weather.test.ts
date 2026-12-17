import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
    removeItem: vi.fn(async (key: string) => { store.delete(key); }),
  },
}));

const {
  WEATHER_NO_DATA,
  buildWeatherUrl,
  formatTemperature,
  weatherFromCache,
  weatherKey,
  widgetWeatherText,
} = await import("../lib/weather");

const CAIRO = { latitude: 30.0444, longitude: 31.2357 };
const HOUR = 60 * 60 * 1000;

function answer(temperature: number) {
  return vi.fn(async () => ({ ok: true, json: async () => ({ current: { temperature_2m: temperature } }) }));
}

function offline() {
  return vi.fn(async () => {
    throw new Error("no network");
  });
}

describe("widget temperature", () => {
  beforeEach(() => store.clear());

  it("rounds to the nearest degree with the degree sign, and never invents a number", () => {
    expect(formatTemperature(21.4)).toBe("21°");
    expect(formatTemperature(21.6)).toBe("22°");
    expect(formatTemperature(0)).toBe("0°");
    expect(formatTemperature(-3.2)).toBe("-3°");
    expect(formatTemperature(null)).toBe(WEATHER_NO_DATA);
    expect(formatTemperature(undefined)).toBe(WEATHER_NO_DATA);
    expect(formatTemperature(Number.NaN)).toBe(WEATHER_NO_DATA);
  });

  it("keeps the city and the unit in the cache key", () => {
    expect(weatherKey(30.0444, 31.2357, "c")).toBe("30.04,31.24,c");
    expect(weatherKey(30.0444, 31.2357, "c")).not.toBe(weatherKey(31.2, 29.92, "c"));
    expect(weatherKey(30.0444, 31.2357, "c")).not.toBe(weatherKey(30.0444, 31.2357, "f"));
  });

  it("asks Open-Meteo for the current temperature only, with no key and nothing else", () => {
    const url = buildWeatherUrl(30.0444, 31.2357, "c");
    expect(url).toContain("api.open-meteo.com");
    expect(url).toContain("latitude=30.0444");
    expect(url).toContain("longitude=31.2357");
    expect(url).toContain("current=temperature_2m");
    expect(url).toContain("temperature_unit=celsius");
    expect(url).not.toContain("apikey");
    expect(buildWeatherUrl(30.0444, 31.2357, "f")).toContain("temperature_unit=fahrenheit");
  });

  it("shows a dash for another place, and for a reading older than two hours", () => {
    const now = 1_000 * HOUR;
    const key = weatherKey(CAIRO.latitude, CAIRO.longitude, "c");
    const fresh = { key, text: "21°", at: now - 30 * 60 * 1000 };
    expect(weatherFromCache(fresh, key, now)).toBe("21°");
    expect(weatherFromCache({ ...fresh, at: now - 3 * HOUR }, key, now)).toBe(WEATHER_NO_DATA);
    expect(weatherFromCache(fresh, weatherKey(31.2, 29.92, "c"), now)).toBe(WEATHER_NO_DATA);
    expect(weatherFromCache(null, key, now)).toBe(WEATHER_NO_DATA);
  });

  it("fetches once an hour and reads the cache in between", async () => {
    const now = 2_000 * HOUR;
    const fetcher = answer(21.4);
    expect(await widgetWeatherText(CAIRO, "c", { now, fetcher })).toBe("21°");
    expect(fetcher).toHaveBeenCalledTimes(1);
    const later = answer(28.9);
    expect(await widgetWeatherText(CAIRO, "c", { now: now + 30 * 60 * 1000, fetcher: later })).toBe("21°");
    expect(later).not.toHaveBeenCalled();
    const nextHour = answer(28.9);
    expect(await widgetWeatherText(CAIRO, "c", { now: now + 61 * 60 * 1000, fetcher: nextHour })).toBe("29°");
    expect(nextHour).toHaveBeenCalledTimes(1);
  });

  it("shows a dash when the network is down and there is nothing recent", async () => {
    const now = 3_000 * HOUR;
    expect(await widgetWeatherText(CAIRO, "c", { now, fetcher: offline() })).toBe(WEATHER_NO_DATA);
  });

  it("keeps the last reading while it is still fresh when a later fetch fails", async () => {
    const now = 4_000 * HOUR;
    await widgetWeatherText(CAIRO, "c", { now, fetcher: answer(19.5) });
    expect(await widgetWeatherText(CAIRO, "c", { now: now + 61 * 60 * 1000, fetcher: offline() })).toBe("20°");
    expect(await widgetWeatherText(CAIRO, "c", { now: now + 3 * HOUR, fetcher: offline() })).toBe(WEATHER_NO_DATA);
  });

  it("follows a manual city with no location permission at all", async () => {
    const now = 5_000 * HOUR;
    const alexandria = { latitude: 31.2001, longitude: 29.9187 };
    const fetcher = answer(24.2);
    expect(await widgetWeatherText(alexandria, "c", { now, fetcher })).toBe("24°");
    expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("latitude=31.2001"), expect.anything());
    // A different city is a different reading, not the Cairo one left over from before.
    const cairo = answer(17.8);
    expect(await widgetWeatherText(CAIRO, "c", { now: now + 60_000, fetcher: cairo })).toBe("18°");
    expect(cairo).toHaveBeenCalledTimes(1);
  });
});
