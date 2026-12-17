import { describe, expect, it } from "vitest";

import { isVerificationMessage, parseBankNotification } from "@/lib/bank-notification-parser";

describe("verification messages never become expenses", () => {
  it("recognises an OTP message even when it carries an amount", () => {
    const otp = "CIB: رمز التحقق 482913. لا تشاركه مع أي حد. حد السحب 5000 جنيه.";
    expect(isVerificationMessage(otp)).toBe(true);
    expect(parseBankNotification({ app: "CIB", body: otp })).toBeNull();
  });

  it("still parses a real debit message", () => {
    const draft = parseBankNotification({
      app: "CIB",
      body: "CIB: تم خصم EGP 245.00 من بطاقتك المنتهية 4321 لدى سوبر ماركت النور في 17/12/2026",
    });
    expect(draft).not.toBeNull();
    expect(draft?.amount).toBe(245);
    expect(draft?.direction).toBe("expense");
  });
});
