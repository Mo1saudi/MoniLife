import { useFonts } from "expo-font";

export const CAIRO_FONT_FILES = {
  Cairo_400Regular: require("@/assets/fonts/Cairo_400Regular.ttf"),
  Cairo_600SemiBold: require("@/assets/fonts/Cairo_600SemiBold.ttf"),
  Cairo_700Bold: require("@/assets/fonts/Cairo_700Bold.ttf"),
};

export function useCairoFonts() {
  const [loaded, error] = useFonts(CAIRO_FONT_FILES);
  return { fontsLoaded: loaded || Boolean(error), fontError: error };
}
