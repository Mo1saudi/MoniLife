/**
 * «مصادر التسجيل»: من فين جت مصروفات الشهر.
 *
 * محمد بيسجّل بنفسه، والتطبيق بيسجّل من رسائل البنك ومن إشعارات البنك. السطر ده بيوضّح
 * العدّاد لكل مصدر عشان الرقم مايبقاش صندوق أسود، ويعرف لو التتبع التلقائي سجّل حاجة
 * غلط بسرعة.
 */
export type RecordingSource = "manual" | "sms" | "notification";

export type SourceSummary = {
  manual: number;
  sms: number;
  notification: number;
  total: number;
};

type Entry = { source?: string; recordedAt?: string; kind?: string };

export function summarizeSources(entries: Entry[], now: Date = new Date()): SourceSummary {
  const summary: SourceSummary = { manual: 0, sms: 0, notification: 0, total: 0 };
  for (const entry of entries) {
    if (entry.kind && entry.kind !== "daily_expense") continue;
    if (!isSameMonth(entry.recordedAt, now)) continue;
    const source: RecordingSource = entry.source === "sms" || entry.source === "notification" ? entry.source : "manual";
    summary[source] += 1;
    summary.total += 1;
  }
  return summary;
}

function isSameMonth(value: string | undefined, now: Date): boolean {
  if (!value) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getFullYear() === now.getFullYear() && parsed.getMonth() === now.getMonth();
}

/** سطر واحد جاهز للعرض، ومختصر لما المصدر مالوش أي عملية. */
export function sourceSummaryLine(summary: SourceSummary, isArabic: boolean): string {
  if (summary.total === 0) return isArabic ? "مصادر التسجيل: لسه مفيش عمليات الشهر ده." : "Recorded from: nothing yet this month.";
  const parts = [
    { count: summary.notification, ar: "إشعارات بنك", en: "bank notifications" },
    { count: summary.sms, ar: "رسائل بنك", en: "bank messages" },
    { count: summary.manual, ar: "تسجيل يدوي", en: "manual" },
  ]
    .filter((part) => part.count > 0)
    .map((part) => `${part.count.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 0 })} ${isArabic ? part.ar : part.en}`);
  return `${isArabic ? "مصادر التسجيل" : "Recorded from"}: ${parts.join(isArabic ? " · " : " · ")}`;
}
