import type { TextStyle } from "react-native";

/**
 * قاعدة واحدة للاتجاه: العربي بيتحاذى يمين والإنجليزي شمال، على كل الشاشات.
 * الأرقام والأوقات بتفضل LTR جوّه السطر لأن النص نفسه بيتعامل معاها كجزء من جملته.
 */
export function directionStyle(isArabic: boolean): TextStyle {
  return {
    textAlign: isArabic ? "right" : "left",
    writingDirection: isArabic ? "rtl" : "ltr",
  };
}
