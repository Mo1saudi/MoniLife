import { Platform } from "react-native";

import { EMPTY_METRICS, METRIC_ORDER, type MetricKey, type MetricsState } from "@/lib/health-metrics";
import { summarizeSleep, type SleepSummary } from "@/lib/sleep-summary";

/**
 * Health Connect: قراءة بس، وكل نوع إذن لوحده. الأنواع اللي بتتقرا: خطوات، نبض، مية، نوم،
 * أكسجين الدم، سعرات، مسافة، تمرين، وزن — يعني اللي الساعة بتبعته فعلًا مش الخطوات بس.
 *
 * قواعد محمد (18 ديسمبر 2026): كل حاجة على الجهاز — مفيش أي إرسال لبيانات صحية لأي سيرفر ولا AI
 * ولا تحليلات. الأرقام بتتقرا على الموبايل وبتتعرض في التطبيق وخلاص.
 *
 * المكتبة بتتحمّل وقت الاستخدام مش وقت فتح التطبيق، عشان أي جهاز من غير Health Connect يفتح عادي.
 */
export type HealthConnectStatus = "unavailable" | "not-connected" | "partial" | "connected";

export type HealthConnectInfo = {
  status: HealthConnectStatus;
  /** الأنواع اللي المستخدم وافق عليها فعلًا. */
  granted: MetricKey[];
  /** الأنواع اللي لسه ناقصة، عشان الشاشة تقول للمستخدم إيه اللي ممكن يزوّده. */
  missing: MetricKey[];
};

/** المكتبة بتستقبل أذونات ككائنات (نوع + قراءة/كتابة)، مش أسماء صلاحيات كنصوص. */
export type HealthPermission = { accessType: "read"; recordType: "Steps" | "HeartRate" | "Hydration" | "SleepSession" | "OxygenSaturation" | "TotalCaloriesBurned" | "Distance" | "ExerciseSession" | "Weight" };

export const METRIC_PERMISSIONS: Record<MetricKey, HealthPermission> = {
  steps: { accessType: "read", recordType: "Steps" },
  pulse: { accessType: "read", recordType: "HeartRate" },
  water: { accessType: "read", recordType: "Hydration" },
  sleep: { accessType: "read", recordType: "SleepSession" },
  oxygen: { accessType: "read", recordType: "OxygenSaturation" },
  calories: { accessType: "read", recordType: "TotalCaloriesBurned" },
  distance: { accessType: "read", recordType: "Distance" },
  workout: { accessType: "read", recordType: "ExerciseSession" },
  weight: { accessType: "read", recordType: "Weight" },
};

const RECORD_TO_METRIC: Record<string, MetricKey> = {
  Steps: "steps",
  HeartRate: "pulse",
  Hydration: "water",
  SleepSession: "sleep",
  OxygenSaturation: "oxygen",
  TotalCaloriesBurned: "calories",
  Distance: "distance",
  ExerciseSession: "workout",
  Weight: "weight",
};

type HealthConnectModule = {
  getSdkStatus: () => Promise<number>;
  initialize: (providerPackageName?: string) => Promise<boolean>;
  requestPermission: (permissions: HealthPermission[]) => Promise<{ recordType?: string; accessType?: string }[]>;
  getGrantedPermissions: () => Promise<{ recordType?: string; accessType?: string }[]>;
  openHealthConnectSettings: () => void;
  readRecords: (recordType: string, options: Record<string, unknown>) => Promise<{ records: Record<string, unknown>[] }>;
  aggregateRecord: (request: Record<string, unknown>) => Promise<Record<string, unknown>>;
};

/** SDK_AVAILABLE في المكتبة = 3. أي قيمة تانية معناها إن Health Connect مش متاح على الجهاز. */
const SDK_AVAILABLE = 3;

/** رقم إصدار أندرويد على الجهاز، و0 لو مش أندرويد أو الرقم مش مفهوم. */
function androidApiLevel(): number {
  if (Platform.OS !== "android") return 0;
  const raw = Platform.Version as unknown;
  const value = typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
  return Number.isFinite(value) ? value : 0;
}

function loadModule(): HealthConnectModule | null {
  // المكتبة نفسها بتطلب أندرويد 8 (API 26)، والتطبيق بيركب من أندرويد 7.
  // فمبنلمسهاش خالص على الأجهزة الأقدم بدل ما نجرب ونستنى استثناء.
  if (androidApiLevel() < 26) return null;
  try {
    // require وقت الاستخدام: أي جهاز أو بيئة اختبار من غير الموديول مابتقعش.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("react-native-health-connect") as HealthConnectModule;
    return mod ?? null;
  } catch {
    return null;
  }
}

function grantedKeys(permissions: { recordType?: string; accessType?: string }[]): MetricKey[] {
  const granted = new Set<MetricKey>();
  for (const item of permissions) {
    const key = RECORD_TO_METRIC[item?.recordType ?? ""];
    if (key && (item?.accessType ?? "read") === "read") granted.add(key);
  }
  return METRIC_ORDER.filter((key) => granted.has(key));
}

function describe(granted: MetricKey[], available: boolean): HealthConnectInfo {
  if (!available) return { status: "unavailable", granted: [], missing: [...METRIC_ORDER] };
  const missing = METRIC_ORDER.filter((key) => !granted.includes(key));
  const status: HealthConnectStatus = granted.length === 0 ? "not-connected" : missing.length ? "partial" : "connected";
  return { status, granted, missing };
}

export async function healthConnectInfo(): Promise<HealthConnectInfo> {
  const mod = loadModule();
  if (!mod) return describe([], false);
  try {
    const status = await mod.getSdkStatus();
    if (status !== SDK_AVAILABLE) return describe([], false);
    await mod.initialize();
    const granted = grantedKeys(await mod.getGrantedPermissions());
    return describe(granted, true);
  } catch {
    return describe([], false);
  }
}

/** بيطلب الأنواع كلها في شاشة نظام واحدة، والمستخدم بيشيل منها اللي مش عايزه. */
export async function connectHealthConnect(): Promise<HealthConnectInfo> {
  const mod = loadModule();
  if (!mod) return describe([], false);
  try {
    const status = await mod.getSdkStatus();
    if (status !== SDK_AVAILABLE) return describe([], false);
    await mod.initialize();
    await mod.requestPermission(METRIC_ORDER.map((key) => METRIC_PERMISSIONS[key]));
    const granted = grantedKeys(await mod.getGrantedPermissions());
    return describe(granted, true);
  } catch {
    return describe([], false);
  }
}

/**
 * «فصل الاتصال»: بيسحب إذن التطبيق من Health Connect. لو الإصدار المتسطّب من المكتبة مابيدعمش
 * السحب المباشر، بنفتح شاشة أذونات Health Connect عشان المستخدم يشيلها من هناك بنفسه.
 */
export async function disconnectHealthConnect(): Promise<HealthConnectInfo> {
  const mod = loadModule() as (NonNullable<ReturnType<typeof loadModule>> & { revokePermissions?: (permissions: HealthPermission[]) => Promise<void> }) | null;
  if (!mod) return describe([], false);
  try {
    if (typeof mod.revokePermissions === "function") {
      await mod.revokePermissions(METRIC_ORDER.map((key) => METRIC_PERMISSIONS[key]));
    } else {
      mod.openHealthConnectSettings();
    }
  } catch {
    // سحب الإذن رفضه النظام: بنرجع الحالة الحقيقية زي ما هي.
  }
  return healthConnectInfo();
}

/**
 * «إعادة المزامنة من الأول»: بيعيد طلب الإذن (فHealth Connect بيراجع مصادره من جديد) وبعدها
 * بيقرا اليوم كله من الصفر بدل ما يعتمد على أي قراية قديمة.
 */
export async function resyncHealthConnect(now = new Date()): Promise<{ info: HealthConnectInfo; metrics: MetricsState }> {
  const info = await connectHealthConnect();
  const metrics = await readTodayMetrics(now);
  return { info, metrics };
}

export function openHealthConnectPermissions() {
  const mod = loadModule();
  try {
    mod?.openHealthConnectSettings();
  } catch {
    // الجهاز من غير Health Connect: مفيش حاجة تتفتح.
  }
}

function startOfToday(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function hoursAgo(hours: number, now = new Date()) {
  return new Date(now.getTime() - hours * 3_600_000);
}

function daysAgo(days: number, now = new Date()) {
  return new Date(now.getTime() - days * 86_400_000);
}

/**
 * تفاصيل النوم: المدة + المراحل لو المصدر بعتها. نفس المسار بيغطي Sleep as Android لأنه بيكتب
 * في Health Connect، وأي تطبيق ساعة بيكتب نوم بيمشي على نفس السجل.
 */
export async function readSleepDetail(now = new Date()): Promise<SleepSummary | null> {
  const mod = loadModule();
  if (!mod) return null;
  const info = await healthConnectInfo();
  if (!info.granted.includes("sleep")) return null;
  try {
    const result = await mod.readRecords("SleepSession", {
      timeRangeFilter: { operator: "between", startTime: hoursAgo(30, now).toISOString(), endTime: now.toISOString() },
    });
    return summarizeSleep((result?.records ?? []) as never);
  } catch {
    return null;
  }
}

/**
 * قراءة اليوم من Health Connect. أي نوع مالوش إذن أو مالوش قراءة بيرجع null — يعني «مفيش بيانات»
 * في الشاشة، مش صفر.
 */
export async function readTodayMetrics(now = new Date()): Promise<MetricsState> {
  const state: MetricsState = { ...EMPTY_METRICS };
  const mod = loadModule();
  if (!mod) return state;
  const info = await healthConnectInfo();
  if (info.status === "unavailable" || info.status === "not-connected") return state;
  const from = startOfToday(now).toISOString();
  const to = now.toISOString();

  const attempt = async <T>(run: () => Promise<T>): Promise<T | null> => {
    try {
      return await run();
    } catch {
      return null;
    }
  };

  if (info.granted.includes("steps")) {
    // بنقرا السجلات نفسها بدل التجميع: التجميع بيرجع صفر لما مفيش أي سجل، وساعتها الشاشة
    // هتقول «٠ خطوة» وكأن المستخدم مشي صفر، بدل «مفيش بيانات». السجل اللي فيه صفر حاجة،
    // ومفيش سجلات خالص حاجة تانية.
    const total = await attempt(async () => {
      const result = await mod.readRecords("Steps", {
        timeRangeFilter: { operator: "between", startTime: from, endTime: to },
      });
      const records = (result?.records ?? []) as { count?: number }[];
      if (!records.length) return null;
      let sum = 0;
      for (const record of records) {
        const value = Number(record?.count);
        if (Number.isFinite(value)) sum += value;
      }
      return Number.isFinite(sum) ? sum : null;
    });
    if (total !== null) state.steps = { value: total, source: "health-connect", at: now.getTime() };
  }

  if (info.granted.includes("pulse")) {
    const latest = await attempt(async () => {
      const result = await mod.readRecords("HeartRate", {
        timeRangeFilter: { operator: "between", startTime: from, endTime: to },
        ascendingOrder: false,
        pageSize: 1,
      });
      const record = result?.records?.[0] as { samples?: { beatsPerMinute?: number }[] } | undefined;
      const samples = record?.samples ?? [];
      const value = samples.length ? Number(samples[samples.length - 1]?.beatsPerMinute) : Number.NaN;
      return Number.isFinite(value) ? value : null;
    });
    if (latest !== null) state.pulse = { value: latest, source: "health-connect", at: now.getTime() };
  }

  if (info.granted.includes("water")) {
    // نفس السبب: من غير سجلات شرب خالص الشاشة لازم تقول «مفيش بيانات»، مش صفر لتر.
    const liters = await attempt(async () => {
      const result = await mod.readRecords("Hydration", {
        timeRangeFilter: { operator: "between", startTime: from, endTime: to },
      });
      const records = (result?.records ?? []) as { volume?: { inLiters?: number; volume?: number } }[];
      if (!records.length) return null;
      let sum = 0;
      for (const record of records) {
        const value = Number(record?.volume?.inLiters ?? record?.volume?.volume);
        if (Number.isFinite(value)) sum += value;
      }
      return Number.isFinite(sum) ? sum : null;
    });
    if (liters !== null) state.water = { value: liters, source: "health-connect", at: now.getTime() };
  }

  if (info.granted.includes("sleep")) {
    const minutes = await attempt(async () => {
      const result = await mod.readRecords("SleepSession", {
        timeRangeFilter: { operator: "between", startTime: hoursAgo(30, now).toISOString(), endTime: to },
      });
      const records = (result?.records ?? []) as { startTime?: string; endTime?: string }[];
      let total = 0;
      for (const record of records) {
        const start = record.startTime ? new Date(record.startTime).getTime() : Number.NaN;
        const end = record.endTime ? new Date(record.endTime).getTime() : Number.NaN;
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) total += (end - start) / 60_000;
      }
      return total > 0 ? total : null;
    });
    if (minutes !== null) state.sleep = { value: minutes, source: "health-connect", at: now.getTime() };
  }

  // أكسجين الدم: آخر قياس في اليوم، والنسبة بتتخزن 0..1 أو 0..100 حسب المصدر.
  if (info.granted.includes("oxygen")) {
    const value = await attempt(async () => {
      const result = await mod.readRecords("OxygenSaturation", {
        timeRangeFilter: { operator: "between", startTime: from, endTime: to },
        ascendingOrder: false,
        pageSize: 1,
      });
      const record = result?.records?.[0] as { percentage?: number } | undefined;
      const raw = Number(record?.percentage);
      if (!Number.isFinite(raw)) return null;
      const percent = raw <= 1 ? raw * 100 : raw;
      return percent >= 50 && percent <= 100 ? Math.round(percent * 10) / 10 : null;
    });
    if (value !== null) state.oxygen = { value, source: "health-connect", at: now.getTime() };
  }

  // السعرات: مجموع اليوم بالسعرات.
  if (info.granted.includes("calories")) {
    const value = await attempt(async () => {
      const result = await mod.readRecords("TotalCaloriesBurned", {
        timeRangeFilter: { operator: "between", startTime: from, endTime: to },
      });
      const records = (result?.records ?? []) as { energy?: { inKilocalories?: number; inCalories?: number } }[];
      if (!records.length) return null;
      let sum = 0;
      for (const record of records) {
        const kcal = Number(record?.energy?.inKilocalories ?? Number(record?.energy?.inCalories) / 1000);
        if (Number.isFinite(kcal)) sum += kcal;
      }
      return Number.isFinite(sum) && sum > 0 ? sum : null;
    });
    if (value !== null) state.calories = { value, source: "health-connect", at: now.getTime() };
  }

  // المسافة: Health Connect بيخزنها بالأمتار، والشاشة بتعرض كم.
  if (info.granted.includes("distance")) {
    const value = await attempt(async () => {
      const result = await mod.readRecords("Distance", {
        timeRangeFilter: { operator: "between", startTime: from, endTime: to },
      });
      const records = (result?.records ?? []) as { distance?: { inMeters?: number; inKilometers?: number } }[];
      if (!records.length) return null;
      let meters = 0;
      for (const record of records) {
        const value = Number(record?.distance?.inMeters ?? Number(record?.distance?.inKilometers) * 1000);
        if (Number.isFinite(value)) meters += value;
      }
      return meters > 0 ? meters / 1000 : null;
    });
    if (value !== null) state.distance = { value, source: "health-connect", at: now.getTime() };
  }

  // التمرين: مجموع دقايق الجلسات النهاردة.
  if (info.granted.includes("workout")) {
    const value = await attempt(async () => {
      const result = await mod.readRecords("ExerciseSession", {
        timeRangeFilter: { operator: "between", startTime: from, endTime: to },
      });
      const records = (result?.records ?? []) as { startTime?: string; endTime?: string }[];
      let minutes = 0;
      for (const record of records) {
        const start = record.startTime ? new Date(record.startTime).getTime() : Number.NaN;
        const end = record.endTime ? new Date(record.endTime).getTime() : Number.NaN;
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) minutes += (end - start) / 60_000;
      }
      return minutes > 0 ? minutes : null;
    });
    if (value !== null) state.workout = { value, source: "health-connect", at: now.getTime() };
  }

  // الوزن: آخر قياس في آخر ٣٠ يوم — الوزن مش بيتقاس كل يوم، فاليوم لوحده كان هيقول «مفيش بيانات» دايمًا.
  if (info.granted.includes("weight")) {
    const value = await attempt(async () => {
      const result = await mod.readRecords("Weight", {
        timeRangeFilter: { operator: "between", startTime: daysAgo(30, now).toISOString(), endTime: to },
        ascendingOrder: false,
        pageSize: 1,
      });
      const record = result?.records?.[0] as { weight?: { inKilograms?: number; inGrams?: number } } | undefined;
      const kg = Number(record?.weight?.inKilograms ?? Number(record?.weight?.inGrams) / 1000);
      return Number.isFinite(kg) && kg >= 20 && kg <= 400 ? kg : null;
    });
    if (value !== null) state.weight = { value, source: "health-connect", at: now.getTime() };
  }

  return state;
}
