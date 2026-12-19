import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * الأقساط: منطق نقي (حساب المتبقي والاستحقاق القادم) + تخزين محلي على الجهاز.
 * مفيش أي سيرفر — نفس قاعدة الفلوس: بياناتك على جهازك.
 */

export type InstallmentPlan = {
  id: string;
  /** اسم الجهة: Mylo، Halan، Premium Card، فوري… */
  name: string;
  /** إجمالي المبلغ اللي اتقسم. */
  totalAmount: number;
  /** عدد الأقساط الكلي. */
  count: number;
  /** عدد الأقساط اللي اتسددت. */
  paidCount: number;
  /** يوم الخصم في الشهر (1-28 عشان كل الشهور). */
  dueDay: number;
  /** أول شهر في الخطة بصيغة YYYY-MM. */
  startMonth: string;
  /** تنبيه قبل الخصم بكام يوم. */
  remindDaysBefore?: number;
};

export type InstallmentState = {
  plans: InstallmentPlan[];
  /** الافتراضي لكل الخطط: يومين قبل الخصم. */
  remindDaysBefore: number;
};

export const DEFAULT_INSTALLMENT_STATE: InstallmentState = { plans: [], remindDaysBefore: 2 };
export const REMINDER_CHOICES = [1, 2, 3, 5, 7];
const STORAGE_KEY = "omni-life.installments.v1";

/** القسط الشهري = الإجمالي ÷ العدد. */
export function monthlyAmount(plan: InstallmentPlan): number {
  if (plan.count <= 0) return 0;
  return Math.round((plan.totalAmount / plan.count) * 100) / 100;
}

/** المتبقي بالفلوس. */
export function remainingAmount(plan: InstallmentPlan): number {
  const left = Math.max(0, plan.count - plan.paidCount);
  return Math.round(monthlyAmount(plan) * left * 100) / 100;
}

/** المتبقي بعدد الأقساط. */
export function remainingCount(plan: InstallmentPlan): number {
  return Math.max(0, plan.count - plan.paidCount);
}

export function isPlanFinished(plan: InstallmentPlan): boolean {
  return remainingCount(plan) === 0;
}

function monthParts(value: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || month < 1 || month > 12) return null;
  return { year, month };
}

/** تاريخ الخصم القادم: الشهر اللي بعده على طول، ويوم الخصم جواه. */
export function nextDueDate(plan: InstallmentPlan, today: Date): Date | null {
  if (isPlanFinished(plan)) return null;
  const day = Math.max(1, Math.min(28, Math.floor(plan.dueDay || 1)));
  const start = monthParts(plan.startMonth);
  if (!start) return null;

  // أول شهر في الخطة + الأقساط اللي اتسددت = الشهر اللي المفروض يتحسب فيه القسط الجاي.
  const monthsFromStart = plan.paidCount;
  let due = new Date(start.year, start.month - 1 + monthsFromStart, day, 9, 0, 0, 0);

  // بنقدّم شهر ورا شهر لحد أول استحقاق لسه مجاش (الخطة ممكن تكون بدأت من فترة).
  let guard = 0;
  while (due.getTime() <= today.getTime() && guard < 240) {
    due = new Date(due.getFullYear(), due.getMonth() + 1, day, 9, 0, 0, 0);
    guard += 1;
  }
  return due;
}

/** كل الخطط اللي عليها قسط قريب (خلال عدد الأيام المحدد). */
export function plansDueSoon(state: InstallmentState, today: Date, days: number): InstallmentPlan[] {
  // آخر اليوم بعد عدد الأيام المحدد — يوم الخصم نفسه داخل الحد.
  const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + Math.max(0, days), 23, 59, 59, 999);
  return state.plans.filter((plan) => {
    const due = nextDueDate(plan, today);
    return due !== null && due.getTime() <= limit.getTime();
  });
}

export type InstallmentSummary = {
  /** إجمالي المتبقي بالفلوس. */
  remaining: number;
  /** إجمالي عدد الأقساط المتبقية. */
  remainingCount: number;
  /** عدد الخطط اللي لسه مخلصة. */
  activePlans: number;
  /** أقرب قسط مستحق. */
  nextDue: { plan: InstallmentPlan; date: Date } | null;
};

export function summarizeInstallments(state: InstallmentState, today: Date): InstallmentSummary {
  let remaining = 0;
  let count = 0;
  let active = 0;
  let next: { plan: InstallmentPlan; date: Date } | null = null;

  for (const plan of state.plans) {
    if (isPlanFinished(plan)) continue;
    active += 1;
    remaining += remainingAmount(plan);
    count += remainingCount(plan);
    const due = nextDueDate(plan, today);
    if (due && (!next || due.getTime() < next.date.getTime())) next = { plan, date: due };
  }

  return { remaining: Math.round(remaining * 100) / 100, remainingCount: count, activePlans: active, nextDue: next };
}

/** يسجّل قسط مدفوع (بحد أقصى عدد الأقساط). */
export function markInstallmentPaid(plan: InstallmentPlan): InstallmentPlan {
  return { ...plan, paidCount: Math.min(plan.count, plan.paidCount + 1) };
}

export function addPlan(state: InstallmentState, plan: InstallmentPlan): InstallmentState {
  return { ...state, plans: [plan, ...state.plans] };
}

export function removePlan(state: InstallmentState, id: string): InstallmentState {
  return { ...state, plans: state.plans.filter((plan) => plan.id !== id) };
}

export function setReminderDays(state: InstallmentState, days: number): InstallmentState {
  const safe = REMINDER_CHOICES.includes(days) ? days : DEFAULT_INSTALLMENT_STATE.remindDaysBefore;
  return { ...state, remindDaysBefore: safe };
}

export function reminderDaysFor(state: InstallmentState, plan: InstallmentPlan): number {
  return plan.remindDaysBefore ?? state.remindDaysBefore;
}

export async function loadInstallments(): Promise<InstallmentState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_INSTALLMENT_STATE;
    const parsed = JSON.parse(raw) as Partial<InstallmentState>;
    return {
      plans: Array.isArray(parsed.plans) ? (parsed.plans as InstallmentPlan[]) : [],
      remindDaysBefore: REMINDER_CHOICES.includes(Number(parsed.remindDaysBefore)) ? Number(parsed.remindDaysBefore) : DEFAULT_INSTALLMENT_STATE.remindDaysBefore,
    };
  } catch {
    return DEFAULT_INSTALLMENT_STATE;
  }
}

export async function saveInstallments(state: InstallmentState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // التخزين المحلي مش متاح — الشاشة بتكمل شغلها في الذاكرة.
  }
}
