import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * وضع مركّز: بيخفي الكروت الجانبية من شاشة اليوم (الدوا، التمرين، المشاريع، النظرة السريعة،
 * طاقة اليوم، الاقتباس، النقاط، تلميح اليوم) ويسيب الأساسي بس: الصلاة، خطة اليوم، المهام، العادات.
 * الاختيار بيتحفظ على الجهاز.
 */
const KEY = "omni-life:focus-mode:v1";

export async function loadFocusMode(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === "on";
  } catch {
    return false;
  }
}

export async function saveFocusMode(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY, enabled ? "on" : "off").catch(() => undefined);
}

/** الكروت اللي بتتشال في وضع مركّز — قايمة واحدة عشان الشاشة والإعدادات يتكلموا نفس الكلام. */
export const FOCUS_MODE_HIDDEN_CARDS = [
  "medication",
  "workout",
  "projects",
  "quick-summary",
  "energy",
  "quote",
  "guidance-tip",
  "gamification",
] as const;

export function isCardHiddenByFocusMode(focusMode: boolean, card: (typeof FOCUS_MODE_HIDDEN_CARDS)[number]): boolean {
  return focusMode && (FOCUS_MODE_HIDDEN_CARDS as readonly string[]).includes(card);
}
