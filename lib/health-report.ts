/**
 * تقرير المستخدم: ملخص بسيط لكل جزء في التطبيق + «إيه اللي محتاج تحسنه».
 *
 * الحسابات هنا كلها من أرقام موجودة أصلًا في التطبيق (مهام، عادات، صحة، فلوس، عبادات)، والنص
 * بلغة بسيطة بدون أرقام مخترعة: أي جزء مالوش بيانات بيقول «مفيش بيانات» مش صفر.
 */

export type ReportInput = {
  isArabic: boolean;
  now: Date;
  tasks: { total: number; done: number; overdue: number };
  habits: { total: number; doneToday: number; bestStreak: number };
  health: { steps: number | null; sleepMinutes: number | null; waterLiters: number | null; pulse: number | null };
  money: { spentThisMonth: number; incomeThisMonth: number; currency: string };
  worship: { prayersLogged: number; prayersExpected: number } | null;
};

export type ReportSection = { key: string; title: string; lines: string[] };

const num = (value: number | null, unit: string, isArabic: boolean) =>
  value === null ? (isArabic ? "مفيش بيانات" : "No data") : `${value.toLocaleString("ar-EG-u-nu-latn")} ${unit}`;

/** بيبني أقسام التقرير، ونفس الأقسام بتتحوّل لـHTML بعدين. */
export function buildReportSections(input: ReportInput): ReportSection[] {
  const { isArabic } = input;
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const sections: ReportSection[] = [];

  const doneShare = input.tasks.total > 0 ? Math.round((input.tasks.done / input.tasks.total) * 100) : null;
  sections.push({
    key: "tasks",
    title: t("المهام", "Tasks"),
    lines: [
      t(`${input.tasks.done} من ${input.tasks.total} مهمة خلصت${doneShare === null ? "" : ` (${doneShare}%)`}`, `${input.tasks.done} of ${input.tasks.total} tasks done`),
      input.tasks.overdue > 0 ? t(`${input.tasks.overdue} مهمة عدّى وقتها`, `${input.tasks.overdue} overdue`) : t("مفيش مهام متأخرة", "Nothing overdue"),
    ],
  });

  sections.push({
    key: "habits",
    title: t("العادات", "Habits"),
    lines: [
      t(`${input.habits.doneToday} من ${input.habits.total} عادة اتعملت النهاردة`, `${input.habits.doneToday} of ${input.habits.total} habits done today`),
      input.habits.bestStreak > 0 ? t(`أطول سلسلة: ${input.habits.bestStreak} يوم`, `Longest streak: ${input.habits.bestStreak} days`) : t("لسه مفيش سلسلة متواصلة", "No streak yet"),
    ],
  });

  sections.push({
    key: "health",
    title: t("الصحة", "Health"),
    lines: [
      t(`الخطوات: ${num(input.health.steps, "خطوة", isArabic)}`, `Steps: ${num(input.health.steps, "steps", isArabic)}`),
      t(`النوم: ${input.health.sleepMinutes === null ? "مفيش بيانات" : `${Math.floor(input.health.sleepMinutes / 60)} ساعة و${input.health.sleepMinutes % 60} دقيقة`}`, `Sleep: ${input.health.sleepMinutes === null ? "No data" : `${Math.floor(input.health.sleepMinutes / 60)}h ${input.health.sleepMinutes % 60}m`}`),
      t(`المية: ${num(input.health.waterLiters, "لتر", isArabic)}`, `Water: ${num(input.health.waterLiters, "L", isArabic)}`),
      t(`النبض: ${num(input.health.pulse, "نبضة/دقيقة", isArabic)}`, `Pulse: ${num(input.health.pulse, "bpm", isArabic)}`),
    ],
  });

  const net = input.money.incomeThisMonth - input.money.spentThisMonth;
  sections.push({
    key: "money",
    title: t("الفلوس", "Money"),
    lines: [
      t(`صرفت الشهر ده: ${input.money.spentThisMonth.toLocaleString("ar-EG-u-nu-latn")} ${input.money.currency}`, `Spent this month: ${input.money.spentThisMonth} ${input.money.currency}`),
      t(`دخل الشهر ده: ${input.money.incomeThisMonth.toLocaleString("ar-EG-u-nu-latn")} ${input.money.currency}`, `Income this month: ${input.money.incomeThisMonth} ${input.money.currency}`),
      t(net >= 0 ? `الفاضل: ${net.toLocaleString("ar-EG-u-nu-latn")} ${input.money.currency}` : `زايد عن الدخل: ${Math.abs(net).toLocaleString("ar-EG-u-nu-latn")} ${input.money.currency}`, net >= 0 ? `Left over: ${net} ${input.money.currency}` : `Over income: ${Math.abs(net)} ${input.money.currency}`),
    ],
  });

  if (input.worship) {
    sections.push({
      key: "worship",
      title: t("العبادة", "Worship"),
      lines: [t(`${input.worship.prayersLogged} من ${input.worship.prayersExpected} صلاة متسجلة`, `${input.worship.prayersLogged} of ${input.worship.prayersExpected} prayers logged`)],
    });
  }

  return sections;
}

/** «إيه اللي محتاج تحسنه»: جُمل واضحة مبنية على نفس الأرقام، من غير لوم. */
export function buildImprovements(input: ReportInput): string[] {
  const { isArabic } = input;
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const tips: string[] = [];

  if (input.tasks.overdue > 0) tips.push(t(`${input.tasks.overdue} مهمة عدّى وقتها — ابدأ بواحدة صغيرة منهم بكرة الصبح.`, `${input.tasks.overdue} tasks are overdue — start with one small one tomorrow morning.`));
  if (input.tasks.total > 0 && input.tasks.done / input.tasks.total < 0.5) tips.push(t("أقل من نص مهامك خلصت — قلّل عدد مهام اليوم بدل ما تزحمه.", "Fewer than half your tasks are done — plan fewer tasks a day."));
  if (input.habits.total > 0 && input.habits.doneToday < input.habits.total) tips.push(t("فيه عادات لسه مأدّتهاش النهاردة — واحدة كفاية تحافظ على السلسلة.", "Some habits are still open today — one is enough to keep the streak."));
  if (input.health.sleepMinutes !== null && input.health.sleepMinutes < 420) tips.push(t("نومك أقل من ٧ ساعات — جرّب تنام بدري ٣٠ دقيقة.", "You slept under 7 hours — try going to bed 30 minutes earlier."));
  if (input.health.waterLiters !== null && input.health.waterLiters < 2) tips.push(t("المية أقل من لترين — حط كوباية جنبك دلوقتي.", "Water is under 2 litres — keep a glass next to you."));
  if (input.health.steps !== null && input.health.steps < 5000) tips.push(t("الخطوات أقل من ٥٠٠٠ — مشية ١٠ دقايق بعد الأكل بتفرق.", "Steps are under 5,000 — a 10 minute walk after eating helps."));
  if (input.money.spentThisMonth > input.money.incomeThisMonth) tips.push(t("مصروفك الشهر ده أكتر من دخلك — راجع أكبر بندين قبل آخر الشهر.", "Spending is above income this month — review your two biggest categories."));
  if (input.worship && input.worship.prayersLogged < input.worship.prayersExpected) tips.push(t("فيه صلوات مش متسجلة — التسجيل بيساعدك تشوف إيقاعك.", "Some prayers are not logged — logging helps you see your rhythm."));

  if (!tips.length) tips.push(t("كل حاجة ماشية كويس — كمّل على نفس الإيقاع.", "Everything looks steady — keep the same rhythm."));
  return tips;
}

/** HTML بسيط للتقرير، بالعربي من اليمين، وبيتحوّل PDF على الجهاز. */
export function buildReportHtml(input: ReportInput, sections: ReportSection[], improvements: string[]): string {
  const { isArabic } = input;
  const dir = isArabic ? "rtl" : "ltr";
  const date = input.now.toLocaleDateString("ar-EG-u-nu-latn");
  const blocks = sections
    .map((section) => `<section><h2>${section.title}</h2><ul>${section.lines.map((line) => `<li>${line}</li>`).join("")}</ul></section>`)
    .join("");
  const tips = improvements.map((tip) => `<li>${tip}</li>`).join("");
  return `<!DOCTYPE html><html dir="${dir}" lang="${isArabic ? "ar" : "en"}"><head><meta charset="utf-8" /><style>
    body { font-family: sans-serif; padding: 24px; color: #0b1f33; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    .meta { color: #5b7186; font-size: 12px; margin-bottom: 18px; }
    h2 { font-size: 15px; margin: 18px 0 6px; color: #0f766e; }
    ul { margin: 0; padding-${isArabic ? "right" : "left"}: 18px; }
    li { font-size: 13px; line-height: 22px; }
    .tips { background: #f1fbf9; border: 1px solid #b7ebe2; border-radius: 10px; padding: 12px 16px; margin-top: 20px; }
  </style></head><body>
    <h1>${isArabic ? "تقريري في OMNI LIFE" : "My OMNI LIFE report"}</h1>
    <div class="meta">${date}</div>
    ${blocks}
    <div class="tips"><h2>${isArabic ? "إيه اللي محتاج تحسنه" : "What to improve"}</h2><ul>${tips}</ul></div>
  </body></html>`;
}
