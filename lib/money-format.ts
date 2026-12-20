/**
 * تنسيق الأرقام والفلوس: مكان واحد للتطبيق كله.
 *
 * القاعدة اللي محمد طلبها: أرقام لاتينية جوه العربي، ومحاذاة يمين. عشان كده بنستخدم
 * `ar-EG-u-nu-latn` (أرقام لاتينية مع لغة عربي) وبندّي الرقم في عزل LRI/PDI لما يبقى
 * جوه جملة عربية، فالرقم مايتقلبش ولا يتلخبط مع اللي جنبه.
 */
const AR_NUMBERS = "ar-EG-u-nu-latn";

export function formatNumber(amount: number, maximumFractionDigits = 0): string {
  return amount.toLocaleString(AR_NUMBERS, { maximumFractionDigits });
}

/** «1,250 ج.م» بالعربي، و«1,250 EGP» بالإنجليزي. */
export function formatMoney(amount: number, isArabic: boolean, maximumFractionDigits = 0): string {
  const value = formatNumber(amount, maximumFractionDigits);
  if (!isArabic) return `${amount.toLocaleString("en-US", { maximumFractionDigits })} EGP`;
  return `\u2066${value}\u2069 ج.م`;
}

/** أي أرقام عربية-هندية في نص المستخدم تتحول لاتيني قبل العرض. */
export function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => {
    const index = "٠١٢٣٤٥٦٧٨٩".indexOf(digit);
    if (index >= 0) return String(index);
    const persian = "۰۱۲۳۴۵۶۷۸۹".indexOf(digit);
    return persian >= 0 ? String(persian) : digit;
  });
}
