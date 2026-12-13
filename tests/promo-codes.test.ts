import { expect, it } from "vitest";
import { applyPromoToPrice, computePromoDiscount, grantStatus, normalizePromoCode, promoRejectionReason, promoStatus, validateGrantInput, validatePromoCodeInput, type PromoCodeLike } from "../shared/promo-codes";

const now = new Date(2026, 11, 13, 18, 0);
const promo = (over: Partial<PromoCodeLike> = {}): PromoCodeLike => ({ code: "EID25", discountType: "percent", discountValue: 25, maxUses: 50, expiresAt: new Date(2026, 11, 31).toISOString(), active: true, ...over });

it("normalizes codes so a code typed with spaces or lower case still matches", () => {
  expect(normalizePromoCode("  eid 25 ")).toBe("EID25");
  expect(normalizePromoCode("عرض‏2026")).toBe("عرض2026");
});

it("accepts a normal code and rejects unsafe or zero-price values", () => {
  expect(validatePromoCodeInput({ code: "eid25", discountType: "percent", discountValue: 25, maxUses: 50, expiresAt: "2027-01-01T00:00:00.000Z" }, now).ok).toBe(true);
  expect(validatePromoCodeInput({ code: "ab", discountType: "percent", discountValue: 10 }, now).ok).toBe(false);
  const spaced = validatePromoCodeInput({ code: "EID 25", discountType: "percent", discountValue: 10 }, now);
  expect(spaced.ok && spaced.value.code).toBe("EID25");
  expect(validatePromoCodeInput({ code: "EID25", discountType: "percent", discountValue: 100 }, now).ok).toBe(false);
  expect(validatePromoCodeInput({ code: "EID25", discountType: "fixed", discountValue: 99 }, now).ok).toBe(false);
  expect(validatePromoCodeInput({ code: "EID25", discountType: "percent", discountValue: 10, expiresAt: "2026-12-01T00:00:00.000Z" }, now).ok).toBe(false);
  expect(validatePromoCodeInput({ code: "EID25", discountType: "percent", discountValue: 10, maxUses: 0 }, now).ok).toBe(false);
});

it("never lets a discount take a request below one pound", () => {
  expect(applyPromoToPrice(99, promo())).toEqual({ discountEgp: 25, finalEgp: 74 });
  expect(applyPromoToPrice(1999, promo({ discountType: "fixed", discountValue: 98 }))).toEqual({ discountEgp: 98, finalEgp: 1901 });
  expect(computePromoDiscount(99, promo({ discountType: "percent", discountValue: 99 }))).toBe(98);
  expect(applyPromoToPrice(99, promo({ discountType: "percent", discountValue: 99 }))).toEqual({ discountEgp: 98, finalEgp: 1 });
});

it("reports why a code is unusable and stays quiet for a usable one", () => {
  expect(promoRejectionReason(promo(), 10, now)).toBeNull();
  expect(promoStatus(promo({ active: false }), 0, now)).toBe("disabled");
  expect(promoStatus(promo({ expiresAt: new Date(2026, 11, 1).toISOString() }), 0, now)).toBe("expired");
  expect(promoStatus(promo({ maxUses: 5 }), 5, now)).toBe("used_up");
  expect(promoStatus(promo({ maxUses: null }), 5000, now)).toBe("active");
  expect(promoRejectionReason(promo({ maxUses: 5 }), 5, now)).toContain("الأقصى");
});

it("grants stay active until their date, then expire, and a revoke wins over the date", () => {
  const later = new Date(2027, 0, 1);
  expect(grantStatus({ tier: "pro", expiresAt: new Date(2026, 11, 20).toISOString(), revokedAt: null }, now)).toBe("active");
  expect(grantStatus({ tier: "pro", expiresAt: new Date(2026, 11, 20).toISOString(), revokedAt: null }, later)).toBe("expired");
  expect(grantStatus({ tier: "elite", expiresAt: null, revokedAt: null }, later)).toBe("active");
  expect(grantStatus({ tier: "elite", expiresAt: null, revokedAt: now.toISOString() }, later)).toBe("revoked");
});

it("turns a chosen duration into an expiry date and refuses impossible ones", () => {
  const ok = validateGrantInput({ tier: "pro", durationDays: 30, reason: "دعم" }, now);
  expect(ok.ok).toBe(true);
  if (ok.ok) expect(new Date(ok.value.expiresAt!).getTime() - now.getTime()).toBe(30 * 24 * 60 * 60 * 1000);
  expect(validateGrantInput({ tier: "pro", durationDays: 0 }, now).ok).toBe(false);
  expect(validateGrantInput({ tier: "gold", durationDays: 30 }, now).ok).toBe(false);
  const elite = validateGrantInput({ tier: "elite", durationDays: null }, now);
  expect(elite.ok && elite.value.expiresAt).toBeNull();
});
