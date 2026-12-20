import { describe, expect, it } from "vitest";

import { canAddDailyManualTransaction, countDailyManualTransactions, FREE_DAILY_TRANSACTION_LIMIT, isRecordedOnDate, parsePositiveEgpAmount } from "../lib/daily-expense-rules";

describe("daily expense rules", () => {
  it("accepts valid EGP amounts written with Arabic or Latin digits", () => {
    expect(parsePositiveEgpAmount("١٬٢٣٤٫٥٠")).toBe(1234.5);
    expect(parsePositiveEgpAmount("125.75")).toBe(125.75);
  });

  it("rejects non-positive and invalid expense amounts", () => {
    expect(parsePositiveEgpAmount("0")).toBeNull();
    expect(parsePositiveEgpAmount("غير صحيح")).toBeNull();
  });

  it("keeps daily totals limited to entries recorded on the selected day", () => {
    // اليوم محلي زي ما التطبيق بيحسبه، مش UTC
    const day = new Date(2026, 7, 19, 12, 0, 0);
    expect(isRecordedOnDate(new Date(2026, 7, 19, 8, 0, 0).toISOString(), day)).toBe(true);
    expect(isRecordedOnDate(new Date(2026, 7, 18, 23, 59, 0).toISOString(), day)).toBe(false);
  });

  it("allows three manual daily transactions on Free and leaves SMS imports outside the user entry cap", () => {
    const today = new Date(2026, 7, 21, 12, 0, 0);
    const entries = [
      { kind: "daily_expense", recordedAt: new Date(2026, 7, 21, 8, 0, 0).toISOString(), source: "manual" as const },
      { kind: "daily_expense", recordedAt: new Date(2026, 7, 21, 9, 0, 0).toISOString(), source: "manual" as const },
      { kind: "daily_expense", recordedAt: new Date(2026, 7, 21, 10, 0, 0).toISOString(), source: "manual" as const },
      { kind: "daily_expense", recordedAt: new Date(2026, 7, 21, 11, 0, 0).toISOString(), source: "sms" as const },
    ];
    expect(FREE_DAILY_TRANSACTION_LIMIT).toBe(3);
    expect(countDailyManualTransactions(entries, today)).toBe(3);
    expect(canAddDailyManualTransaction(entries, false, today)).toBe(false);
    expect(canAddDailyManualTransaction(entries, true, today)).toBe(true);
  });
});
