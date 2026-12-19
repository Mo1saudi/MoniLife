import { describe, expect, it } from "vitest";

import { lastDays, seriesFor, snapshotFromMetrics, upsertHistoryEntry } from "../lib/metric-history";
import { EMPTY_METRICS } from "../lib/health-metrics";

describe("metric history", () => {
  it("keeps one row per day and sorts oldest first", () => {
    let history = upsertHistoryEntry([], { date: "2026-12-19", values: { steps: 100 } });
    history = upsertHistoryEntry(history, { date: "2026-12-18", values: { steps: 50 } });
    history = upsertHistoryEntry(history, { date: "2026-12-19", values: { steps: 200 } });
    expect(history.map((row) => row.date)).toEqual(["2026-12-18", "2026-12-19"]);
    expect(history[1].values.steps).toBe(200);
  });

  it("drops readings that are missing instead of storing zero", () => {
    const entry = snapshotFromMetrics({ ...EMPTY_METRICS, steps: { value: 0, source: "manual", at: 1 }, water: { value: 250, source: "manual", at: 1 } });
    expect(entry.values.steps).toBeUndefined();
    expect(entry.values.water).toBe(250);
  });

  it("fills the empty days so the chart keeps its width", () => {
    const rows = lastDays([{ date: "2026-12-19", values: { steps: 10 } }], 3, "2026-12-19");
    expect(rows).toHaveLength(3);
    expect(rows[2].values.steps).toBe(10);
    expect(rows[0].values.steps).toBeUndefined();
  });

  it("returns a null for days without a reading", () => {
    const series = seriesFor([{ date: "2026-12-19", values: { pulse: 70 } }], "pulse", 2, "2026-12-19");
    expect(series.map((point) => point.value)).toEqual([null, 70]);
  });
});
