/**
 * تلخيص نومة واحدة من سجلات Health Connect.
 *
 * Health Connect بيبعت مراحل النوم كأرقام (1 = صاحي، 2 = نايم، 4 = خفيف، 5 = عميق، 6 = REM)،
 * ومش كل ساعة أو تطبيق بيبعت المراحل: فيه سجلات فيها مدة بس. عشان كده التلخيص بيرجّع
 * `stages: null` لما مفيش مراحل، والشاشة تقول «المراحل مش متاحة» بدل ما تخترع تقسيم.
 */

export type SleepStageKey = "awake" | "light" | "deep" | "rem" | "asleep";

export type SleepSummary = {
  /** إجمالي الوقت من بداية النومة لآخرها بالدقايق. */
  totalMinutes: number;
  /** وقت النوم الفعلي (بدون فترات الصحيان) لو المصدر بعت مراحل، وإلا نفس الإجمالي. */
  asleepMinutes: number;
  /** دقايق كل مرحلة، أو null لما المصدر مابيبعتش مراحل. */
  stages: Record<SleepStageKey, number> | null;
  startedAt: string | null;
  endedAt: string | null;
};

type RawStage = { stage?: number; startTime?: string; endTime?: string };
type RawSession = { startTime?: string; endTime?: string; stages?: RawStage[] };

const STAGE_NAMES: Record<number, SleepStageKey> = { 1: "awake", 2: "asleep", 4: "light", 5: "deep", 6: "rem" };

function minutesBetween(start?: string, end?: string) {
  if (!start || !end) return 0;
  const from = new Date(start).getTime();
  const to = new Date(end).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 0;
  return (to - from) / 60_000;
}

/** بيجمع النوم كله في تلخيص واحد: أطول نومة في الفترة، ومراحلها لو موجودة. */
export function summarizeSleep(records: RawSession[]): SleepSummary | null {
  if (!records.length) return null;
  let best: RawSession | null = null;
  let bestMinutes = 0;
  for (const record of records) {
    const minutes = minutesBetween(record.startTime, record.endTime);
    if (minutes > bestMinutes) {
      bestMinutes = minutes;
      best = record;
    }
  }
  if (!best || bestMinutes <= 0) return null;

  const stages: Record<SleepStageKey, number> = { awake: 0, light: 0, deep: 0, rem: 0, asleep: 0 };
  let hasStages = false;
  for (const stage of best.stages ?? []) {
    const key = STAGE_NAMES[Number(stage.stage)];
    if (!key) continue;
    const minutes = minutesBetween(stage.startTime, stage.endTime);
    if (minutes <= 0) continue;
    stages[key] += minutes;
    hasStages = true;
  }

  const withStages = hasStages && stages.light + stages.deep + stages.rem + stages.asleep > 0;
  return {
    totalMinutes: Math.round(bestMinutes),
    asleepMinutes: Math.round(withStages ? bestMinutes - stages.awake : bestMinutes),
    stages: withStages
      ? {
          awake: Math.round(stages.awake),
          light: Math.round(stages.light),
          deep: Math.round(stages.deep),
          rem: Math.round(stages.rem),
          asleep: Math.round(stages.asleep),
        }
      : null,
    startedAt: best.startTime ?? null,
    endedAt: best.endTime ?? null,
  };
}

/** سطر واحد بيلخص المراحل، أو بيقول إنها مش متاحة. */
export function describeSleepStages(summary: SleepSummary, isArabic = true): string {
  if (!summary.stages) return isArabic ? "المراحل مش متاحة من المصدر ده" : "Stages are not available from this source";
  const parts: string[] = [];
  const push = (minutes: number, ar: string, en: string) => {
    if (minutes <= 0) return;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    const text = hours > 0 ? `${hours}:${String(rest).padStart(2, "0")}` : `${rest}`;
    parts.push(`${isArabic ? ar : en} ${text}`);
  };
  push(summary.stages.deep, "عميق", "Deep");
  push(summary.stages.light, "خفيف", "Light");
  push(summary.stages.rem, "REM", "REM");
  push(summary.stages.awake, "صاحي", "Awake");
  return parts.join(" · ");
}
