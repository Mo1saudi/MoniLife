import { describe, expect, it } from "vitest";

import { sourceSummaryLine, summarizeSources } from "@/lib/finance-source-summary";

const now = new Date("2026-12-21T10:00:00Z");
const thisMonth = "2026-12-10T09:00:00Z";
const lastMonth = "2026-11-10T09:00:00Z";

describe("summarizeSources", () => {
  it("counts each source for the current month only", () => {
    const summary = summarizeSources(
      [
        { source: "notification", recordedAt: thisMonth, kind: "daily_expense" },
        { source: "notification", recordedAt: thisMonth, kind: "daily_expense" },
        { source: "sms", recordedAt: thisMonth, kind: "daily_expense" },
        { recordedAt: thisMonth, kind: "daily_expense" },
        { source: "notification", recordedAt: lastMonth, kind: "daily_expense" },
        { source: "notification", recordedAt: thisMonth, kind: "subscription" },
      ],
      now,
    );
    expect(summary).toEqual({ notification: 2, sms: 1, manual: 1, total: 4 });
  });

  it("treats an unknown source as manual", () => {
    expect(summarizeSources([{ source: "whatever", recordedAt: thisMonth }], now).manual).toBe(1);
  });

  it("skips an entry with no date instead of counting it", () => {
    expect(summarizeSources([{ source: "sms" }], now).total).toBe(0);
  });
});

describe("sourceSummaryLine", () => {
  it("lists only the sources that were used, with latin digits", () => {
    const line = sourceSummaryLine({ notification: 12, sms: 5, manual: 3, total: 20 }, true);
    expect(line).toBe("مصادر التسجيل: 12 إشعارات بنك · 5 رسائل بنك · 3 تسجيل يدوي");
    expect(line).not.toMatch(/[٠-٩]/);
  });

  it("says so when the month is empty", () => {
    expect(sourceSummaryLine({ notification: 0, sms: 0, manual: 0, total: 0 }, true)).toContain("لسه");
  });
});
