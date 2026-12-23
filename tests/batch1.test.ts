import { describe, expect, it, vi } from "vitest";

import { buildHealthCsv, HEALTH_CSV_COLUMNS } from "../lib/health-csv";
import { addFastingDay, EMPTY_FASTING_STATE, fastingSummary, setMissedFastingDays } from "../lib/fasting-tracker";
import { buildKhatmaPlan, khatmaProgress, TOTAL_QURAN_PAGES } from "../lib/khatma-plan";
import { monthForecast } from "../lib/month-forecast";
import { normalizeArabic, searchQuran } from "../lib/quran-search";

// نص المصحف بيتحمّل بـrequire لملفات JSON، وvitest مش بيعرف مسار @/assets — فبنحط عيّنة.
vi.mock("../lib/quran-data", () => ({
  QURAN_INDEX: [
    { id: 1, name: "سُورَةُ الفَاتِحَةِ", ayahCount: 7 },
    { id: 112, name: "سُورَةُ الإِخۡلَاصِ", ayahCount: 4 },
  ],
  surahAyahs: (id: number) =>
    id === 1
      ? [
          { n: "1", t: "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ" },
          { n: "2", t: "ٱلۡحَمۡدُ لِلَّهِ رَبِّ ٱلۡعَٰلَمِينَ" },
        ]
      : [{ n: "1", t: "قُلۡ هُوَ ٱللَّهُ أَحَدٌ" }],
}));

describe("health csv", () => {
  it("writes a fixed header and leaves missing readings empty, not zero", () => {
    const csv = buildHealthCsv([{ date: "2026-12-19", values: { steps: 4200, water: null, pulse: 0 } }]);
    const [header, row] = csv.split("\n");
    expect(header.split(",")).toEqual(["date", ...HEALTH_CSV_COLUMNS.map((key) => expect.any(String))] as never);
    expect(row.startsWith("2026-12-19,4200,")).toBe(true);
    expect(row).not.toContain(",0,");
  });

  it("keeps one line per day", () => {
    const csv = buildHealthCsv([
      { date: "2026-12-18", values: { steps: 1000 } },
      { date: "2026-12-19", values: { steps: 2000 } },
    ]);
    expect(csv.split("\n")).toHaveLength(3);
  });
});

describe("fasting tracker", () => {
  it("counts days by kind and one entry per date", () => {
    let state = addFastingDay(EMPTY_FASTING_STATE, "2026-12-18", "voluntary");
    state = addFastingDay(state, "2026-12-18", "makeup");
    state = addFastingDay(state, "2026-12-19", "voluntary");
    const summary = fastingSummary(state);
    expect(summary.voluntary).toBe(1);
    expect(summary.makeup).toBe(1);
  });

  it("shows how much make-up is left", () => {
    let state = setMissedFastingDays(EMPTY_FASTING_STATE, 5);
    state = addFastingDay(state, "2026-12-19", "makeup");
    expect(fastingSummary(state).remainingMakeup).toBe(4);
  });
});

describe("khatma plan", () => {
  it("turns a 20-day khatma into 31 pages a day", () => {
    const plan = buildKhatmaPlan("2026-12-01", 20);
    expect(plan.dailyPages).toBe(Math.ceil(TOTAL_QURAN_PAGES / 20));
    const progress = khatmaProgress(plan, 0, "2026-12-01");
    expect(progress.daysLeft).toBe(20);
  });

  it("marks you ahead when you read more than the daily target", () => {
    const plan = buildKhatmaPlan("2026-12-01", 20);
    const progress = khatmaProgress(plan, 100, "2026-12-03");
    expect(progress.targetToday).toBe(93);
    expect(progress.delta).toBe(7);
    expect(progress.onTrack).toBe(true);
  });

  it("finishes at 604 pages", () => {
    const progress = khatmaProgress(buildKhatmaPlan("2026-12-01", 20), TOTAL_QURAN_PAGES, "2026-12-20");
    expect(progress.finished).toBe(true);
    expect(progress.remainingPages).toBe(0);
  });
});

describe("month forecast", () => {
  it("projects the month from the daily average", () => {
    const forecast = monthForecast({ spent: 1000, dayOfMonth: 10, daysInMonth: 30, budget: 5000 });
    expect(forecast.projectedTotal).toBe(3000);
    expect(forecast.status).toBe("safe");
  });

  it("flags a month heading over budget", () => {
    const forecast = monthForecast({ spent: 4000, dayOfMonth: 10, daysInMonth: 30, budget: 5000 });
    expect(forecast.projectedTotal).toBe(12000);
    expect(forecast.status).toBe("over");
  });

  it("has no status without a budget", () => {
    expect(monthForecast({ spent: 500, dayOfMonth: 5, daysInMonth: 30, budget: 0 }).status).toBe("no-budget");
  });
});

describe("quran search", () => {
  it("ignores diacritics and alef shapes", () => {
    expect(normalizeArabic("ٱلۡحَمۡدُ")).toBe(normalizeArabic("الحمد"));
  });

  it("finds a known ayah by text", () => {
    const result = searchQuran("الحمد لله رب العالمين", 5);
    expect(result.matches[0]?.surahId).toBe(1);
    expect(result.matches[0]?.ayahNumber).toBe(2);
  });

  it("returns nothing for a one-letter query", () => {
    expect(searchQuran("ا").matches).toHaveLength(0);
  });
});
