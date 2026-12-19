import type { MetricKey } from "@/lib/health-metrics";

/**
 * تصدير قراءات الصحة في ملف CSV لوحده — يفتح في إكسل وشيتس، ويتشارك مع دكتور.
 * الأعمدة ثابتة بالترتيب، والقيمة الفاضية معناها «مفيش قراية» مش صفر.
 */
export const HEALTH_CSV_COLUMNS: MetricKey[] = ["steps", "pulse", "water", "sleep", "oxygen", "calories", "distance", "workout", "weight"];

export type HealthCsvRow = {
  date: string;
  values: Partial<Record<MetricKey, number | null>>;
};

const HEADER: Record<MetricKey, string> = {
  steps: "steps",
  pulse: "pulse_bpm",
  water: "water_ml",
  sleep: "sleep_hours",
  oxygen: "oxygen_percent",
  calories: "calories",
  distance: "distance_km",
  workout: "workout_minutes",
  weight: "weight_kg",
};

function cell(value: number | null | undefined): string {
  return Number.isFinite(value) && (value as number) > 0 ? String(value) : "";
}

export function buildHealthCsv(rows: HealthCsvRow[]): string {
  const lines = [["date", ...HEALTH_CSV_COLUMNS.map((key) => HEADER[key])].join(",")];
  for (const row of rows) {
    lines.push([row.date, ...HEALTH_CSV_COLUMNS.map((key) => cell(row.values[key]))].join(","));
  }
  return lines.join("\n");
}

export function healthCsvFilename(date: Date): string {
  return `omni-life-health-${date.toISOString().slice(0, 10)}.csv`;
}
