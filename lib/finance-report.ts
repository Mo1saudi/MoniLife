import { exportReportPdf } from "@/lib/pdf-report";

/**
 * تقرير فلوس PDF: نفس شكل تقرير الصحة، بس للمصاريف والدخل والأقساط.
 * الملف بيتولّد على الجهاز ومابيتبعتش لأي سيرفر.
 */
export type FinanceReportInput = {
  monthLabel: string;
  income: number;
  expenses: number;
  topCategories: Array<{ name: string; amount: number; share: number }>;
  recurring: Array<{ name: string; amount: number; day: number }>;
  budget: number;
  projected: number;
};

const money = (value: number) => `${value.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 0 })} ج.م`;

export function buildFinanceReportHtml(input: FinanceReportInput): string {
  const net = input.income - input.expenses;
  const rows = (items: string[]) => items.map((line) => `<li>${line}</li>`).join("");
  const categories = input.topCategories.length
    ? rows(input.topCategories.slice(0, 8).map((item) => `${item.name}: ${money(item.amount)} (${item.share}%)`))
    : "<li>مفيش مصاريف مسجلة الشهر ده</li>";
  const recurring = input.recurring.length
    ? rows(input.recurring.map((item) => `${item.name}: ${money(item.amount)} كل شهر يوم ${item.day}`))
    : "<li>مفيش مصاريف متكررة مسجلة</li>";

  return `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8" /><style>
    body { font-family: sans-serif; padding: 24px; color: #0b1f33; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    .meta { color: #5b7186; font-size: 12px; margin-bottom: 18px; }
    h2 { font-size: 15px; margin: 18px 0 6px; color: #0f766e; }
    ul { margin: 0; padding-right: 18px; }
    li { font-size: 13px; line-height: 22px; }
  </style></head><body>
    <h1>تقرير الفلوس</h1>
    <div class="meta">${input.monthLabel} · ${new Date().toLocaleDateString("ar-EG-u-nu-latn")}</div>
    <section><h2>الملخص</h2><ul>${rows([
      `دخل ${money(input.income)} · مصروف ${money(input.expenses)} · الصافي ${money(net)}`,
      input.budget > 0 ? `الميزانية ${money(input.budget)} · المتوقع لآخر الشهر ${money(input.projected)}` : "مفيش ميزانية محددة الشهر ده",
    ])}</ul></section>
    <section><h2>أكبر بنود المصروف</h2><ul>${categories}</ul></section>
    <section><h2>المصاريف المتكررة</h2><ul>${recurring}</ul></section>
    <section><h2>ملاحظة</h2><ul><li>الأرقام دي من اللي إنت سجلته في التطبيق. أي بند مالوش بيانات مكتوب جنبه إن مفيش بيانات، مش صفر.</li></ul></section>
  </body></html>`;
}

export async function exportFinancePdf(input: FinanceReportInput): Promise<{ uri: string; shared: boolean }> {
  return exportReportPdf(buildFinanceReportHtml(input), `omni-life-money-${new Date().toISOString().slice(0, 10)}.pdf`);
}
