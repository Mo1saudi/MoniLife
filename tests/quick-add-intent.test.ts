import { describe, expect, it } from "vitest";

import { describeQuickIntent, parseQuickAdd } from "../lib/quick-add-intent";

describe("quick add understands Egyptian Arabic", () => {
  it("reads an amount with a category as an expense", () => {
    expect(parseQuickAdd("١٠٠ بنزين")).toEqual({ kind: "expense", amountEgp: 100, label: "بنزين", category: "بنزين" });
    expect(parseQuickAdd("دفعت 250 أكل")).toEqual({ kind: "expense", amountEgp: 250, label: "أكل", category: "أكل" });
    expect(parseQuickAdd("قهوة 30")).toMatchObject({ kind: "expense", amountEgp: 30, category: "قهوة" });
  });

  it("reads activity numbers as health readings", () => {
    expect(parseQuickAdd("مشيت ٥ كم")).toMatchObject({ kind: "metric", metric: "distance", value: 5 });
    expect(parseQuickAdd("٧٤٢١ خطوة")).toMatchObject({ kind: "metric", metric: "steps", value: 7421 });
    expect(parseQuickAdd("شربت ٢ كوباية مية")).toMatchObject({ kind: "metric", metric: "water", value: 0.5 });
    expect(parseQuickAdd("وزني ٨٠")).toMatchObject({ kind: "metric", metric: "weight", value: 80 });
    expect(parseQuickAdd("نمت ٧ ساعات")).toMatchObject({ kind: "metric", metric: "sleep", value: 420 });
  });

  it("reads a medication with its time", () => {
    expect(parseQuickAdd("دوا الضغط ٩")).toEqual({ kind: "medication", name: "الضغط", times: ["09:00"] });
    expect(parseQuickAdd("حبة السكر 21:30")).toMatchObject({ kind: "medication", times: ["21:30"] });
  });

  it("leaves ordinary sentences as tasks", () => {
    expect(parseQuickAdd("اتصل بأحمد بكرة")).toEqual({ kind: "task", title: "اتصل بأحمد بكرة" });
    expect(parseQuickAdd("أراجع التقرير")).toEqual({ kind: "task", title: "أراجع التقرير" });
  });

  it("describes what it understood so the user can check before saving", () => {
    expect(describeQuickIntent(parseQuickAdd("١٠٠ بنزين"))).toBe("مصروف 100 ج.م — بنزين");
  });
});
