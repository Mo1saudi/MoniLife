import { describe, expect, it } from "vitest";

import { buildCapturedTransactionNotice, parseBankTransactionResponse } from "@/lib/bank-transaction-notification";

describe("buildCapturedTransactionNotice", () => {
  it("names the merchant, the amount and the suggested category in Arabic", () => {
    const { title, body } = buildCapturedTransactionNotice({ id: "t1", merchant: "Starbucks", amount: 145, categoryLabel: "طعام ومشروبات", isArabic: true });
    expect(title).toContain("Starbucks");
    expect(body).toContain("طعام ومشروبات");
    expect(body).toContain("145");
    expect(body).not.toMatch(/[٠-٩]/);
    expect(body).toContain("غيّر التصنيف");
  });

  it("falls back to a plain title when the merchant is missing", () => {
    expect(buildCapturedTransactionNotice({ id: "t1", merchant: "  ", amount: 20, categoryLabel: "أخرى", isArabic: true }).title).toBe("اتسجلت عملية");
  });

  it("writes English copy when the app is in English", () => {
    const { title, body } = buildCapturedTransactionNotice({ id: "t1", merchant: "Carrefour", amount: 300, categoryLabel: "Food", isArabic: false });
    expect(title).toContain("Transaction recorded");
    expect(body).toContain("EGP");
    expect(body).toContain("Change category");
  });
});

describe("parseBankTransactionResponse", () => {
  const notification = (source: string) => ({ request: { content: { data: { source, target: { kind: "finance", id: "draft-9" } } } } });

  it("reads the id from the change-category button", () => {
    expect(parseBankTransactionResponse({ actionIdentifier: "OMNI_BANK_RECATEGORIZE", notification: notification("bank-transaction") })).toBe("draft-9");
  });

  it("reads the id when the notification itself is opened", () => {
    expect(parseBankTransactionResponse({ actionIdentifier: "expo.modules.notifications.actions.DEFAULT", notification: notification("bank-transaction") })).toBe("draft-9");
  });

  it("ignores notifications from any other source", () => {
    expect(parseBankTransactionResponse({ actionIdentifier: "OMNI_BANK_RECATEGORIZE", notification: notification("habit") })).toBeNull();
  });
});
