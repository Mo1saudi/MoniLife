/**
 * تصنيفات المصروفات: الافتراضية + اللي المستخدم بيضيفها بنفسه.
 * منطق نقي — بيتختبر لوحده.
 */

export const DEFAULT_EXPENSE_CATEGORIES = [
  "طعام ومشروبات",
  "مواصلات",
  "فواتير وخدمات",
  "تسوق",
  "صحة",
  "تعليم",
  "ترفيه",
  "سحب نقدي",
  "تحويلات",
  "أقساط",
  "أخرى",
];

export function normalizeCategoryName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** بيضيف تصنيف جديد لو مش موجود ومش فاضي. بيرجّع نفس القايمة لو مكرر. */
export function addCustomCategory(categories: string[], name: string): string[] {
  const clean = normalizeCategoryName(name);
  if (clean.length < 2) return categories;
  if (categories.some((entry) => entry === clean)) return categories;
  return [...categories, clean];
}

export function removeCustomCategory(categories: string[], name: string): string[] {
  return categories.filter((entry) => entry !== name);
}

/** كل التصنيفات المتاحة في الاختيار: الافتراضية + المخصصة + اللي مستخدمة فعلًا. */
export function availableCategories(custom: string[], used: string[] = []): string[] {
  const all = [...DEFAULT_EXPENSE_CATEGORIES, ...custom, ...used.map(normalizeCategoryName)];
  return Array.from(new Set(all.filter((entry) => entry.length > 0)));
}
