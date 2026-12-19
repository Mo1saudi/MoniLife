import { nextDueDate, reminderDaysFor } from "@/lib/installments";
import type { InstallmentState } from "@/lib/installments";

/**
 * تنبيه القسط: إشعار حقيقي قبل الخصم بعدد الأيام المختار (الافتراضي يومين).
 */

export type InstallmentReminder = { identifier: string; planId: string; planName: string; at: Date; title: string; body: string };

const number = (value: number) => Math.round(value).toLocaleString("en-US");

export function buildInstallmentReminders(state: InstallmentState, today: Date, isArabic: boolean): InstallmentReminder[] {
  const reminders: InstallmentReminder[] = [];
  for (const plan of state.plans) {
    const due = nextDueDate(plan, today);
    if (!due) continue;
    const days = reminderDaysFor(state, plan);
    const at = new Date(due.getFullYear(), due.getMonth(), due.getDate() - days, 10, 0, 0, 0);
    if (at.getTime() <= today.getTime()) continue;
    const identifier = `installment-${plan.id}-${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, "0")}`;
    const dueLabel = `${due.getDate()}/${due.getMonth() + 1}`;
    reminders.push({
      identifier,
      planId: plan.id,
      planName: plan.name,
      at,
      title: isArabic ? `قسط ${plan.name} قرّب` : `${plan.name} installment is close`,
      body: isArabic ? `الخصم يوم ${dueLabel} — فاضل ${days} ${days === 1 ? "يوم" : "أيام"}.` : `Charged on ${dueLabel} — ${days} day${days === 1 ? "" : "s"} to go.`,
    });
  }
  return reminders.sort((left, right) => left.at.getTime() - right.at.getTime());
}

/** نص ملخص للشاشة: أقرب تنبيه. */
export function describeNextReminder(reminders: InstallmentReminder[], isArabic: boolean): string | null {
  const next = reminders[0];
  if (!next) return null;
  const when = next.at.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long" });
  return isArabic ? `أقرب تنبيه ${when} عن قسط ${next.planName}.` : `Next reminder ${when} for ${next.planName}.`;
}

export const reminderCountLabel = (count: number, isArabic: boolean) => (isArabic ? `${number(count)} تنبيه مجدول` : `${number(count)} reminder${count === 1 ? "" : "s"} scheduled`);
