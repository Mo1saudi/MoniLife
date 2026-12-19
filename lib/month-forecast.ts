/**
 * توقع مصروف آخر الشهر: من اللي صرفته لحد النهاردة، بنحسب المعدل اليومي،
 * ونتوقع الشهر هيخلص على كام، ونقولك لو هتعدي ميزانيتك — قبل ما تعديها.
 */
export type MonthForecastInput = {
  spent: number;
  dayOfMonth: number;
  daysInMonth: number;
  /** 0 أو أقل = مفيش ميزانية محددة. */
  budget: number;
};

export type MonthForecast = {
  projectedTotal: number;
  dailyAverage: number;
  remainingDays: number;
  budgetLeft: number;
  /** المسموح تصرفه في اليوم الباقي عشان متعديش الميزانية. */
  safeDailySpend: number;
  status: "no-budget" | "safe" | "tight" | "over";
};

export function monthForecast({ spent, dayOfMonth, daysInMonth, budget }: MonthForecastInput): MonthForecast {
  const safeSpent = Number.isFinite(spent) && spent > 0 ? spent : 0;
  const day = Math.min(Math.max(1, Math.floor(dayOfMonth || 1)), Math.max(1, daysInMonth));
  const total = Math.max(1, Math.floor(daysInMonth));
  const remainingDays = Math.max(0, total - day);
  const dailyAverage = safeSpent / day;
  const projectedTotal = Math.round(dailyAverage * total * 100) / 100;
  const budgetLeft = Math.round((budget - safeSpent) * 100) / 100;
  const safeDailySpend = remainingDays > 0 ? Math.max(0, Math.round((budgetLeft / remainingDays) * 100) / 100) : Math.max(0, budgetLeft);

  let status: MonthForecast["status"] = "no-budget";
  if (budget > 0) {
    if (safeSpent > budget || projectedTotal > budget) status = "over";
    else if (projectedTotal > budget * 0.9) status = "tight";
    else status = "safe";
  }

  return { projectedTotal, dailyAverage: Math.round(dailyAverage * 100) / 100, remainingDays, budgetLeft, safeDailySpend, status };
}

export function monthForecastAr(forecast: MonthForecast, money: (value: number) => string): string {
  if (forecast.status === "no-budget") return `بمعدلك الحالي هتصرف ${money(forecast.projectedTotal)} الشهر ده. حدد ميزانية وأنا أقولك لو هتعديها.`;
  if (forecast.status === "over") return forecast.budgetLeft >= 0
    ? `بمعدلك الحالي هتخلص الشهر على ${money(forecast.projectedTotal)} — يعني هتعدي ميزانيتك. خليك في ${money(forecast.safeDailySpend)} في اليوم.`
    : `عدّيت الميزانية. اللي فاضل ${money(forecast.budgetLeft)} بس.`;
  if (forecast.status === "tight") return `بمعدلك الحالي هتوصل ${money(forecast.projectedTotal)} — قريب من الميزانية. خليك في ${money(forecast.safeDailySpend)} في اليوم.`;
  return `إنت في السليم: متوقع ${money(forecast.projectedTotal)} وفاضل لك ${money(forecast.budgetLeft)}.`;
}
