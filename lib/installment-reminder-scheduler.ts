import { cancelScheduledOmniNotification, scheduleHighPriorityNotification } from "@/lib/omni-notifications";
import { buildInstallmentReminders } from "@/lib/installment-reminders";
import type { InstallmentState } from "@/lib/installments";

/** بيسجّل التنبيهات الجديدة وبيشيل اللي اتلغى. بيرجّع عدد التنبيهات المسجّلة. */
export async function syncInstallmentReminders(state: InstallmentState, today: Date, isArabic: boolean, previousIdentifiers: string[] = []): Promise<{ scheduled: string[]; count: number }> {
  const reminders = buildInstallmentReminders(state, today, isArabic);
  const scheduled: string[] = [];
  for (const reminder of reminders) {
    try {
      const id = await scheduleHighPriorityNotification(
        { title: reminder.title, body: reminder.body, target: { kind: "finance", id: "installments" } },
        reminder.at,
        reminder.identifier,
      );
      if (id) scheduled.push(id);
    } catch {
      // تنبيه واحد فشل ميفسدش الباقي.
    }
  }
  for (const identifier of previousIdentifiers) if (!scheduled.includes(identifier)) void cancelScheduledOmniNotification(identifier);
  return { scheduled, count: scheduled.length };
}

