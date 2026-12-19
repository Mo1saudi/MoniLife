import { createContext, useContext, type ReactNode } from "react";
import { StyleSheet, Text as RNText, type TextProps, type TextStyle, type StyleProp } from "react-native";

import { directionStyle } from "@/lib/text-direction";
import { textScaleFactor, type TextScale } from "@/lib/text-scale";

/** The whole app reads its text direction from here, so one rule holds everywhere. */
export const DirectionContext = createContext<boolean | null>(null);
/** وحجم الخط كذلك: بيتقرا من هنا عشان كل الشاشات تتغير مع بعض. */
export const TextScaleContext = createContext<TextScale | null>(null);

/**
 * The language is owned by the app shell; screens outside the provider still follow it through this
 * module value, so a new screen cannot quietly lose the rule.
 */
let currentIsArabic = true;
let currentTextScale: TextScale = "normal";
export function setDirectionLanguage(isArabic: boolean) {
  currentIsArabic = isArabic;
}
export function setModuleTextScale(scale: TextScale) {
  currentTextScale = scale;
}

export function DirectionProvider({ isArabic, children }: { isArabic: boolean; children: ReactNode }) {
  return <DirectionContext.Provider value={isArabic}>{children}</DirectionContext.Provider>;
}

export function TextScaleProvider({ scale, children }: { scale: TextScale; children: ReactNode }) {
  setModuleTextScale(scale);
  return <TextScaleContext.Provider value={scale}>{children}</TextScaleContext.Provider>;
}

type OmniTextProps = TextProps & {
  /** "auto" follows the app language; "center" keeps a deliberate centre (badges, pills, numbers). */
  align?: "auto" | "center";
};

/**
 * Drop-in for react-native's Text. Arabic text aligns right and English left without every screen
 * remembering to set it; pass align="center" where a centred label is intended.
 * حجم الخط المختار في الإعدادات بيتطبق هنا مرة واحدة، فمفيش شاشة بتنساه.
 */
export function OmniText({ style, align = "auto", ...rest }: OmniTextProps) {
  const isArabic = useContext(DirectionContext) ?? currentIsArabic;
  const scale = useContext(TextScaleContext) ?? currentTextScale;
  const direction: StyleProp<TextStyle> = align === "center" ? { textAlign: "center" } : directionStyle(isArabic);
  const factor = textScaleFactor(scale);
  let scaled: TextStyle | null = null;
  if (factor !== 1) {
    const flat = StyleSheet.flatten(style) ?? {};
    scaled = {
      fontSize: typeof flat.fontSize === "number" ? Math.round(flat.fontSize * factor * 10) / 10 : undefined,
      lineHeight: typeof flat.lineHeight === "number" ? Math.round(flat.lineHeight * factor * 10) / 10 : undefined,
    };
  }
  return <RNText {...rest} style={[style, direction, scaled]} />;
}
