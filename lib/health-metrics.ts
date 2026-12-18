import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * أرقام الصحة اللي بتظهر في تاب «الصحة»: خطوات، نبض، مية، نوم.
 *
 * قاعدة محمد (18 ديسمبر 2026): «مفيش بيانات» غير الصفر. الرقم اللي محدش سجّله بيتعرض «مفيش بيانات»
 * مهما كان، والصفر الحقيقي بيتعرض صفر. وكل رقم بيبان مصدره: Health Connect ولا إدخال يدوي.
 */
export type MetricKey = "steps" | "pulse" | "water" | "sleep" | "oxygen" | "calories" | "distance" | "workout" | "weight";

export type MetricSource = "health-connect" | "manual";

export type MetricReading = {
  /** null يعني مفيش بيانات — مش صفر. */
  value: number | null;
  source: MetricSource | null;
  at?: number;
};

export type MetricsState = Record<MetricKey, MetricReading | null>;

export const EMPTY_METRICS: MetricsState = { steps: null, pulse: null, water: null, sleep: null, oxygen: null, calories: null, distance: null, workout: null, weight: null };

/** أول أربعة هي اللي كانت في 1.0.111، والباقي بييجي من الساعة لما تبعتهم. */
export const METRIC_ORDER: MetricKey[] = ["steps", "pulse", "water", "sleep", "oxygen", "calories", "distance", "workout", "weight"];

/** الأنواع اللي الساعة بتسجلها بنفسها (مش إدخال يدوي بطبيعتها). */
export const WATCH_METRICS: MetricKey[] = ["oxygen", "calories", "distance", "workout", "weight"];

export const METRIC_LABELS: Record<MetricKey, { ar: string; en: string }> = {
  steps: { ar: "الخطوات", en: "Steps" },
  pulse: { ar: "النبض", en: "Pulse" },
  water: { ar: "المية", en: "Water" },
  sleep: { ar: "النوم", en: "Sleep" },
  oxygen: { ar: "أكسجين الدم", en: "Blood oxygen" },
  calories: { ar: "السعرات", en: "Calories" },
  distance: { ar: "المسافة", en: "Distance" },
  workout: { ar: "التمرين", en: "Workout" },
  weight: { ar: "الوزن", en: "Weight" },
};

export const NO_DATA = "مفيش بيانات";
export const NO_DATA_EN = "No data";

const KEY = "omni.health.metrics.v1";

/** القيمة بصيغتها المعروضة. الصفر بيرجع «0» عادي، والغياب بيرجع نص «مفيش بيانات». */
export function metricValueText(key: MetricKey, value: number | null): string {
  if (value === null || !Number.isFinite(value)) return NO_DATA;
  switch (key) {
    case "steps":
      return `${Math.round(value)} خطوة`;
    case "pulse":
      return `${Math.round(value)} نبضة/د`;
    case "water":
      return `${(Math.round(value * 10) / 10).toFixed(1)} لتر`;
    case "oxygen":
      return `${Math.round(value)}%`;
    case "calories":
      return `${Math.round(value)} سعرة`;
    case "distance":
      return `${(Math.round(value * 10) / 10).toFixed(1)} كم`;
    case "workout":
      return `${Math.round(value)} دقيقة تمرين`;
    case "weight":
      return `${(Math.round(value * 10) / 10).toFixed(1)} كجم`;
    case "sleep": {
      const minutes = Math.max(0, Math.round(value));
      const hours = Math.floor(minutes / 60);
      const rest = minutes % 60;
      if (hours === 0) return arabicCount(rest, "دقيقة", "دقيقتين", "دقايق");
      const hoursText = arabicCount(hours, "ساعة", "ساعتين", "ساعات");
      if (rest === 0) return hoursText;
      return `${hoursText} و${arabicCount(rest, "دقيقة", "دقيقتين", "دقايق")}`;
    }
    default:
      return NO_DATA;
  }
}

/**
 * الصيغة المضغوطة اللي بتتعرض جوه بطاقة صغيرة: الرقم لوحده، والوحدة في سطر جانبه.
 * الصيغة الطويلة (metricValueText) بتفضل للكلام العادي والنصوص الطويلة.
 */
export function metricTileText(key: MetricKey, value: number | null): string {
  if (value === null || !Number.isFinite(value)) return NO_DATA;
  switch (key) {
    case "steps":
      return String(Math.round(value));
    case "pulse":
      return String(Math.round(value));
    case "water":
      return (Math.round(value * 10) / 10).toFixed(1);
    case "sleep":
      return (Math.round((value / 60) * 10) / 10).toFixed(1);
    case "oxygen":
      return String(Math.round(value));
    case "calories":
      return String(Math.round(value));
    case "distance":
      return (Math.round(value * 10) / 10).toFixed(1);
    case "workout":
      return String(Math.round(value));
    case "weight":
      return (Math.round(value * 10) / 10).toFixed(1);
    default:
      return NO_DATA;
  }
}

/** وحدة القياس اللي بتتعرض جنب الرقم المضغوط. */
export function metricUnitLabel(key: MetricKey, isArabic = true): string {
  switch (key) {
    case "steps":
      return isArabic ? "خطوة" : "steps";
    case "pulse":
      return isArabic ? "نبضة/د" : "bpm";
    case "water":
      return isArabic ? "لتر" : "L";
    case "sleep":
      return isArabic ? "ساعة" : "h";
    case "oxygen":
      return "%";
    case "calories":
      return isArabic ? "سعرة" : "kcal";
    case "distance":
      return isArabic ? "كم" : "km";
    case "workout":
      return isArabic ? "دقيقة" : "min";
    case "weight":
      return isArabic ? "كجم" : "kg";
    default:
      return "";
  }
}

/** صيغة العدد بالعربي: 1 مفرد، 2 مثنى، 3-10 جمع، وأكتر من كده مفرد منصوب. */
function arabicCount(value: number, one: string, two: string, few: string) {
  if (value === 1) return one;
  if (value === 2) return two;
  if (value >= 3 && value <= 10) return `${value} ${few}`;
  return `${value} ${one}`;
}

export function metricSourceLabel(source: MetricSource | null, isArabic = true): string {
  if (source === "health-connect") return isArabic ? "من Health Connect" : "From Health Connect";
  if (source === "manual") return isArabic ? "إدخال يدوي" : "Added by hand";
  return "";
}

export function isMissing(reading: MetricReading | null | undefined): boolean {
  return !reading || reading.value === null || !Number.isFinite(reading.value as number);
}

/**
 * Health Connect بيكسب لما عنده رقم، واليدوي بيكمّل الباقي. رقم مفيش عليه مصدر بيفضل «مفيش بيانات»
 * حتى لو التاني فيه رقم، عشان مايبانش كأنه جاي من مصدر مش هو.
 */
export function mergeMetrics(manual: MetricsState, connected: MetricsState): MetricsState {
  const merged = { ...EMPTY_METRICS };
  for (const key of METRIC_ORDER) {
    const fromConnect = connected[key];
    const fromHand = manual[key];
    if (!isMissing(fromConnect)) merged[key] = fromConnect;
    else if (!isMissing(fromHand)) merged[key] = fromHand;
    else merged[key] = null;
  }
  return merged;
}

export async function loadManualMetrics(): Promise<MetricsState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...EMPTY_METRICS };
    const parsed = JSON.parse(raw) as Partial<MetricsState>;
    const state = { ...EMPTY_METRICS };
    for (const key of METRIC_ORDER) {
      const entry = parsed[key];
      if (entry && typeof entry.value === "number" && Number.isFinite(entry.value)) {
        state[key] = { value: entry.value, source: "manual", at: entry.at };
      }
    }
    return state;
  } catch {
    return { ...EMPTY_METRICS };
  }
}

export async function saveManualMetric(key: MetricKey, value: number | null): Promise<MetricsState> {
  const current = await loadManualMetrics();
  const next: MetricsState = { ...current };
  if (value === null || !Number.isFinite(value)) next[key] = null;
  else next[key] = { value, source: "manual", at: Date.now() };
  await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}

/** بيقرا اللي المستخدم كتبه بإيده ويحوّله لرقم، أو null لو مش رقم. */
export function parseManualInput(key: MetricKey, text: string): number | null {
  const clean = text.replace(/[^\d.,-]/g, "").replace(",", ".");
  if (!clean) return null;
  const value = Number.parseFloat(clean);
  if (!Number.isFinite(value) || value < 0) return null;
  if (key === "pulse" && value > 300) return null;
  if (key === "sleep" && value > 24 * 60) return null;
  if (key === "oxygen" && (value < 50 || value > 100)) return null;
  if (key === "calories" && value > 15000) return null;
  if (key === "distance" && value > 500) return null;
  if (key === "workout" && value > 24 * 60) return null;
  if (key === "weight" && (value < 20 || value > 400)) return null;
  return value;
}
