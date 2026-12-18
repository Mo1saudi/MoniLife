import { describe, expect, it } from "vitest";

import { parseBankSms } from "../lib/bank-sms-parser";
import { parseBankNotification } from "../lib/bank-notification-parser";
import { parseMessageDate, resolveOccurredAt } from "../lib/bank-message-date";
import { dedupeTransactions, isAlreadyRecorded, sumSpending } from "../lib/bank-transaction-merge";
import { applyCorrection, merchantKey } from "../lib/bank-corrections";
import { mergeDrafts } from "../lib/bank-notification-store";
import { canonicalTransactionKey, cleanMerchantName, extractAccountRef, extractBalance, isPromotionalMessage, isSameTransaction } from "../lib/bank-transaction-normalizer";
import { isBankApp, isKnownBankSender, matchBankTemplate } from "../lib/bank-sms-templates";

const at = Date.parse("2026-12-15T18:38:00Z");
const sms = (body: string, address = "CIB", id = 1) => parseBankSms({ _id: id, address, date: at, body });

describe("wallets and apps the user actually pays with", () => {
  const cases: [string, string, string][] = [
    ["WE Pay", "WE Pay: تم دفع EGP 120.00 لدى KAZYOUN من محفظتك. رصيدك EGP 540.00.", "WE Pay"],
    ["ValU", "ValU: تمت عملية شراء بمبلغ EGP 899.00 لدى NOON. المتبقي في حدك EGP 3,101.", "ValU"],
    ["Aman", "Aman: تم خصم EGP 250.00 من محفظتك لدى CARREFOUR. رصيدك EGP 1,050.", "Aman"],
    ["Masary", "Masary: تم دفع EGP 75.00 لدى UBER من محفظتك.", "Masary"],
    ["بنك القاهرة", "بنك القاهرة: تم خصم مبلغ EGP 1,200.00 من حسابك لدى SOUQ.", "بنك القاهرة"],
    ["ADIB", "ADIB: purchase of EGP 300.00 at METRO MARKET with your card ending 8891.", "ADIB"],
  ];
  for (const [label, body, sender] of cases) {
    it(`recognises ${label} and reads the amount`, () => {
      const template = matchBankTemplate({ sender, body });
      expect(template?.label).toBe(label);
      const parsed = sms(body, sender);
      expect(parsed?.amount ?? 0).toBeGreaterThan(0);
      expect(parsed?.direction).toBe("expense");
    });
  }
  it("keeps every wallet template reachable from its own sender id", () => {
    for (const sender of ["vodafonecash", "etisalatcash", "orangecash", "instapay", "telda", "meeza", "fawry", "bee", "wepay", "valu", "aman", "masary"]) {
      expect(isKnownBankSender(sender), sender).toBe(true);
    }
  });
});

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

  it("names an incoming transfer by what it is, not by a fragment of the message", () => {
    const incoming = sms("بنك مصر: تم إيداع مبلغ 2,500.00 ج.م في حسابك المنتهي بـ 1234 من تحويل وارد بتاريخ 18/12. الرصيد المتاح 14,930.55 ج.م.", "بنك مصر");
    expect(incoming?.direction).toBe("income");
    expect(incoming?.merchant).toBe("تحويل وارد");
    const salary = sms("CIB: Salary of EGP 18,000.00 credited to your account ending 4421 on 18/12.", "CIB");
    expect(salary?.direction).toBe("income");
    expect(salary?.merchant).toBe("راتب");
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

describe("when the movement actually happened", () => {
  const cairoDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });

  it("reads the date in every form Egyptian banks print", () => {
    expect(parseMessageDate("بتاريخ 15/12")).toEqual({ day: 15, month: 12, year: undefined });
    expect(parseMessageDate("15-12-2026")).toEqual({ day: 15, month: 12, year: 2026 });
    expect(parseMessageDate("2026/11/03")).toEqual({ day: 3, month: 11, year: 2026 });
    expect(parseMessageDate("١٥/١٢/٢٠٢٦")).toEqual({ day: 15, month: 12, year: 2026 });
    expect(parseMessageDate("15 ديسمبر 2026")).toEqual({ day: 15, month: 12, year: 2026 });
    expect(parseMessageDate("3 Nov 2026")).toEqual({ day: 3, month: 11, year: 2026 });
    expect(parseMessageDate("CIB: Purchase of EGP 385.00 at TALABAT")).toBeNull();
  });

  it("keeps an old message in its own month instead of the scan day", () => {
    const old = sms("CIB: Purchase of EGP 385.00 at TALABAT on 20/11 card ending 4421", "CIB");
    // The fixture arrives on 15 December; the movement itself was on 20 November.
    expect(old?.occurredAt).toBeDefined();
    expect(cairoDay(old!.occurredAt)).toBe("2026-11-20");
  });

  it("takes the missing year from the arrival date and rolls back a December message read in January", () => {
    expect(cairoDay(resolveOccurredAt("تم خصم 100 ج.م بتاريخ 15/12", Date.parse("2026-12-16T09:00:00Z")))).toBe("2026-12-15");
    expect(cairoDay(resolveOccurredAt("تم خصم 100 ج.م بتاريخ 28/12", Date.parse("2026-01-03T09:00:00Z")))).toBe("2025-12-28");
  });

  it("falls back to the arrival moment when the message has no date, never the scan moment", () => {
    const arrived = Date.parse("2026-10-02T07:15:00Z");
    expect(resolveOccurredAt("CIB: Purchase of EGP 20.00 at TALABAT card ending 4421", arrived)).toBe(new Date(arrived).toISOString());
  });

  it("keeps a Cairo day intact across daylight saving", () => {
    expect(cairoDay(resolveOccurredAt("15/07/2026", Date.parse("2026-12-15T09:00:00Z")))).toBe("2026-07-15");
    expect(cairoDay(resolveOccurredAt("15/01/2026", Date.parse("2026-12-15T09:00:00Z")))).toBe("2026-01-15");
  });
});

describe("one movement, whichever path captured it", () => {
  it("does not record a movement twice when the SMS is rescanned after its notification", () => {
    const transaction = sms("CIB: Purchase of EGP 385.00 at TALABAT on 15/12 card ending 4421", "CIB")!;
    const ledger = [{ fingerprint: transaction.fingerprint, occurredAt: transaction.occurredAt }];
    expect(isAlreadyRecorded(transaction, ledger)).toBe(true);
  });

  it("treats the SMS and the notification as one even when they arrive minutes apart", () => {
    const message = sms("CIB: Purchase of EGP 385.00 at TALABAT on 15/12 card ending 4421", "CIB")!;
    const notification = parseBankNotification({ package: "com.cib.egypt", title: "CIB", body: "Purchase of EGP 385.00 at TALABAT on 15/12 card ending 4421", date: at + 7 * 60_000 })!;
    expect(message.fingerprint).toBe(notification.fingerprint);
    expect(isSameTransaction(message, notification)).toBe(true);
  });

  it("keeps the same movement out of the list when it is captured again a month later", () => {
    const transaction = sms("CIB: Purchase of EGP 385.00 at TALABAT on 20/11 card ending 4421", "CIB")!;
    // A rescan weeks later sees the same message: the recorded date is the message date, so it still matches.
    expect(isAlreadyRecorded(transaction, [{ fingerprint: transaction.fingerprint, occurredAt: transaction.occurredAt }])).toBe(true);
  });
});

describe("only banks and wallets are money (Mohamed, Dec 17, 2026)", () => {
  it("drops a message from a non-bank sender even when it carries an amount and a debit word", () => {
    const shop = "Talabat: تم خصم 250.00 ج.م من محفظتك على الطلب رقم 8812. رصيدك 90 ج.م.";
    expect(parseBankSms({ _id: 9, address: "Talabat", date: at, body: shop })).toBeNull();
    const telco = "Vodafone: تم دفع 300 جنيه مقابل باقة الإنترنت. رصيدك 12 جنيه.";
    expect(parseBankSms({ _id: 10, address: "Vodafone", date: at, body: telco })).not.toBeNull();
    const store = "Amazon: payment of EGP 1200.00 received. Balance 0.";
    expect(parseBankSms({ _id: 11, address: "Amazon", date: at, body: store })).toBeNull();
  });

  it("drops a notification from an app that is not a bank, wallet or payment service", () => {
    const food = parseBankNotification({ package: "com.talabat", app: "Talabat", title: "Talabat", body: "تم خصم EGP 250.00 على طلبك رقم 8812" });
    expect(food).toBeNull();
    const shop = parseBankNotification({ package: "com.amazon.mShop.android.shopping", app: "Amazon", title: "Amazon", body: "Payment of EGP 1200.00 was successful" });
    expect(shop).toBeNull();
    const bank = parseBankNotification({ package: "com.cib.egypt", app: "CIB", title: "CIB", body: "Purchase of EGP 385.00 at TALABAT card ending 4421" });
    expect(bank?.amount).toBe(385);
  });

  it("keeps every known bank and wallet app on the allowlist", () => {
    for (const pkg of ["com.cib.egypt", "com.banquemisr.mobile", "com.vodafone.cash", "eg.com.instapay", "com.fawry.app", "com.telda.app"]) {
      expect(isBankApp({ package: pkg }), pkg).toBe(true);
    }
    expect(isBankApp({ package: "com.talabat" })).toBe(false);
    expect(isBankApp({ label: "Talabat" })).toBe(false);
  });
});
