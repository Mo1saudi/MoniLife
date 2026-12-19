/**
 * متابعة الصيام: أيام صمتها (رمضان / تطوّع / قضاء)، وعدد الأيام اللي عليك.
 * التخزين محلي على الجهاز، ومفيش أي إرسال.
 */
export type FastingKind = "ramadan" | "voluntary" | "makeup";

export type FastingDay = { date: string; kind: FastingKind };

export type FastingState = {
  days: FastingDay[];
  /** أيام فطرتها وعليك قضاؤها. */
  missed: number;
};

export const EMPTY_FASTING_STATE: FastingState = { days: [], missed: 0 };

export type FastingSummary = {
  ramadan: number;
  voluntary: number;
  makeup: number;
  missed: number;
  remainingMakeup: number;
  lastDate: string | null;
};

const KIND_LABEL: Record<FastingKind, string> = {
  ramadan: "رمضان",
  voluntary: "تطوّع",
  makeup: "قضاء",
};

export function fastingKindLabel(kind: FastingKind): string {
  return KIND_LABEL[kind];
}

/** يوم واحد بس لكل تاريخ — لو سجلت نفس اليوم تاني بيتحدّث نوعه. */
export function addFastingDay(state: FastingState, date: string, kind: FastingKind): FastingState {
  const days = state.days.filter((day) => day.date !== date);
  days.push({ date, kind });
  days.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { ...state, days };
}

export function removeFastingDay(state: FastingState, date: string): FastingState {
  return { ...state, days: state.days.filter((day) => day.date !== date) };
}

export function setMissedFastingDays(state: FastingState, missed: number): FastingState {
  return { ...state, missed: Number.isFinite(missed) ? Math.max(0, Math.floor(missed)) : state.missed };
}

export function fastingSummary(state: FastingState): FastingSummary {
  const ramadan = state.days.filter((day) => day.kind === "ramadan").length;
  const voluntary = state.days.filter((day) => day.kind === "voluntary").length;
  const makeup = state.days.filter((day) => day.kind === "makeup").length;
  return {
    ramadan,
    voluntary,
    makeup,
    missed: state.missed,
    remainingMakeup: Math.max(0, state.missed - makeup),
    lastDate: state.days[0]?.date ?? null,
  };
}

export function fastingSummaryAr(summary: FastingSummary): string {
  if (!summary.ramadan && !summary.voluntary && !summary.makeup && !summary.missed) return "لسه مسجلتش أي صيام. سجّل يوم وابدأ.";
  const parts: string[] = [];
  if (summary.ramadan) parts.push(`رمضان: ${summary.ramadan} يوم`);
  if (summary.voluntary) parts.push(`تطوّع: ${summary.voluntary} يوم`);
  if (summary.makeup) parts.push(`قضاء: ${summary.makeup} يوم`);
  if (summary.remainingMakeup > 0) parts.push(`فاضل عليك ${summary.remainingMakeup} يوم قضاء`);
  return parts.join(" · ");
}
