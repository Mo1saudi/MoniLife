export const promoDiscountTypes = ["percent", "fixed"] as const;
export type PromoDiscountType = (typeof promoDiscountTypes)[number];

export const grantTiers = ["pro", "elite"] as const;
export type GrantTier = (typeof grantTiers)[number];

/** The lowest approved plan price. A discount may never take a request to zero, so the floor stays at 1 EGP. */
export const minimumPromoPriceEgp = 1;

export type PromoCodeInput = {
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  maxUses: number | null;
  expiresAt: string | null;
};

export type PromoCodeLike = {
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  maxUses: number | null;
  expiresAt: string | Date | null;
  active: boolean;
};

export type PromoStatus = "active" | "disabled" | "expired" | "used_up";

export function normalizePromoCode(raw: string) {
  return raw.trim().toUpperCase().replace(/[\s\u200f\u200e]+/g, "");
}

export type PromoValidation = { ok: true; value: PromoCodeInput } | { ok: false; error: string };

export function validatePromoCodeInput(input: { code: string; discountType: string; discountValue: number; maxUses?: number | null; expiresAt?: string | null }, now: Date = new Date()): PromoValidation {
  const code = normalizePromoCode(input.code ?? "");
  if (code.length < 3 || code.length > 24) return { ok: false, error: "الكود لازم يكون بين 3 و24 حرف." };
  if (!/^[A-Z0-9_-]+$/.test(code)) return { ok: false, error: "الكود بيقبل حروف إنجليزي وأرقام وشرطة بس." };
  if (input.discountType !== "percent" && input.discountType !== "fixed") return { ok: false, error: "نوع الخصم لازم نسبة أو مبلغ ثابت." };
  const value = Math.round(Number(input.discountValue));
  if (!Number.isFinite(value) || value <= 0) return { ok: false, error: "قيمة الخصم لازم تكون أكبر من صفر." };
  if (input.discountType === "percent" && (value < 1 || value > 99)) return { ok: false, error: "النسبة لازم تكون من 1 لـ99. للوصول المجاني استخدم منح الاشتراكات." };
  if (input.discountType === "fixed" && value > 98) return { ok: false, error: "المبلغ الثابت لازم يكون أقل من 99 جنيه. للوصول المجاني استخدم منح الاشتراكات." };
  const maxUses = input.maxUses === null || input.maxUses === undefined || Number.isNaN(Number(input.maxUses)) ? null : Math.round(Number(input.maxUses));
  if (maxUses !== null && (maxUses < 1 || maxUses > 100000)) return { ok: false, error: "عدد الاستخدامات لازم يكون من 1 لـ100000، أو سيبه فاضي لعدد غير محدود." };
  let expiresAt: string | null = null;
  if (input.expiresAt) {
    const parsed = new Date(input.expiresAt);
    if (Number.isNaN(parsed.getTime())) return { ok: false, error: "تاريخ الانتهاء مش صحيح." };
    if (parsed.getTime() <= now.getTime()) return { ok: false, error: "تاريخ الانتهاء لازم يكون بعد النهارده." };
    expiresAt = parsed.toISOString();
  }
  return { ok: true, value: { code, discountType: input.discountType, discountValue: value, maxUses, expiresAt } };
}

export function promoStatus(promo: PromoCodeLike, uses: number, now: Date = new Date()): PromoStatus {
  if (!promo.active) return "disabled";
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() <= now.getTime()) return "expired";
  if (promo.maxUses !== null && promo.maxUses !== undefined && uses >= promo.maxUses) return "used_up";
  return "active";
}

export const promoStatusLabels: Record<PromoStatus, { ar: string; en: string }> = {
  active: { ar: "شغال", en: "Active" },
  disabled: { ar: "موقوف", en: "Disabled" },
  expired: { ar: "منتهي", en: "Expired" },
  used_up: { ar: "خلص استخدامه", en: "Used up" },
};

/** Returns the amount taken off a plan price, never letting the price fall below the 1 EGP floor. */
export function computePromoDiscount(priceEgp: number, promo: Pick<PromoCodeLike, "discountType" | "discountValue">) {
  const price = Math.max(0, Math.round(priceEgp));
  const raw = promo.discountType === "percent" ? Math.round((price * promo.discountValue) / 100) : Math.round(promo.discountValue);
  return Math.max(0, Math.min(raw, price - minimumPromoPriceEgp));
}

export function applyPromoToPrice(priceEgp: number, promo: Pick<PromoCodeLike, "discountType" | "discountValue">) {
  const discountEgp = computePromoDiscount(priceEgp, promo);
  return { discountEgp, finalEgp: Math.max(minimumPromoPriceEgp, Math.round(priceEgp) - discountEgp) };
}

/** Human readable check used by the payment screen and the server before a code is accepted. */
export function promoRejectionReason(promo: PromoCodeLike, uses: number, now: Date = new Date()): string | null {
  const status = promoStatus(promo, uses, now);
  if (status === "active") return null;
  if (status === "disabled") return "الكود متوقف حاليًا.";
  if (status === "expired") return "الكود منتهي.";
  return "الكود وصل للحد الأقصى من الاستخدامات.";
}

export type GrantLike = { tier: GrantTier; expiresAt: string | Date | null; revokedAt: string | Date | null };

export type GrantStatus = "active" | "expired" | "revoked";

export function grantStatus(grant: GrantLike, now: Date = new Date()): GrantStatus {
  if (grant.revokedAt) return "revoked";
  if (grant.expiresAt && new Date(grant.expiresAt).getTime() <= now.getTime()) return "expired";
  return "active";
}

export const grantStatusLabels: Record<GrantStatus, { ar: string; en: string }> = {
  active: { ar: "ساري", en: "Active" },
  expired: { ar: "منتهي", en: "Expired" },
  revoked: { ar: "ملغي", en: "Revoked" },
};

export const grantTierLabels: Record<GrantTier, { ar: string; en: string }> = {
  pro: { ar: "برو", en: "Pro" },
  elite: { ar: "إيليت", en: "Elite" },
};

export type GrantValidation = { ok: true; value: { tier: GrantTier; durationDays: number | null; expiresAt: string | null; reason: string | null } } | { ok: false; error: string };

export function validateGrantInput(input: { tier: string; durationDays?: number | null; reason?: string | null }, now: Date = new Date()): GrantValidation {
  if (input.tier !== "pro" && input.tier !== "elite") return { ok: false, error: "اختار برو أو إيليت." };
  const duration = input.durationDays === null || input.durationDays === undefined ? null : Math.round(Number(input.durationDays));
  if (duration !== null && (duration < 1 || duration > 3650)) return { ok: false, error: "المدة لازم تكون من يوم لـ10 سنين، أو سيبة فاضي لاشتراك إيليت بدون نهاية." };
  const reason = input.reason?.trim() ? input.reason.trim().slice(0, 300) : null;
  const expiresAt = duration === null ? null : new Date(now.getTime() + duration * 24 * 60 * 60 * 1000).toISOString();
  return { ok: true, value: { tier: input.tier, durationDays: duration, expiresAt, reason } };
}

/** Maps an active grant onto the tier the app already understands. */
export function grantEntitlementTier(tier: GrantTier) {
  return tier === "elite" ? ("lifetime" as const) : ("pro_monthly" as const);
}
