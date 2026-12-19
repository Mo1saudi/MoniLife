import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * حجم خط التطبيق: صغير / عادي / كبير. الرقم هنا معامل بيتضرب في كل نص،
 * والاختيار بيتحفظ على الجهاز وبيتطبق على كل الشاشات.
 */
export type TextScale = "small" | "normal" | "large";

export const TEXT_SCALE_FACTORS: Record<TextScale, number> = { small: 0.9, normal: 1, large: 1.15 };

const KEY = "omni-life:text-scale:v1";

export function normalizeTextScale(value: unknown): TextScale {
  return value === "small" || value === "large" ? value : "normal";
}

export function textScaleFactor(scale: TextScale): number {
  return TEXT_SCALE_FACTORS[normalizeTextScale(scale)];
}

export async function loadTextScale(): Promise<TextScale> {
  try {
    return normalizeTextScale(await AsyncStorage.getItem(KEY));
  } catch {
    return "normal";
  }
}

export async function saveTextScale(scale: TextScale): Promise<void> {
  await AsyncStorage.setItem(KEY, normalizeTextScale(scale)).catch(() => undefined);
}

export function textScaleLabel(scale: TextScale, isArabic: boolean): string {
  const labels: Record<TextScale, [string, string]> = {
    small: ["صغير", "Small"],
    normal: ["عادي", "Normal"],
    large: ["كبير", "Large"],
  };
  return isArabic ? labels[scale][0] : labels[scale][1];
}
