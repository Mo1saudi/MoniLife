/**
 * خطة ختمة القرآن: المستخدم بيختار الختمة في كام يوم (3 لـ 40)، وإحنا نحسب الورد اليومي،
 * والنسبة، والأيام الباقية، والستريك. المصحف 604 صفحة.
 */
export const TOTAL_QURAN_PAGES = 604;
export const MIN_KHATMA_DAYS = 3;
export const MAX_KHATMA_DAYS = 40;

export type KhatmaPlan = {
  /** تاريخ البداية بصيغة YYYY-MM-DD. */
  startDate: string;
  /** الختمة في كام يوم (3..40). */
  days: number;
  /** الورد اليومي المشتق: 604 على عدد الأيام، مقرّب لفوق. */
  dailyPages: number;
};

export type KhatmaProgress = {
  readPages: number;
  remainingPages: number;
  /** 0..100 بمنزلة عشرية واحدة. */
  percent: number;
  /** كام يوم عدّى من البداية (اليوم الأول = 0). */
  daysElapsed: number;
  /** كام يوم فاضل من الخطة. */
  daysLeft: number;
  /** الورد المطلوب النهاردة. */
  wirdToday: number;
  /** المفروض تكون قرأت كام صفحة لحد النهاردة. */
  targetToday: number;
  /** موجب = متقدم، سالب = متأخر. */
  delta: number;
  onTrack: boolean;
  finished: boolean;
  expectedEndDate: string;
};

const DAY_MS = 86_400_000;

function parseDate(value: string): Date | null {
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** تاريخ محلي بصيغة YYYY-MM-DD — toISOString بتحوّل لـUTC وبتزحزح اليوم في توقيت مصر. */
export function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function clampKhatmaDays(days: number) {
  if (!Number.isFinite(days)) return 20;
  return Math.min(MAX_KHATMA_DAYS, Math.max(MIN_KHATMA_DAYS, Math.round(days)));
}

/** الورد اليومي اللي يخلّص 604 صفحة في عدد الأيام ده. */
export function dailyPagesForDays(days: number) {
  return Math.ceil(TOTAL_QURAN_PAGES / clampKhatmaDays(days));
}

export function buildKhatmaPlan(startDate: string, days: number): KhatmaPlan {
  const safeDays = clampKhatmaDays(days);
  return { startDate, days: safeDays, dailyPages: dailyPagesForDays(safeDays) };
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
  const elapsed = Math.max(0, daysBetween(plan.startDate, todayIso));
  const targetToday = Math.min(TOTAL_QURAN_PAGES, (elapsed + 1) * plan.dailyPages);
  const start = parseDate(plan.startDate);
  const endDate = start ? isoDate(new Date(start.getTime() + Math.max(0, plan.days - 1) * DAY_MS)) : todayIso;
  return {
    readPages: read,
    remainingPages: remaining,
    percent: Math.round((read / TOTAL_QURAN_PAGES) * 1000) / 10,
    daysElapsed: elapsed,
    daysLeft: Math.max(0, plan.days - elapsed),
    wirdToday: Math.min(plan.dailyPages, remaining),
    targetToday,
    delta: read - targetToday,
    onTrack: read >= targetToday,
    finished: remaining === 0,
    expectedEndDate: endDate,
  };
}

/**
 * الستريك: أول تسجيل في اليوم بيبني على امبارح، وأي يوم ناقص بيرجّعه لواحد.
 */
export function nextStreak(lastLogDate: string | null, todayIso: string, streak: number): number {
  if (!lastLogDate) return 1;
  if (lastLogDate === todayIso) return Math.max(1, streak);
  const yesterday = isoDate(new Date(parseDate(todayIso)!.getTime() - DAY_MS));
  if (lastLogDate === yesterday) return Math.max(1, streak) + 1;
  return 1;
}

export function khatmaSummaryAr(progress: KhatmaProgress, dailyPages: number): string {
  if (progress.finished) return "خلصت الختمة — تقبّل الله.";
  // أول يوم ومعملش حاجة: مفيش تأخير لسه، دي مجرد بداية.
  if (progress.readPages === 0 && progress.daysElapsed === 0) return `لسه ما بدأتش النهاردة — وردك ${dailyPages} صفحة.`;
  if (progress.onTrack) return `إنت متقدم ${Math.abs(progress.delta)} صفحة. كمل على ${dailyPages} صفحة في اليوم.`;
  // «متأخر» بتظهر بس لما يكون فاته يوم كامل فعلًا.
  if (progress.daysElapsed < 1) return `لسه في أول يوم — وردك ${dailyPages} صفحة، وإنت قدامك باقي اليوم.`;
  return `متأخر ${Math.abs(progress.delta)} صفحة. عايز تلحق؟ اقرأ ${Math.ceil(progress.remainingPages / Math.max(1, progress.daysLeft))} صفحة في اليوم.`;
}
