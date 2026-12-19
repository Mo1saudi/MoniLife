/**
 * مقارنة الشهور: منطق نقي بياخد بنود الشهرين ويرجّع صفوف الفرق + جملة واحدة.
 */

export type MonthEntry = { category: string; amount: number };

export type CompareRow = {
  category: string;
  current: number;
  previous: number;
  /** الفرق بالنسبة المئوية، أو null لو الشهر اللي فات كان صفر. */
  changePercent: number | null;
  direction: "up" | "down" | "same";
};

export type MonthComparison = {
  rows: CompareRow[];
  currentTotal: number;
  previousTotal: number;
  totalChangePercent: number | null;
  /** أعلى بند زاد بالفلوس. */
  topRiser: { category: string; delta: number } | null;
  /** جملة واحدة تتحط فوق الجدول. */
  sentence: string;
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? null : 0;
  return Math.round(((current - previous) / previous) * 100);
}

export type DatedExpense = {
  category: string;
  amount: number;
  recordedAt?: string;
  kind?: string;
  transactionDirection?: "income" | "expense";
};

/** بنود شهر واحد (الشهر الحالي = 0، اللي فاته = -1) مجمّعة بالتصنيف. */
export function monthEntries(expenses: DatedExpense[], reference: Date, monthOffset: number): MonthEntry[] {
  const target = new Date(reference.getFullYear(), reference.getMonth() + monthOffset, 1);
  const year = target.getFullYear();
  const month = target.getMonth();
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    if (expense.transactionDirection === "income") continue;
    if (!expense.recordedAt) continue;
    const at = new Date(expense.recordedAt);
    if (Number.isNaN(at.getTime())) continue;
    if (at.getFullYear() !== year || at.getMonth() !== month) continue;
    totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.amount);
  }
  return [...totals.entries()].map(([category, amount]) => ({ category, amount: round2(amount) })).sort((left, right) => right.amount - left.amount);
}

export function compareMonths(current: MonthEntry[], previous: MonthEntry[]): MonthComparison {
  const categories = Array.from(new Set([...current.map((row) => row.category), ...previous.map((row) => row.category)]));
  const lookup = (rows: MonthEntry[], category: string) => rows.filter((row) => row.category === category).reduce((sum, row) => sum + row.amount, 0);

  const rows: CompareRow[] = categories.map((category): CompareRow => {
    const now = round2(lookup(current, category));
    const before = round2(lookup(previous, category));
    const change = percentChange(now, before);
    return {
      category,
      current: now,
      previous: before,
      changePercent: change,
      direction: now === before ? "same" : now > before ? "up" : "down",
    };
  }).sort((a, b) => b.current - a.current);

  const currentTotal = round2(current.reduce((sum, row) => sum + row.amount, 0));
  const previousTotal = round2(previous.reduce((sum, row) => sum + row.amount, 0));
  const totalChangePercent = percentChange(currentTotal, previousTotal);

  let topRiser: { category: string; delta: number } | null = null;
  for (const row of rows) {
    const delta = round2(row.current - row.previous);
    if (delta > 0 && (!topRiser || delta > topRiser.delta)) topRiser = { category: row.category, delta };
  }

  let sentence: string;
  if (previousTotal === 0 && currentTotal === 0) {
    sentence = "مفيش مصروفات مسجلة في الشهرين.";
  } else if (previousTotal === 0) {
    sentence = "أول شهر فيه مصروفات مسجلة — مفيش شهر سابق للمقارنة.";
  } else if (totalChangePercent === 0) {
    sentence = "مصروفك زي الشهر اللي فات بالظبط.";
  } else {
    const direction = (totalChangePercent ?? 0) > 0 ? "أعلى" : "أقل";
    const head = `مصروفك ${direction} ${Math.abs(totalChangePercent ?? 0)}٪ عن الشهر اللي فات`;
    sentence = topRiser ? `${head} — وأكتر بند زاد هو ${topRiser.category}.` : `${head}.`;
  }

  return { rows, currentTotal, previousTotal, totalChangePercent, topRiser, sentence };
}
