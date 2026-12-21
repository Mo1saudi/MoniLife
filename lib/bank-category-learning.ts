import AsyncStorage from "@react-native-async-storage/async-storage";

import type { BankSmsCategory } from "./bank-sms-parser";

/**
 * التصنيف اللي بيتعلم من المستخدم.
 *
 * القواعد بتعرف التصنيف الغالب، لكن كل واحد بيصنّف مشترياته بطريقته (قهوة الصبح عنده «أكل»
 * مش «ترفيه»). هنا بنحفظ تصحيحاته على الجهاز، وبنستخدمها قبل القاعدة الجاهزة.
 * كل حاجة محلية: مفيش اسم تاجر بيطلع من الجهاز.
 */
const STORAGE_KEY = "omni-life:bank-category-learning:v1";

export type LearnedCategory = { category: BankSmsCategory; count: number; at: string };
export type LearnedMap = Record<string, LearnedCategory>;

/** مفتاح التاجر: حروف صغيرة، من غير أرقام أو رموز، عشان «Starbucks 1234» و«starbucks» يبقوا واحد. */
export function merchantKey(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[^a-z\u0600-\u06ff ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function loadLearnedCategories(): Promise<LearnedMap> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LearnedMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveLearnedCategories(map: LearnedMap): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

/** كل تصحيح بيتحفظ. التصنيف اللي المستخدم اختاره بياخد وزن أعلى من القاعدة. */
export async function learnCategoryCorrection(merchant: string, category: BankSmsCategory): Promise<LearnedMap> {
  const key = merchantKey(merchant);
  if (!key) return loadLearnedCategories();
  const map = await loadLearnedCategories();
  const current = map[key];
  const next: LearnedMap = {
    ...map,
    [key]: { category, count: (current?.category === category ? current.count : 0) + 1, at: new Date().toISOString() },
  };
  await saveLearnedCategories(next);
  return next;
}

/** التصنيف اللي المستخدم اختاره قبل كده لنفس التاجر، لو موجود. */
export function preferredCategory(merchant: string, map: LearnedMap): BankSmsCategory | null {
  const key = merchantKey(merchant);
  if (!key) return null;
  const learned = map[key];
  return learned && learned.count > 0 ? learned.category : null;
}

/** تصنيف نهائي: تصحيح المستخدم الأول، وبعده القاعدة الجاهزة. */
export function resolveCategory(merchant: string, ruleCategory: BankSmsCategory, map: LearnedMap): { category: BankSmsCategory; learned: boolean } {
  const learned = preferredCategory(merchant, map);
  return learned ? { category: learned, learned: true } : { category: ruleCategory, learned: false };
}

export async function clearLearnedCategories(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
