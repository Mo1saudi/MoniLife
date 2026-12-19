/**
 * خطة ختمة القرآن: بتحدد لك كل يوم كام صفحة، وتوريك إنت واصل فين،
 * وهتخلص امتى، وإنت متقدم ولا متأخر. المصحف ٦٠٤ صفحة.
 */
export const TOTAL_QURAN_PAGES = 604;

export type KhatmaPlan = {
  /** تاريخ البداية بصيغة YYYY-MM-DD. */
  startDate: string;
  /** عدد الصفحات في اليوم. */
  dailyPages: number;
};

export type KhatmaProgress = {
  readPages: number;
  remainingPages: number;
  percent: number;
  daysNeeded: number;
  expectedEndDate: string;
  /** المفروض تكون قرأت كام صفحة لحد النهاردة. */
  targetToday: number;
  /** موجب = متقدم، سالب = متأخر. */
  delta: number;
  onTrack: boolean;
  finished: boolean;
};

const DAY_MS = 86_400_000;

function parseDate(value: string): Date | null {
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function buildKhatmaPlan(startDate: string, dailyPages: number): KhatmaPlan {
  const pages = Number.isFinite(dailyPages) ? Math.min(60, Math.max(1, Math.floor(dailyPages))) : 20;
  return { startDate, dailyPages: pages };
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = parseDate(fromIso);
  const to = parseDate(toIso);
  if (!from || !to) return 0;
  return Math.floor((to.getTime() - from.getTime()) / DAY_MS);
}

export function khatmaProgress(plan: KhatmaPlan, readPages: number, todayIso: string): KhatmaProgress {
  const read = Math.max(0, Math.min(TOTAL_QURAN_PAGES, Math.floor(readPages)));
  const remaining = TOTAL_QURAN_PAGES - read;
  const daysNeeded = Math.ceil(remaining / plan.dailyPages);
  const elapsed = Math.max(0, daysBetween(plan.startDate, todayIso));
  // اليوم الأول بيحسب يوم ١، فالهدف بعد n يوم = (n+1) × صفحات اليوم.
  const targetToday = Math.min(TOTAL_QURAN_PAGES, (elapsed + 1) * plan.dailyPages);
  const start = parseDate(plan.startDate);
  const endDate = start ? isoDate(new Date(start.getTime() + Math.max(0, daysNeeded - 1) * DAY_MS)) : todayIso;

  return {
    readPages: read,
    remainingPages: remaining,
    percent: Math.round((read / TOTAL_QURAN_PAGES) * 1000) / 10,
    daysNeeded,
    expectedEndDate: endDate,
    targetToday,
    delta: read - targetToday,
    onTrack: read >= targetToday,
    finished: remaining === 0,
  };
}

export function khatmaSummaryAr(progress: KhatmaProgress, dailyPages: number): string {
  if (progress.finished) return "خلصت الختمة — تقبّل الله.";
  if (progress.onTrack) return `إنت متقدم ${progress.delta} صفحة. كمل على ${dailyPages} صفحة في اليوم وهتخلص ${progress.expectedEndDate}.`;
  return `متأخر ${Math.abs(progress.delta)} صفحة. عايز تلحق؟ اقرأ ${Math.ceil(progress.remainingPages / Math.max(1, progress.daysNeeded))} صفحة في اليوم.`;
}
