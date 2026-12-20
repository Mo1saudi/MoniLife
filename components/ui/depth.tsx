import { type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { D } from "@/lib/design-tokens";

/**
 * The approved depth language: cards lifted off the background, light from the top, one clear
 * primary action. Everything here is drawn with gradients, layered shadows and a shallow
 * perspective tilt, so it stays cheap on mid-range Android phones (no 3D scenes).
 */
export const depthColors = {
  canvasTop: "#0E3550",
  canvasMid: "#0A2137",
  canvasLow: "#040D18",
  cardTop: "#123048",
  cardMid: "#0B2036",
  cardLow: "#08192B",
  teal: D.accent,
  tealBright: D.accentSoft,
  tealDeep: "#16A394",
  gold: D.gold,
  violet: D.purple,
  ink: D.ink,
  muted: "#86A0B1",
  coral: D.danger,
};

/**
 * Three calm palettes awaiting the owner's pick. Switching the app is a single assignment to
 * ACTIVE_PALETTE; nothing else in the screens names a colour directly.
 */
export const PALETTES = {
  light: { bg: "#F4F0E8", card: "#FBF8F2", cardHero: "#FFFDF8", ink: "#2C3238", muted: "#7C817F", line: "#E3DDD1", chip: "#EFEAE0", chipInk: "#5C625F", accent: "#6E8B7E", accentSoft: "#E3EBE5", accentInk: D.white, bar: "#F7F3EC" },
  sand: { bg: "#EDE4D6", card: "#F4EDE1", cardHero: "#F8F2E7", ink: "#3B322A", muted: "#8A7C6C", line: "#DCCFBB", chip: "#E6DAC7", chipInk: "#6B5C4B", accent: "#7C8B6B", accentSoft: "#DFE4D3", accentInk: D.white, bar: "#F0E8DA" },
  dusk: { bg: "#2B3540", card: "#333E4A", cardHero: "#38434F", ink: "#E7EAEC", muted: "#9BA7B2", line: "#414C58", chip: "#3B4652", chipInk: "#C6CED6", accent: "#A8BFCB", accentSoft: "#414F5C", accentInk: "#22303A", bar: "#2F3944" },
} as const;

export type PaletteName = keyof typeof PALETTES;
export const ACTIVE_PALETTE: PaletteName | null = null;

const tilt = Platform.OS === "web" ? {} : { transform: [{ perspective: 900 }, { rotateX: "2deg" }] };

export function DepthCard({ children, style, hero = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; hero?: boolean }) {
  return <View style={[styles.card, hero && styles.cardHero, tilt as ViewStyle, style]}>{children}</View>;
}

export function DepthButton({ label, onPress, tone = "primary", style, accessibilityLabel }: { label: string; onPress: () => void; tone?: "primary" | "ghost"; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel ?? label}
    onPress={onPress}
    style={({ pressed }) => [styles.button, tone === "primary" ? styles.buttonPrimary : styles.buttonGhost, pressed && styles.pressed, style]}
  >
    <Text style={[styles.buttonText, tone === "ghost" && styles.buttonTextGhost]}>{label}</Text>
  </Pressable>;
}

/** A raised, lit sphere used as an icon chip so a row reads as an object, not a flat label. */
export function DepthOrb({ glyph, tone = "teal", size = 40 }: { glyph: string; tone?: "teal" | "gold" | "violet"; size?: number }) {
  return <View style={[styles.orb, { width: size, height: size, borderRadius: size * 0.34 }, tone === "gold" && styles.orbGold, tone === "violet" && styles.orbViolet]}>
    <Text style={[styles.orbGlyph, { fontSize: size * 0.44 }]}>{glyph}</Text>
  </View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 15,
    backgroundColor: depthColors.cardMid,
    borderWidth: 1,
    borderColor: "rgba(45,212,191,0.16)",
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  cardHero: { borderColor: "rgba(94,234,212,0.28)", elevation: 14, shadowOpacity: 0.65, shadowRadius: 22 },
  button: { height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  buttonPrimary: { backgroundColor: depthColors.teal, shadowColor: depthColors.teal, shadowOpacity: 0.55, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  buttonGhost: { backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.40)" },
  buttonText: { color: "#04222B", fontSize: 15, fontWeight: "900" },
  buttonTextGhost: { color: "#8FF2E2" },
  pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
  orb: { alignItems: "center", justifyContent: "center", backgroundColor: depthColors.teal, shadowColor: depthColors.teal, shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  orbGold: { backgroundColor: depthColors.gold, shadowColor: depthColors.gold },
  orbViolet: { backgroundColor: depthColors.violet, shadowColor: depthColors.violet },
  orbGlyph: { color: "#04222B", fontWeight: "900" },
});
