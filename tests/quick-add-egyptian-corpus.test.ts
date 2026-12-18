import { describe, expect, it } from "vitest";

import { describeQuickIntent, parseQuickAdd } from "../lib/quick-add-intent";

/**
 * ١٥ جملة بالعامية المصرية بالطريقة اللي محمد بيكتب بيها، كاختبار ثابت للفهم.
 * كل سطر ليه النتيجة المتوقعة، وأي تعديل في الفهم لازم يعدّي من هنا.
 */
const corpus: Array<{ line: string; expected: Record<string, unknown>; note: string }> = [
  { line: "صرفت ٤٥ على الغدا", expected: { kind: "expense", amountEgp: 45, category: "أكل" }, note: "غدا = أكل" },
  { line: "دفعت ٣٠٠ كهربا", expected: { kind: "expense", amountEgp: 300, category: "فواتير" }, note: "فاتورة كهربا" },
  { line: "مشيت ٥ كم", expected: { kind: "metric", metric: "distance", value: 5 }, note: "مسافة" },
  { line: "جريت ٣ كيلو", expected: { kind: "metric", metric: "distance", value: 3 }, note: "جري بالكيلو" },
  { line: "دخلت ٢٠٠٠ من الشغل", expected: { kind: "income", amountEgp: 2000 }, note: "دخل مش مصروف" },
  { line: "قبضت ٨٠٠٠ مرتب", expected: { kind: "income", amountEgp: 8000 }, note: "مرتب" },
  { line: "مية ٣ كبايات", expected: { kind: "metric", metric: "water", value: 0.75 }, note: "مية بدون فعل" },
  { line: "شربت لتر ميه", expected: { kind: "metric", metric: "water", value: 1 }, note: "لتر من غير رقم" },
  { line: "سجلت ٢ لتر ميه", expected: { kind: "metric", metric: "water", value: 2 }, note: "سجلت = شربت" },
  { line: "وصلت ١٠ آلاف خطوة", expected: { kind: "metric", metric: "steps", value: 10000 }, note: "آلاف" },
  { line: "نمت ٧ ساعات ونص", expected: { kind: "metric", metric: "sleep", value: 450 }, note: "ونص = نص ساعة" },
  { line: "حاسب ٢٠٠ تصليح عربية", expected: { kind: "expense", amountEgp: 200 }, note: "حاسب = دفع" },
  { line: "دفعت ٥٠ مواصلات", expected: { kind: "expense", amountEgp: 50, category: "مواصلات" }, note: "مواصلات" },
  { line: "دوا الضغط ٩ بالليل", expected: { kind: "medication", name: "الضغط", times: ["21:00"] }, note: "دوا بوقت" },
  { line: "اشتريت هدية بـ٥٠٠", expected: { kind: "expense", amountEgp: 500, category: "هدايا ومشتريات" }, note: "هدية" },
];

describe("quick add corpus: Egyptian Arabic", () => {
  for (const entry of corpus) {
    it(`${entry.note}: «${entry.line}»`, () => {
      expect(parseQuickAdd(entry.line)).toMatchObject(entry.expected);
    });
  }

  it("describes every understood line in plain Arabic before saving", () => {
    expect(describeQuickIntent(parseQuickAdd("دخلت ٢٠٠٠ من الشغل"))).toContain("2000");
    expect(describeQuickIntent(parseQuickAdd("مية ٣ كبايات"))).toContain("0.75");
  });

  it("keeps a plain sentence a task", () => {
    expect(parseQuickAdd("أراجع التقرير بكرة الصبح")).toEqual({ kind: "task", title: "أراجع التقرير بكرة الصبح" });
  });
});
