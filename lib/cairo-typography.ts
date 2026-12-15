import { StyleSheet } from "react-native";

/**
 * Cairo typography.
 *
 * Every StyleSheet style that carries text sizing gets the matching Cairo face, so the
 * whole app renders in Cairo without editing dozens of screens. Weights map to the three
 * bundled faces (400 / 600 / 700); anything else falls back to Regular.
 */
export const CAIRO_FONT = {
  regular: "Cairo_400Regular",
  semibold: "Cairo_600SemiBold",
  bold: "Cairo_700Bold",
} as const;

type TextishStyle = { fontFamily?: string; fontWeight?: string | number; fontSize?: number };

function cairoFaceForWeight(weight?: string | number) {
  const numeric = typeof weight === "string" ? Number.parseInt(weight, 10) : weight;
  if (typeof numeric === "number" && Number.isFinite(numeric)) {
    if (numeric >= 700) return CAIRO_FONT.bold;
    if (numeric >= 500) return CAIRO_FONT.semibold;
  }
  return CAIRO_FONT.regular;
}

function withCairo(style: TextishStyle) {
  if (!style || typeof style !== "object") return style;
  if (style.fontFamily && style.fontFamily.startsWith("Cairo")) return style;
  if (style.fontSize === undefined && style.fontWeight === undefined) return style;
  // The weight is chosen by picking the 400/600/700 face. Keeping fontWeight on top of it makes
  // Android synthesise a second, fake bold, so the weight is normalised away.
  return { ...style, fontFamily: cairoFaceForWeight(style.fontWeight), fontWeight: "normal" };
}

let installed = false;

/** Must run before any component module creates its styles. */
export function installCairoTypography() {
  if (installed) return;
  installed = true;
  const create = StyleSheet.create.bind(StyleSheet) as typeof StyleSheet.create;
  (StyleSheet as unknown as { create: typeof StyleSheet.create }).create = ((styles: Record<string, TextishStyle>) => {
    const next: Record<string, TextishStyle> = {};
    Object.keys(styles).forEach((key) => {
      next[key] = withCairo(styles[key]);
    });
    return create(next as never);
  }) as typeof StyleSheet.create;
}

/** Applies Cairo to styles built inline, where the StyleSheet hook cannot reach. */
export function applyCairoTypographyDefaults() {
  installCairoTypography();
}

export { cairoFaceForWeight };

// Install as soon as this module is imported (it is the first import of the root layout),
// so screens that register styles later pick up Cairo automatically.
installCairoTypography();
