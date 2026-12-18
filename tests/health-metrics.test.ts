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
  EMPTY_METRICS,
  isMissing,
  loadManualMetrics,
  mergeMetrics,
  metricSourceLabel,
  metricTileText,
  metricUnitLabel,
  metricValueText,
  parseManualInput,
  saveManualMetric,
} = await import("../lib/health-metrics");

describe("health numbers", () => {
  beforeEach(() => store.clear());

  it("says «مفيش بيانات» when nothing recorded it, and shows a real zero as zero", () => {
    expect(metricValueText("steps", null)).toBe("مفيش بيانات");
    expect(metricValueText("water", null)).toBe("مفيش بيانات");
    expect(metricValueText("steps", 0)).toBe("0 خطوة");
    expect(metricValueText("water", 0)).toBe("0.0 لتر");
    expect(metricValueText("sleep", 0)).toBe("0 دقيقة");
    expect(metricValueText("steps", 7421)).toBe("7421 خطوة");
    expect(metricValueText("pulse", 68.4)).toBe("68 نبضة/د");
    expect(metricValueText("water", 1.24)).toBe("1.2 لتر");
    expect(metricValueText("sleep", 440)).toBe("7 ساعات و20 دقيقة");
    expect(metricValueText("sleep", 120)).toBe("ساعتين");
    expect(metricValueText("sleep", 60)).toBe("ساعة");
    expect(metricValueText("sleep", 45)).toBe("45 دقيقة");
    expect(metricValueText("sleep", 122)).toBe("ساعتين ودقيقتين");
    expect(metricValueText("sleep", 720)).toBe("12 ساعة");

    expect(metricTileText("steps", null)).toBe("مفيش بيانات");
    expect(metricTileText("steps", 0)).toBe("0");
    expect(metricTileText("steps", 7421.6)).toBe("7422");
    expect(metricTileText("pulse", 68.4)).toBe("68");
    expect(metricTileText("water", 1.24)).toBe("1.2");
    expect(metricTileText("sleep", 440)).toBe("7.3");
    expect(metricTileText("sleep", 45)).toBe("0.8");
    expect(metricUnitLabel("steps")).toBe("خطوة");
    expect(metricUnitLabel("sleep")).toBe("ساعة");
    expect(metricUnitLabel("water", false)).toBe("L");
  });

  it("never turns a missing number into a number", () => {
    expect(isMissing(null)).toBe(true);
    expect(isMissing({ value: null, source: null })).toBe(true);
    expect(isMissing({ value: 0, source: "manual" })).toBe(false);
    expect(isMissing({ value: 12, source: "health-connect" })).toBe(false);
  });

  it("names the source of each number", () => {
    expect(metricSourceLabel("health-connect")).toBe("من Health Connect");
    expect(metricSourceLabel("manual")).toBe("إدخال يدوي");
    expect(metricSourceLabel(null)).toBe("");
  });

  it("prefers Health Connect and fills the rest from what the user typed", () => {
    const manual = { ...EMPTY_METRICS, steps: { value: 3000, source: "manual" as const }, water: { value: 1.5, source: "manual" as const } };
    const connected = { ...EMPTY_METRICS, steps: { value: 8421, source: "health-connect" as const } };
    const merged = mergeMetrics(manual, connected);
    expect(merged.steps?.value).toBe(8421);
    expect(merged.steps?.source).toBe("health-connect");
    expect(merged.water?.value).toBe(1.5);
    expect(merged.water?.source).toBe("manual");
    expect(merged.pulse).toBeNull();
    expect(merged.sleep).toBeNull();
  });

  it("keeps a number with no source out of the way instead of passing it off as real", () => {
    const merged = mergeMetrics({ ...EMPTY_METRICS }, { ...EMPTY_METRICS, pulse: { value: null, source: "health-connect" } });
    expect(merged.pulse).toBeNull();
  });

  it("saves a manual number and reads it back", async () => {
    await saveManualMetric("steps", 5000);
    await saveManualMetric("sleep", 390);
    const stored = await loadManualMetrics();
    expect(stored.steps).toEqual({ value: 5000, source: "manual", at: expect.any(Number) });
    expect(stored.sleep?.value).toBe(390);
    expect(stored.pulse).toBeNull();
    await saveManualMetric("steps", null);
    expect((await loadManualMetrics()).steps).toBeNull();
  });

  it("reads typed numbers and refuses nonsense", () => {
    expect(parseManualInput("steps", "7421")).toBe(7421);
    expect(parseManualInput("water", "1,5")).toBe(1.5);
    expect(parseManualInput("pulse", "٦٨")).toBeNull();
    expect(parseManualInput("steps", "")).toBeNull();
    expect(parseManualInput("steps", "abc")).toBeNull();
    expect(parseManualInput("pulse", "-4")).toBeNull();
    expect(parseManualInput("pulse", "400")).toBeNull();
    expect(parseManualInput("sleep", "2000")).toBeNull();
  });
});
