/**
 * حاسبة الزكاة: تجمع اللي معاك (فلوس + ذهب + فضة + أسهم/استثمارات)، تشيل اللي عليك،
 * وتقارن بالنصاب. النصاب = ٨٥ جرام ذهب أو ٥٩٥ جرام فضة، وبناخد الأقل عشان يكون أرفق
 * بالناس وأوسع في الوجوب (اللي عليه فلوس يزكي لو وصل نصاب الفضة حتى لو مبلغش نصاب الذهب).
 *
 * أسعار الذهب والفضة بيدخلها المستخدم — مفيش سعر ثابت في الكود، لأن السعر بيتغير كل يوم.
 */
export const ZAKAT_RATE = 0.025;
export const GOLD_NISAB_GRAMS = 85;
export const SILVER_NISAB_GRAMS = 595;

export type ZakatInput = {
  cash: number;
  goldGrams: number;
  goldPricePerGram: number;
  silverGrams: number;
  silverPricePerGram: number;
  investments: number;
  debts: number;
};

export const EMPTY_ZAKAT_INPUT: ZakatInput = {
  cash: 0,
  goldGrams: 0,
  goldPricePerGram: 0,
  silverGrams: 0,
  silverPricePerGram: 0,
  investments: 0,
  debts: 0,
};

export type ZakatResult = {
  goldValue: number;
  silverValue: number;
  grossWealth: number;
  netWealth: number;
  goldNisabValue: number;
  silverNisabValue: number;
  nisabValue: number;
  nisabBasis: "gold" | "silver" | "unknown";
  reachedNisab: boolean;
  due: number;
};

function safe(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function calculateZakat(input: ZakatInput): ZakatResult {
  const goldValue = safe(input.goldGrams) * safe(input.goldPricePerGram);
  const silverValue = safe(input.silverGrams) * safe(input.silverPricePerGram);
  const grossWealth = safe(input.cash) + goldValue + silverValue + safe(input.investments);
  const netWealth = Math.max(0, grossWealth - safe(input.debts));

  const goldNisabValue = GOLD_NISAB_GRAMS * safe(input.goldPricePerGram);
  const silverNisabValue = SILVER_NISAB_GRAMS * safe(input.silverPricePerGram);

  // لازم سعر واحد على الأقل عشان النصاب يبقى له معنى.
  const candidates: Array<{ basis: "gold" | "silver"; value: number }> = [];
  if (goldNisabValue > 0) candidates.push({ basis: "gold", value: goldNisabValue });
  if (silverNisabValue > 0) candidates.push({ basis: "silver", value: silverNisabValue });
  candidates.sort((a, b) => a.value - b.value);

  const nisabValue = candidates[0]?.value ?? 0;
  const nisabBasis = candidates[0]?.basis ?? "unknown";
  const reachedNisab = nisabValue > 0 && netWealth >= nisabValue;

  return {
    goldValue,
    silverValue,
    grossWealth,
    netWealth,
    goldNisabValue,
    silverNisabValue,
    nisabValue,
    nisabBasis,
    reachedNisab,
    due: reachedNisab ? Math.round(netWealth * ZAKAT_RATE * 100) / 100 : 0,
  };
}

export function zakatSummaryAr(result: ZakatResult, money: (value: number) => string): string {
  if (result.nisabValue <= 0) return "اكتب سعر جرام الذهب أو الفضة الأول عشان نحسب النصاب.";
  if (!result.reachedNisab) return `فلوسك ${money(result.netWealth)} ولسه تحت النصاب (${money(result.nisabValue)}) — مفيش زكاة عليك.`;
  return `زكاتك ${money(result.due)} على صافي ${money(result.netWealth)} بعد ما شلنا اللي عليك.`;
}
