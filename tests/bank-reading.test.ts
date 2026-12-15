import { describe, expect, it } from "vitest";

import { parseBankSms } from "../lib/bank-sms-parser";
import { parseBankNotification } from "../lib/bank-notification-parser";
import { dedupeTransactions, isAlreadyRecorded, sumSpending } from "../lib/bank-transaction-merge";
import { applyCorrection, merchantKey } from "../lib/bank-corrections";
import { mergeDrafts } from "../lib/bank-notification-store";
import { canonicalTransactionKey, cleanMerchantName, extractAccountRef, extractBalance, isPromotionalMessage, isSameTransaction } from "../lib/bank-transaction-normalizer";
import { isKnownBankSender, matchBankTemplate } from "../lib/bank-sms-templates";

const at = Date.parse("2026-12-15T18:38:00Z");
const sms = (body: string, address = "CIB", id = 1) => parseBankSms({ _id: id, address, date: at, body });

describe("Egyptian bank message formats", () => {
  it("reads a CIB card purchase with the card, the balance and a clean merchant", () => {
    const parsed = sms("CIB: تم خصم مبلغ EGP 385.00 من بطاقتك المنتهية بـ 4421 لدى TALABAT بتاريخ 15/12. الرصيد المتاح EGP 12,430.55.", "CIB");
    expect(parsed).toMatchObject({ amount: 385, direction: "expense", merchant: "Talabat", bank: "cib", accountLast4: "4421", accountKind: "card", balance: 12430.55, flow: "purchase" });
  });

  it("reads an NBE own-account transfer as a transfer, not spending", () => {
    const parsed = sms("NBE: تم تحويل مبلغ 5,000.00 ج.م من حسابك إلى حسابك 7781 بين حساباتك. الرصيد 21,300.00 ج.م", "NBE");
    expect(parsed?.flow).toBe("own-transfer");
    expect(parsed?.amount).toBe(5000);
  });

  it("marks a refund so it can net off the original purchase", () => {
    const parsed = sms("Banque Misr: تم إضافة مرتجع عملية بمبلغ 1,200.00 ج.م على بطاقتك 3390 لدى NOON", "BM");
    expect(parsed?.flow).toBe("refund");
    expect(parsed?.direction).toBe("income");
  });

  it("keeps fees separate from the purchase amount", () => {
    const parsed = sms("QNB: رسوم عملية شراء 15.00 ج.م على كارت 8899", "QNB");
    expect(parsed?.flow).toBe("fee");
    expect(parsed?.amount).toBe(15);
  });

  it("reads a wallet message written in Arabic-Indic digits", () => {
    const parsed = sms("Vodafone Cash: تم خصم ٧٥٫٥٠ ج.م لتحويل إلى ٠١٠١٢٣٤٥٦٧٨. رصيدك ٢٣٠٫٢٥ ج.م", "VodafoneCash");
    expect(parsed?.amount).toBe(75.5);
    expect(parsed?.balance).toBe(230.25);
    expect(parsed?.bank).toBe("vodafone-cash");
  });

  it("records an InstaPay incoming transfer as income", () => {
    const parsed = sms("InstaPay: تم استلام مبلغ 2,500.00 ج.م من AHMED MOHAMED على رقمك", "InstaPay");
    expect(parsed).toMatchObject({ amount: 2500, direction: "income", bank: "instapay" });
  });

  it("ignores a bank marketing message that only names a discount", () => {
    expect(sms("CIB: استمتع بخصم 20% على مشترياتك من كارفور لفترة محدودة. اعرف أكتر من التطبيق", "CIB")).toBeNull();
    expect(isPromotionalMessage("خصم 15% عند الدفع بكارتك في نون")).toBe(true);
  });

  it("records one movement once when the SMS and the bank notification both arrive", () => {
    const fromSms = sms("CIB: Purchase of EGP 385.00 at TALABAT on 15/12 card ending 4421", "CIB");
    const fromNotification = parseBankNotification({ package: "com.cib.egypt", title: "CIB", body: "Purchase of EGP 385.00 at TALABAT card ending 4421", date: at + 45000 });
    expect(fromSms?.fingerprint).toBe(fromNotification?.fingerprint);
  });

  it("keeps two different amounts apart even in the same minute", () => {
    const first = sms("CIB: Purchase of EGP 385.00 at TALABAT", "CIB", 1);
    const second = sms("CIB: Purchase of EGP 120.00 at TALABAT", "CIB", 2);
    expect(first?.fingerprint).not.toBe(second?.fingerprint);
  });
});

describe("shared normalisation", () => {
  it("cuts the date and the balance out of a merchant name", () => {
    expect(cleanMerchantName("TALABAT بتاريخ 15/12")).toBe("Talabat");
    expect(cleanMerchantName("CARREFOUR MARKET 15/12/2026")).toBe("Carrefour Market");
    expect(cleanMerchantName("صيدلية الشفاء بتاريخ 15/12")).toBe("صيدلية الشفاء");
  });

  it("reads the card or account the money moved on", () => {
    expect(extractAccountRef("بطاقتك المنتهية بـ 4421")).toEqual({ last4: "4421", kind: "card" });
    expect(extractAccountRef("account 7781")).toEqual({ last4: "7781", kind: "account" });
    expect(extractAccountRef("no digits here")).toEqual({ last4: null, kind: null });
  });

  it("reads the balance without confusing it with the amount", () => {
    expect(extractBalance("الرصيد المتاح EGP 12,430.55")).toBe(12430.55);
    expect(extractBalance("لا يوجد رصيد مذكور")).toBeNull();
  });

  it("matches the same movement across a twenty minute window and nothing beyond it", () => {
    const key = canonicalTransactionKey({ amount: 385, last4: "4421", merchant: "Talabat", direction: "expense" });
    expect(isSameTransaction({ fingerprint: key, occurredAt: "2026-12-15T18:38:00Z" }, { fingerprint: key, occurredAt: "2026-12-15T18:44:00Z" })).toBe(true);
    expect(isSameTransaction({ fingerprint: key, occurredAt: "2026-12-15T18:38:00Z" }, { fingerprint: key, occurredAt: "2026-12-15T21:10:00Z" })).toBe(false);
  });

  it("knows the Egyptian bank and wallet senders", () => {
    expect(matchBankTemplate({ sender: "CIB", body: "" })?.id).toBe("cib");
    expect(isKnownBankSender("NBE")).toBe(true);
    expect(isKnownBankSender("+201234567890")).toBe(false);
    expect(matchBankTemplate({ sender: "unknown", body: "InstaPay: تم استلام مبلغ" })?.id).toBe("instapay");
  });
});

describe("merging the two sources and what the user teaches", () => {
  const fromSms = () => sms("CIB: Purchase of EGP 385.00 at TALABAT on 15/12 card ending 4421", "CIB");
  const fromNotification = (offset = 45000) => parseBankNotification({ package: "com.cib.egypt", title: "CIB", body: "Purchase of EGP 385.00 at TALABAT card ending 4421", date: at + offset });

  it("keeps one entry when the SMS and the notification describe one purchase", () => {
    expect(dedupeTransactions([fromSms()!, fromNotification()!])).toHaveLength(1);
  });

  it("keeps two entries when the same shop charged twice", () => {
    const first = sms("CIB: Purchase of EGP 385.00 at TALABAT on 15/12 card ending 4421", "CIB", 1);
    const later = sms("CIB: Purchase of EGP 385.00 at TALABAT on 15/12 card ending 4421", "CIB", 2);
    const laterInTime = { ...later!, occurredAt: new Date(at + 55 * 60_000).toISOString() };
    expect(dedupeTransactions([first!, laterInTime])).toHaveLength(2);
  });

  it("sees an already recorded entry so a rescan adds nothing", () => {
    const transaction = fromSms()!;
    const ledger = [{ fingerprint: transaction.fingerprint, occurredAt: transaction.occurredAt }];
    expect(isAlreadyRecorded(transaction, ledger)).toBe(true);
    expect(isAlreadyRecorded(transaction, [{ fingerprint: "sms-other", occurredAt: transaction.occurredAt }])).toBe(false);
  });

  it("nets a refund off the purchase instead of reading it as income", () => {
    expect(sumSpending([{ amount: 1200, transactionDirection: "expense" }, { amount: 1200, transactionDirection: "income", flow: "refund" }])).toBe(0);
    expect(sumSpending([{ amount: 1200, transactionDirection: "expense" }, { amount: 5000, transactionDirection: "income" }])).toBe(1200);
  });

  it("applies a merchant name and category the user corrected", () => {
    const corrections = [{ merchantKey: merchantKey("Talabat"), title: "طلبات", category: "طعام ومشروبات", at: new Date().toISOString() }];
    expect(applyCorrection({ merchant: "Talabat", category: "أخرى" }, corrections)).toMatchObject({ merchant: "طلبات", category: "طعام ومشروبات" });
    expect(applyCorrection({ merchant: "Uber", category: "مواصلات" }, corrections)).toMatchObject({ merchant: "Uber" });
  });

  it("does not add the same captured notification to the inbox twice", () => {
    const draft = { ...fromNotification()!, id: "notif-a" };
    expect(mergeDrafts([], [draft])).toHaveLength(1);
    expect(mergeDrafts([{ ...draft, status: "pending", capturedAt: new Date().toISOString() }], [{ ...draft, id: "notif-b" }])).toHaveLength(1);
  });
});
