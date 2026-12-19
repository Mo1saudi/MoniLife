import AsyncStorage from "@react-native-async-storage/async-storage";
import { METRIC_ORDER, type MetricKey, type MetricsState } from "@/lib/health-metrics";

/**
 * سجل يومي للقراءات عشان نقدر نرسم آخر ٣٠ يوم. بنحفظ يوم واحد لكل تاريخ،
 * وبنسيب آخر ٦٠ يوم بس. كله على الجهاز، مفيش إرسال.
 */
const KEY = "omni-life:metric-history:v1";
export const HISTORY_DAYS = 60;

export type MetricHistoryEntry = {
  date: string;
  values: Partial<Record<MetricKey, number>>;
};

/** تاريخ اليوم بتوقيت المستخدم (مش UTC) — عشان يوم ١٩ يفضل ١٩ حتى بعد نص الليل. */
export function isoDay(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function upsertHistoryEntry(history: MetricHistoryEntry[], entry: MetricHistoryEntry, keepDays = HISTORY_DAYS): MetricHistoryEntry[] {
  const rest = history.filter((row) => row.date !== entry.date);
  const next = [...rest, entry].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return next.slice(-keepDays);
}

export function snapshotFromMetrics(metrics: MetricsState, date = isoDay()): MetricHistoryEntry {
  const values: Partial<Record<MetricKey, number>> = {};
  for (const key of METRIC_ORDER) {
    const value = metrics[key]?.value;
    if (typeof value === "number" && Number.isFinite(value) && value > 0) values[key] = value;
  }
  return { date, values };
}

export async function loadMetricHistory(): Promise<MetricHistoryEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MetricHistoryEntry[];
    return Array.isArray(parsed) ? parsed.filter((row) => typeof row?.date === "string") : [];
  } catch {
    return [];
  }
}

export async function recordMetricSnapshot(metrics: MetricsState, date = isoDay()): Promise<MetricHistoryEntry[]> {
  const history = await loadMetricHistory();
  const next = upsertHistoryEntry(history, snapshotFromMetrics(metrics, date));
  await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}

/** آخر n يوم، مرتّبين من الأقدم للأحدث، مع الأيام اللي مفيش فيها قراية فاضية. */
export function lastDays(history: MetricHistoryEntry[], days: number, today = isoDay()): MetricHistoryEntry[] {
  const end = new Date(`${today}T12:00:00`);
  const rows: MetricHistoryEntry[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = isoDay(new Date(end.getTime() - offset * 86_400_000));
    rows.push(history.find((row) => row.date === date) ?? { date, values: {} });
  }
  return rows;
}

export function seriesFor(history: MetricHistoryEntry[], key: MetricKey, days = 30, today = isoDay()): Array<{ date: string; value: number | null }> {
  return lastDays(history, days, today).map((row) => ({ date: row.date, value: row.values[key] ?? null }));
}
