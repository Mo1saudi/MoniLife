import { createContext, useContext, type ReactNode } from "react";
import { Text as RNText, type TextProps, type TextStyle, type StyleProp } from "react-native";

import { directionStyle } from "@/lib/text-direction";

/** The whole app reads its text direction from here, so one rule holds everywhere. */
export const DirectionContext = createContext<boolean | null>(null);

/**
 * The language is owned by the app shell; screens outside the provider still follow it through this
 * module value, so a new screen cannot quietly lose the rule.
 */
let currentIsArabic = true;
export function setDirectionLanguage(isArabic: boolean) {
  currentIsArabic = isArabic;
}

export function DirectionProvider({ isArabic, children }: { isArabic: boolean; children: ReactNode }) {
  return <DirectionContext.Provider value={isArabic}>{children}</DirectionContext.Provider>;
}

type OmniTextProps = TextProps & {
  /** "auto" follows the app language; "center" keeps a deliberate centre (badges, pills, numbers). */
  align?: "auto" | "center";
};

/**
 * Drop-in for react-native's Text. Arabic text aligns right and English left without every screen
 * remembering to set it; pass align="center" where a centred label is intended.
 */
export function OmniText({ style, align = "auto", ...rest }: OmniTextProps) {
  const isArabic = useContext(DirectionContext) ?? currentIsArabic;
  const direction: StyleProp<TextStyle> = align === "center" ? { textAlign: "center" } : directionStyle(isArabic);
  return <RNText {...rest} style={[style, direction]} />;
}
